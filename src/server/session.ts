import type { NextRequest, NextResponse } from 'next/server'
import { ACCESS_COOKIE, REFRESH_COOKIE, USER_COOKIE } from './cookies'
import { apiBase, intraBase } from './upstreams'

// Sessão do navegador, toda em cookies HttpOnly (o JavaScript da página nunca vê os tokens):
//  - ACCESS_COOKIE: access token da API (JWT, ~15 min). Some sozinho ao vencer, e então o /api renova com o refresh token.
//  - REFRESH_COOKIE: refresh token (7 dias, uso único, rotativo). Só vale para as rotas /api.
//  - USER_COOKIE: dados de exibição (id, nome, usuário, papel) e o fim da sessão. Não é segredo; existe para o middleware saber se há
//    sessão ao abrir /requests (por isso fica em path "/", ao contrário dos tokens).
// Os nomes são diferentes dos do Minhas Contas Web: cookies não separam portas, e os dois apps rodam em localhost no desenvolvimento
export { ACCESS_COOKIE, REFRESH_COOKIE, USER_COOKIE }
const API_COOKIE_PATH = '/api'

const HEADERS_TIMEOUT_MS = 15_000

// Só quem atende pedidos de log entra: SYSTEM > ADMIN > SUPPORT > USER (o intra recusa os outros de qualquer jeito)
const STAFF_ROLES = new Set(['SUPPORT', 'ADMIN', 'SYSTEM'])

export const isStaff = (role: string) => STAFF_ROLES.has(role)

export interface ApiTokens {
  accessToken: string
  expiresAt: string
  refreshToken: string
  refreshExpiresAt: string
  id: number
  user: string
  name: string
  role: string
}

export interface Profile {
  id: number
  name: string
  user: string
  role: string
  sessionExpiresAt: string
}

export function profileOf(tokens: ApiTokens): Profile {
  return { id: tokens.id, name: tokens.name, user: tokens.user, role: tokens.role, sessionExpiresAt: tokens.refreshExpiresAt }
}

function isTokens(value: unknown): value is ApiTokens {
  if (value == null || typeof value !== 'object')
    return false

  const v = value as Record<string, unknown>

  return typeof v.accessToken === 'string' && v.accessToken !== '' &&
    typeof v.refreshToken === 'string' && v.refreshToken !== '' &&
    typeof v.expiresAt === 'string' && !isNaN(Date.parse(v.expiresAt)) &&
    typeof v.refreshExpiresAt === 'string' && !isNaN(Date.parse(v.refreshExpiresAt)) &&
    typeof v.id === 'number' && typeof v.user === 'string' && typeof v.name === 'string' && typeof v.role === 'string'
}

function secondsUntil(iso: string): number {
  return Math.max(1, Math.floor((Date.parse(iso) - Date.now()) / 1000))
}

function cookieOptions(path: string, maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path,
    maxAge,
  }
}

export function applySession(response: NextResponse, tokens: ApiTokens): void {
  response.cookies.set(ACCESS_COOKIE, tokens.accessToken, cookieOptions(API_COOKIE_PATH, secondsUntil(tokens.expiresAt)))
  response.cookies.set(REFRESH_COOKIE, tokens.refreshToken, cookieOptions(API_COOKIE_PATH, secondsUntil(tokens.refreshExpiresAt)))
  // O Next já codifica o valor ao gravar e decodifica ao ler: codificar aqui de novo quebraria nomes com "%"
  response.cookies.set(USER_COOKIE, JSON.stringify(profileOf(tokens)), cookieOptions('/', secondsUntil(tokens.refreshExpiresAt)))
}

export function clearSession(response: NextResponse): void {
  response.cookies.set(ACCESS_COOKIE, '', cookieOptions(API_COOKIE_PATH, 0))
  response.cookies.set(REFRESH_COOKIE, '', cookieOptions(API_COOKIE_PATH, 0))
  response.cookies.set(USER_COOKIE, '', cookieOptions('/', 0))
}

export function readTokens(request: NextRequest): { access?: string, refresh?: string } {
  return {
    access: request.cookies.get(ACCESS_COOKIE)?.value || undefined,
    refresh: request.cookies.get(REFRESH_COOKIE)?.value || undefined,
  }
}

export function readProfile(request: NextRequest): Profile | null {
  const raw = request.cookies.get(USER_COOKIE)?.value
  if (!raw)
    return null

  try {
    const p = JSON.parse(raw) as Partial<Profile>
    if (typeof p.id === 'number' && typeof p.name === 'string' && typeof p.user === 'string' && typeof p.role === 'string' &&
      typeof p.sessionExpiresAt === 'string' && Date.parse(p.sessionExpiresAt) > Date.now())
      return p as Profile
  } catch {
    // cookie corrompido ou de uma versão antiga: tratado como sem sessão
  }

  return null
}

export interface UpstreamResponse {
  status: number
  body: string
}

// Chamada à API (login, refresh, logout). Nunca segue redirecionamento (um 3xx não pode levar o token para outro endereço). Rede fora do
// ar ou lenta vira null
export async function callApi(path: string, body: string): Promise<UpstreamResponse | null> {
  let base: string
  try {
    base = apiBase()
  } catch (err) {
    // API_URL ausente ou insegura: a mensagem é nossa (não leva segredo) e precisa aparecer no log, senão vira só "502"
    console.error('callApi : [Config] ' + (err instanceof Error ? err.message : 'invalid API_URL'))
    return null
  }

  try {
    const response = await fetch(base + path, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body,
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(HEADERS_TIMEOUT_MS),
    })

    return { status: response.status, body: await response.text() }
  } catch (err) {
    console.error('callApi : [Error] path=' + path + ' error=' + (err instanceof Error ? err.name : 'unknown'))
    return null
  }
}

// Chamada ao intra com o token da API. Devolve a resposta SEM ler o corpo, para repassar aos poucos (um zip chega a 160 MB). O tempo
// limite vale só até os cabeçalhos chegarem; depois disso o download pode levar o tempo que precisar. Nunca segue redirecionamento
export async function callIntra(path: string, method: string, body: string | undefined, accessToken: string): Promise<Response | null> {
  let base: string
  try {
    base = intraBase()
  } catch (err) {
    console.error('callIntra : [Config] ' + (err instanceof Error ? err.message : 'invalid INTRA_URL'))
    return null
  }

  const headers: Record<string, string> = { Authorization: 'Bearer ' + accessToken }
  if (body !== undefined)
    headers['Content-Type'] = 'application/json'

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), HEADERS_TIMEOUT_MS)
  try {
    return await fetch(base + path, { method, headers, body, redirect: 'manual', cache: 'no-store', signal: controller.signal })
  } catch (err) {
    console.error('callIntra : [Error] path=' + path + ' error=' + (err instanceof Error ? err.name : 'unknown'))
    return null
  } finally {
    clearTimeout(timer)
  }
}

export type RefreshResult =
  | { kind: 'ok', tokens: ApiTokens }
  // A API recusou o refresh token (vencido, já usado, sessão encerrada): a sessão acabou
  | { kind: 'denied' }
  // Rede, 5xx, 429...: não dá para saber; a sessão NÃO deve ser apagada por causa disso
  | { kind: 'unavailable' }

// Vários pedidos simultâneos com o mesmo refresh token (a página abre e dispara 3 chamadas ao mesmo tempo) fazem UMA troca só.
// O resultado fica guardado por alguns segundos para quem chegar logo depois com o mesmo cookie antigo
const inflight = new Map<string, Promise<RefreshResult>>()
const RESULT_KEEP_MS = 5_000

async function exchange(refreshToken: string): Promise<RefreshResult> {
  const response = await callApi('refresh', JSON.stringify({ refreshToken }))
  if (response == null)
    return { kind: 'unavailable' }

  if (response.status === 401 || response.status === 400)
    return { kind: 'denied' }

  if (response.status !== 200)
    return { kind: 'unavailable' }

  const tokens = parseTokens(response.body)

  if (tokens == null)
    return { kind: 'unavailable' }

  if (isStaff(tokens.role))
    return { kind: 'ok', tokens }

  // A troca já gastou o refresh token antigo e a API emitiu um novo, que ninguém vai usar: encerra aqui, como o login faz.
  // Quem deixou de ser da equipe fica sem sessão ("denied"), não "indisponível"
  await callApi('logout', JSON.stringify({ refreshToken: tokens.refreshToken }))

  return { kind: 'denied' }
}

export function refreshSession(refreshToken: string): Promise<RefreshResult> {
  let pending = inflight.get(refreshToken)
  if (!pending) {
    pending = exchange(refreshToken)
    inflight.set(refreshToken, pending)

    const timer = setTimeout(() => inflight.delete(refreshToken), RESULT_KEEP_MS)
    timer.unref?.()
    // Só o sucesso fica guardado: uma falha passageira não pode travar as próximas tentativas
    pending.then(result => {
      if (result.kind !== 'ok')
        inflight.delete(refreshToken)
    })
  }

  return pending
}

export function parseTokens(body: string): ApiTokens | null {
  try {
    const parsed: unknown = JSON.parse(body)

    return isTokens(parsed) ? parsed : null
  } catch {
    return null
  }
}
