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

// Vencido: ninguém respondeu até o prazo (o pedido some do intra um dia depois)
export function statusLabel(request: LogRequest, now = Date.now()): string {
  if (request.status === 'COMPLETED')
    return request.fileCount === 0 ? 'Concluído, sem logs' : 'Concluído'

  return Date.parse(request.expiresAt) <= now ? 'Vencido' : 'Aguardando o usuário'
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
