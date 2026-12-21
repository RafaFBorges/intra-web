import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

import { USER_COOKIE } from '@/server/cookies'

// Só barra quem claramente não tem sessão (sem o cookie de exibição, ou vencido). Quem decide se o token vale é a API/o intra,
// a cada chamada feita pelo /api; este cookie sozinho não dá acesso a dado nenhum
function hasSession(request: NextRequest): boolean {
  const saved = request.cookies.get(USER_COOKIE)?.value
  if (!saved)
    return false

  try {
    const profile = JSON.parse(saved) as { id?: unknown, sessionExpiresAt?: unknown }

    return typeof profile.id === 'number' && typeof profile.sessionExpiresAt === 'string' &&
      Date.now() < Date.parse(profile.sessionExpiresAt)
  } catch {
    return false
  }
}

export default function middleware(request: NextRequest) {
  if (!hasSession(request)) {
    // Clonar a nextUrl (e não montar a URL com request.url) faz o Next responder com Location relativo ("/"), que o navegador resolve
    // contra o endereço público: testado com x-forwarded-host/proto, com e sem x-forwarded-port
    const home = request.nextUrl.clone()
    home.pathname = '/'
    home.search = ''

    return NextResponse.redirect(home)
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/requests/:path*']
}
