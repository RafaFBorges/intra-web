import type { NextRequest } from 'next/server'

import { FORBIDDEN_ORIGIN, UPSTREAM_DOWN, json, readBody } from '@/server/http'
import { isSameOriginRequest } from '@/server/origin'
import { applySession, callApi, isStaff, parseTokens, profileOf } from '@/server/session'

export const dynamic = 'force-dynamic'

// Login: a API devolve os tokens, que ficam só em cookies HttpOnly. O navegador recebe apenas os dados de exibição.
// Só Admin e Suporte entram: um usuário comum que acerta a senha tem a sessão encerrada na API na hora e não ganha cookie algum
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return FORBIDDEN_ORIGIN()

  const read = await readBody(request)
  if (!read.ok)
    return json(413, { message: 'Payload too large' })

  let credentials: { user: string, password: string }
  try {
    const parsed = JSON.parse(read.body ?? '') as Record<string, unknown>
    if (typeof parsed.user !== 'string' || typeof parsed.password !== 'string')
      throw new Error('invalid')

    // Só estes dois campos seguem para a API
    credentials = { user: parsed.user, password: parsed.password }
  } catch {
    return json(400, { message: 'Invalid request' })
  }

  const upstream = await callApi('login', JSON.stringify(credentials))
  if (upstream == null)
    return UPSTREAM_DOWN()

  if (upstream.status === 401 || upstream.status === 400 || upstream.status === 429)
    return json(upstream.status, { message: upstream.status === 429 ? 'Too many attempts' : 'Invalid credentials' })

  const tokens = upstream.status === 200 ? parseTokens(upstream.body) : null
  if (tokens == null) {
    console.error('login : [Error] unexpected response from the API status=' + upstream.status)
    return UPSTREAM_DOWN()
  }

  if (!isStaff(tokens.role)) {
    await callApi('logout', JSON.stringify({ refreshToken: tokens.refreshToken }))

    return json(403, { message: 'Forbidden' })
  }

  const response = json(200, profileOf(tokens))
  applySession(response, tokens)

  return response
}
