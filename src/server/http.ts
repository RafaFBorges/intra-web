import { NextResponse } from 'next/server'

// Respostas do /api nunca são guardadas em cache (levam dados e cookies de um usuário só)
export function json(status: number, body: unknown, headers: Record<string, string> = {}): NextResponse {
  return new NextResponse(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  })
}

export const FORBIDDEN_ORIGIN = () => json(403, { message: 'Forbidden' })
export const UPSTREAM_DOWN = () => json(502, { message: 'Service unavailable' })

export const MAX_BODY_BYTES = 100_000

// Resultado discriminado: um corpo que por acaso seja o texto "too-large" não pode ser confundido com o aviso de tamanho
export type BodyResult = { ok: true, body: string | undefined } | { ok: false }

export async function readBody(request: Request): Promise<BodyResult> {
  if (request.method === 'GET' || request.method === 'HEAD')
    return { ok: true, body: undefined }

  const declared = Number(request.headers.get('content-length') ?? 0)
  if (declared > MAX_BODY_BYTES)
    return { ok: false }

  if (request.body == null)
    return { ok: true, body: '' }

  // Lê aos poucos e para no limite: com Transfer-Encoding: chunked não há Content-Length para conferir antes
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  let bytes = 0

  for (;;) {
    const { done, value } = await reader.read()
    if (done)
      break

    bytes += value.byteLength
    if (bytes > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => undefined)
      return { ok: false }
    }

    text += decoder.decode(value, { stream: true })
  }

  return { ok: true, body: text + decoder.decode() }
}
