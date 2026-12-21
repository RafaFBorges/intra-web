// O navegador só fala com o próprio site: as chamadas vão para /api (route handlers do Next), que guardam os tokens em cookies HttpOnly
// e repassam à API e ao intra
export const SESSION_EXPIRED_EVENT = 'intraweb:session-expired'

export interface ApiError {
  status: number
  message: string
}

export async function apiFetch<T>(path: string, init: { method?: string, body?: unknown } = {}): Promise<T> {
  const response = await fetch('/api/' + path, {
    method: init.method ?? 'GET',
    headers: init.body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    credentials: 'same-origin',
    cache: 'no-store',
  })

  // Os endpoints de autenticação (login, sessão, logout) tratam o próprio 401
  if (response.status === 401 && !path.startsWith('auth/') && typeof window !== 'undefined')
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))

  const text = await response.text()
  let data: unknown = null
  if (text)
    try {
      data = JSON.parse(text)
    } catch {
      // resposta que não é JSON (erro de proxy, por exemplo): o status basta
    }

  if (!response.ok) {
    const message = data != null && typeof data === 'object' && 'message' in data ? String((data as { message: unknown }).message) : ''
    throw { status: response.status, message } as ApiError
  }

  return data as T
}

export function statusOf(error: unknown): number {
  return error != null && typeof error === 'object' && 'status' in error ? Number((error as ApiError).status) : 0
}
