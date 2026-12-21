import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER } from "next/constants";

// O navegador não chama a API nem o intra: quem chama é o /api do próprio Next, no servidor, com as URLs de API_URL e INTRA_URL (lidas em
// tempo de execução, nunca vão para o bundle). Como a senha e os tokens passam por essas chamadas, em produção elas só podem ser HTTPS. O
// build confere as variáveis para uma configuração errada falhar aqui, e não só no primeiro login (a mesma regra é aplicada de novo em
// src/server/upstreams.ts quando o servidor sobe).
//
// Para testar um build de produção na sua máquina com serviços em HTTP, use ALLOW_INSECURE_UPSTREAMS=1 (nunca no deploy)
function assertSecureUrls() {
  if (process.env.ALLOW_INSECURE_UPSTREAMS === "1") {
    console.warn("[next.config] ALLOW_INSECURE_UPSTREAMS=1: aceitando API_URL e INTRA_URL sem exigir https://. Não use isto no deploy.")
    return
  }

  for (const name of ["API_URL", "INTRA_URL"] as const) {
    const url = process.env[name]
    if (!url)
      throw new Error(`${name} não está definida. Defina a URL https:// antes do build de produção.`)
    if (url !== url.trim())
      throw new Error(`${name} tem espaços no início ou no fim. Remova-os.`)

    let protocol: string
    try {
      protocol = new URL(url).protocol
    } catch {
      throw new Error(`${name} (${url}) não é uma URL válida. Use algo como https://servico.exemplo.com/`)
    }

    if (protocol !== "https:")
      throw new Error(`${name} (${url}) precisa usar https:// no build de produção. Para testar localmente com HTTP, defina ALLOW_INSECURE_UPSTREAMS=1.`)
  }
}

// Cabeçalhos de segurança. O painel mostra e baixa logs de usuários: não pode ser embutido em outra página (clickjacking) nem vazar
// o endereço de onde o usuário veio. A CSP precisa de 'unsafe-inline' nos scripts porque o Next injeta scripts inline sem nonce;
// o resto fica fechado à própria origem. Em desenvolvimento a CSP não é aplicada (o hot reload usa eval e websocket)
const SECURITY_HEADERS = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
]

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

const nextConfig = (phase: string): NextConfig => {
  if (phase === PHASE_PRODUCTION_BUILD)
    assertSecureUrls()

  const production = phase === PHASE_PRODUCTION_BUILD || phase === PHASE_PRODUCTION_SERVER
  const headers = production ? [...SECURITY_HEADERS, { key: 'Content-Security-Policy', value: CSP }] : SECURITY_HEADERS

  return {
    async headers() {
      return [{ source: '/:path*', headers }]
    },
  }
}

export default nextConfig;
