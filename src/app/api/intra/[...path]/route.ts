import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { FORBIDDEN_ORIGIN, UPSTREAM_DOWN, json, readBody } from '@/server/http'
import { isSameOriginRequest } from '@/server/origin'
import { applySession, callIntra, clearSession, readTokens, refreshSession, type ApiTokens } from '@/server/session'

export const dynamic = 'force-dynamic'

// Proxy para o intra. É uma lista fechada de caminhos e métodos (e os ids têm que ser UUID): o que o app usa e nada mais.
const UUID = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}'
const ROUTES: { method: string, pattern: RegExp }[] = [
  { method: 'GET', pattern: /^requests$/ },
  { method: 'POST', pattern: /^requests$/ },
  { method: 'GET', pattern: new RegExp(`^requests/${UUID}/files$`) },
  { method: 'GET', pattern: new RegExp(`^requests/${UUID}/files/${UUID}$`) },
  { method: 'GET', pattern: new RegExp(`^requests/${UUID}/download$`) },
]

function isAllowed(path: string, method: string): boolean {
  return ROUTES.some(route => route.method === method && route.pattern.test(path))
}

// O que da resposta do intra chega ao navegador: o tipo, o nome do download, o tamanho (para a barra de progresso do download) e o
// Retry-After. Nada mais passa. O corpo de um erro 5xx também não: detalhes internos do intra ficam no log dele, não no navegador
function fromIntra(upstream: Response): NextResponse {
  // 5xx e redirecionamentos (o intra não redireciona; um 3xx é proxy ou configuração errada e sem o Location não serviria de nada)
  if (upstream.status >= 500 || (upstream.status >= 300 && upstream.status < 400 && upstream.status !== 304)) {
    void upstream.body?.cancel().catch(() => undefined)

    return json(502, { message: 'Service unavailable' })
  }

  const headers: Record<string, string> = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  for (const name of ['content-type', 'content-disposition', 'retry-after']) {
    const value = upstream.headers.get(name)
    if (value)
      headers[name] = value
  }

  // O fetch do Node descomprime o corpo, mas o Content-Length continuaria o do corpo comprimido (download truncado ou com erro).
  // Só repassa o tamanho quando o intra não comprimiu a resposta
  const length = upstream.headers.get('content-length')
  const encoding = upstream.headers.get('content-encoding')
  if (length && (!encoding || encoding.toLowerCase() === 'identity'))
    headers['content-length'] = length

  const noBody = upstream.status === 204 || upstream.status === 304

  // O corpo é repassado aos poucos, sem carregar o arquivo inteiro na memória
  return new NextResponse(noBody ? null : upstream.body, { status: upstream.status, headers })
}

async function handle(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  if (!isSameOriginRequest(request))
    return FORBIDDEN_ORIGIN()

  const path = ((await context.params).path ?? []).join('/')
  if (!isAllowed(path, request.method))
    return json(404, { message: 'Not Found' })

  const read = await readBody(request)
  if (!read.ok)
    return json(413, { message: 'Payload too large' })

  const body = read.body

  const { access, refresh } = readTokens(request)
  const state: { accessToken: string | undefined, renewed: ApiTokens | null } = { accessToken: access, renewed: null }

  const renew = async (): Promise<'ok' | 'denied' | 'unavailable'> => {
    if (!refresh)
      return 'denied'

    const result = await refreshSession(refresh)
    if (result.kind === 'ok') {
      state.renewed = result.tokens
      state.accessToken = result.tokens.accessToken
    }

    return result.kind
  }

  const sessionEnded = () => {
    const response = json(401, { message: 'Session expired' })
    clearSession(response)

    return response
  }

  // Access token ausente (venceu e o cookie saiu): renova antes de chamar
  if (!state.accessToken) {
    const outcome = await renew()
    if (outcome === 'denied')
      return sessionEnded()
    if (outcome === 'unavailable')
      return UPSTREAM_DOWN()
  }

  let upstream = await callIntra(path, request.method, body, state.accessToken as string)

  // Recusado: o token pode ter vencido no meio do caminho. Uma renovação e uma nova tentativa (a primeira não teve efeito algum)
  if (upstream != null && upstream.status === 401 && state.renewed == null) {
    await upstream.body?.cancel().catch(() => undefined)

    const outcome = await renew()
    if (outcome === 'denied')
      return sessionEnded()
    if (outcome === 'unavailable')
      return UPSTREAM_DOWN()

    upstream = await callIntra(path, request.method, body, state.accessToken as string)
  }

  if (upstream == null)
    return UPSTREAM_DOWN()

  const response = fromIntra(upstream)
  if (state.renewed != null)
    applySession(response, state.renewed)

  // Mesmo depois de renovar o intra recusou: a conta não tem mais acesso. Não deixa a sessão pendurada
  if (upstream.status === 401)
    clearSession(response)

  return response
}

export { handle as GET, handle as POST }
