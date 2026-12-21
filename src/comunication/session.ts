import { openPassword } from '@rafafborges/componentes'
import { apiFetch, statusOf } from './api'

// Dados de exibição da sessão. Os tokens não chegam aqui: ficam em cookies HttpOnly, que só o servidor do Next lê
export interface Session {
  id: number
  name: string
  user: string
  role: string
  sessionExpiresAt: string
}

export type LoginResult = { kind: 'ok', session: Session } | { kind: 'invalid' } | { kind: 'forbidden' } | { kind: 'tooMany' } | { kind: 'unavailable' }

export async function login(user: string, password: string): Promise<LoginResult> {
  try {
    // A senha chega como token do cofre do pacote de componentes e só é aberta aqui, na hora de enviar
    const session = await apiFetch<Session>('auth/login', { method: 'POST', body: { user, password: await openPassword(password) } })

    return { kind: 'ok', session }
  } catch (error) {
    const status = statusOf(error)
    if (status === 400 || status === 401)
      return { kind: 'invalid' }
    if (status === 403)
      return { kind: 'forbidden' }
    if (status === 429)
      return { kind: 'tooMany' }

    return { kind: 'unavailable' }
  }
}

// Sessão que o servidor já tem para este navegador (null = não logado)
export async function currentSession(): Promise<Session | null> {
  try {
    return await apiFetch<Session>('auth/session')
  } catch {
    return null
  }
}

export async function logout(): Promise<void> {
  try {
    await apiFetch('auth/logout', { method: 'POST', body: {} })
  } catch (error) {
    console.error('logout : [Error] status=' + statusOf(error))
  }
}
