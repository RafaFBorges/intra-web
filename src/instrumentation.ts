// Roda uma vez quando o servidor sobe. Confere API_URL e INTRA_URL já aqui: um container iniciado com a variável errada falha na hora,
// e não só no primeiro login (que viraria um 502 sem causa visível). Durante o build as variáveis são conferidas pelo next.config.ts
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NEXT_PHASE === 'phase-production-build')
    return

  const { apiBase, intraBase } = await import('./server/upstreams')
  apiBase()
  intraBase()
}
