// URLs dos serviços, lidas só no servidor (sem NEXT_PUBLIC_): o navegador nunca chama a API nem o intra, quem chama é o /api do Next.
// Ficam no ambiente de execução, não no bundle.
//
// Em produção a URL precisa ser https:// (os tokens e a senha trafegam nessas chamadas). Para testar um build de produção local com os
// serviços em HTTP, use ALLOW_INSECURE_UPSTREAMS=1 (nunca no deploy)
const DEV_API = 'http://localhost:8080/'
const DEV_INTRA = 'http://localhost:8081/'

const cache: Record<string, string> = {}

export function parseBase(name: string, raw: string | undefined, devDefault: string, production: boolean, allowInsecure: boolean): string {
  const value = (raw ?? '').trim() || (production ? '' : devDefault)
  if (!value)
    throw new Error(`${name} não está definida. Defina a URL https:// do serviço.`)

  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error(`${name} não é uma URL válida. Use algo como https://servico.exemplo.com/`)
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:')
    throw new Error(`${name} precisa usar http:// ou https://`)
  if (production && url.protocol !== 'https:' && !allowInsecure)
    throw new Error(`${name} precisa usar https:// em produção. Para testar localmente com HTTP, defina ALLOW_INSECURE_UPSTREAMS=1.`)

  // Sempre termina em "/" para os caminhos serem concatenados sem emendar o último segmento
  return url.origin + url.pathname.replace(/\/?$/, '/')
}

function base(name: 'API_URL' | 'INTRA_URL', devDefault: string): string {
  cache[name] ??= parseBase(name, process.env[name], devDefault, process.env.NODE_ENV === 'production', process.env.ALLOW_INSECURE_UPSTREAMS === '1')

  return cache[name]
}

export const apiBase = () => base('API_URL', DEV_API)
export const intraBase = () => base('INTRA_URL', DEV_INTRA)
