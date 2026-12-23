import { apiFetch } from './api'

export type RequestStatus = 'PENDING' | 'COMPLETED'

export interface LogRequest {
  id: string
  userId: number
  requestedBy: number
  from: string
  to: string
  status: RequestStatus
  fileCount: number
  createdAt: string
  expiresAt: string
  completedAt: string | null
  // Aviso do navegador do usuário de que não conseguiu ler os logs (o pedido continua pendente). Ausente em um intra antigo
  readError?: string | null
  readErrorAt?: string | null
}

export interface LogFile {
  id: string
  name: string
  sizeBytes: number
  storedAt: string
}

export const listRequests = () => apiFetch<LogRequest[]>('intra/requests')

export const createRequest = (userId: number, from: string, to: string) =>
  apiFetch<LogRequest>('intra/requests', { method: 'POST', body: { userId, from, to } })

export const listFiles = (requestId: string) => apiFetch<LogFile[]>(`intra/requests/${requestId}/files`)

// Download: link comum para o próprio site (os cookies seguem sozinhos e a resposta vem como anexo)
export const fileUrl = (requestId: string, fileId: string) => `/api/intra/requests/${requestId}/files/${fileId}`
export const zipUrl = (requestId: string) => `/api/intra/requests/${requestId}/download`

// Aberto: ainda aceita a resposta do usuário (pendente e dentro do prazo)
export function isOpen(request: LogRequest, now = Date.now()): boolean {
  return request.status === 'PENDING' && Date.parse(request.expiresAt) > now
}

// Vencido: ninguém respondeu até o prazo (o pedido some do intra um dia depois)
export function statusLabel(request: LogRequest, now = Date.now()): string {
  if (request.status === 'COMPLETED')
    return request.fileCount === 0 ? 'Concluído, sem logs' : 'Concluído'

  return isOpen(request, now) ? 'Aguardando o usuário' : 'Vencido'
}

// O motivo que o navegador do usuário avisou (lista fechada do intra). null quando não há aviso. Um código novo, que este painel ainda não
// conhece, aparece como veio
export function readErrorLabel(request: LogRequest): string | null {
  switch (request.readError) {
    case undefined:
    case null: return null
    case 'UNSUPPORTED': return 'O navegador do usuário não suporta a leitura dos logs (sem OPFS ou Web Locks)'
    case 'READ_FAILED': return 'O navegador do usuário não conseguiu ler os logs'
    default: return `O navegador do usuário não conseguiu ler os logs (${request.readError})`
  }
}

// A frase da tela de detalhe: o motivo, a hora do aviso e, se o pedido ainda está aberto, que o usuário tenta de novo. null sem aviso
export function readErrorDetail(request: LogRequest, now = Date.now()): string | null {
  const label = readErrorLabel(request)
  if (label == null)
    return null

  const at = request.readErrorAt ? ` (em ${formatDateTime(request.readErrorAt)})` : ''
  const retry = isOpen(request, now) ? '. O pedido continua aberto e ele tenta de novo' : ''

  return `${label}${at}${retry}.`
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR')
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024)
    return `${bytes} B`
  if (bytes < 1024 * 1024)
    return `${(bytes / 1024).toFixed(1)} KB`

  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
