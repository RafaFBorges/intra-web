'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { Text, TextTag, useTheme } from '@rafafborges/componentes'

import { statusOf } from '@/comunication/api'
import { LogFile, LogRequest, fileUrl, formatBytes, formatDateTime, listFiles, listRequests, readErrorDetail, statusLabel, zipUrl } from '@/comunication/requests'
import { useVisibleInterval } from '@/components/useInterval'

const REFRESH_MS = 15_000
const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/

export default function RequestPage() {
  const { id } = useParams<{ id: string }>()
  const { config } = useTheme()
  const [request, setRequest] = useState<LogRequest | null | undefined>(undefined)
  const [files, setFiles] = useState<LogFile[] | null>(null)
  const [error, setError] = useState('')

  const validId = UUID.test(id)

  const load = useCallback(async () => {
    if (!validId)
      return

    try {
      // O intra não tem uma rota para um pedido só: ele vem da lista (os 100 mais recentes)
      const [all, found] = await Promise.all([listRequests(), listFiles(id)])
      setRequest(all.find(item => item.id === id) ?? null)
      setFiles(found)
      setError('')
    } catch (failure) {
      setError(statusOf(failure) === 404 ? 'Pedido não encontrado (ou já removido).' : 'Não foi possível carregar o pedido.')
    }
  }, [id, validId])

  useEffect(() => { void load() }, [load])
  // Enquanto o usuário não respondeu, a página confere de tempos em tempos
  useVisibleInterval(() => { if (request?.status !== 'COMPLETED') void load() }, REFRESH_MS)

  // O download é uma navegação comum (o arquivo vai em stream, sem passar pela memória da página). Antes de navegar, uma chamada de dados
  // valida e renova a sessão: se ela acabou, a página volta ao login em vez de abrir um JSON de erro
  const download = async (event: React.MouseEvent, url: string) => {
    event.preventDefault()
    try {
      await listFiles(id)
      window.location.assign(url)
    } catch (failure) {
      if (statusOf(failure) !== 401)
        setError('Não foi possível iniciar o download.')
    }
  }

  const text = { fontColor: config.fontColor, disabledFontColor: config.disabledFontColor }
  const card: React.CSSProperties = { backgroundColor: config.cardBackground, border: '1px solid ' + config.borderColor, borderRadius: '8px', padding: '1rem' }

  const readError = request == null ? null : readErrorDetail(request)

  if (!validId)
    return <Text {...text}>Pedido inválido. <Link href="/requests" style={{ color: config.color }}>Voltar</Link></Text>

  return <div style={styles.page}>
    <Link href="/requests" style={{ color: config.color }}>← Pedidos</Link>

    {error !== '' && <Text color={config.borderErrorColor} {...text}>{error}</Text>}

    <section style={card}>
      <Text textTag={TextTag.H5} {...text}>Pedido {id}</Text>
      {request === undefined && error === '' && <Text disabled {...text}>Carregando…</Text>}
      {request === null && <Text disabled {...text}>Os dados do pedido não estão entre os 100 mais recentes, mas os arquivos abaixo são dele.</Text>}
      {request != null &&
        <dl style={styles.details}>
          <dt>Usuário</dt><dd>{request.userId}</dd>
          <dt>Período</dt><dd>{request.from} a {request.to}</dd>
          <dt>Estado</dt><dd>{statusLabel(request)}</dd>
          {readError != null && <><dt>⚠ Aviso do usuário</dt><dd>{readError}</dd></>}
          <dt>Criado em</dt><dd>{formatDateTime(request.createdAt)}</dd>
          <dt>Vence em</dt><dd>{formatDateTime(request.expiresAt)}</dd>
          {request.completedAt && <><dt>Respondido em</dt><dd>{formatDateTime(request.completedAt)}</dd></>}
        </dl>
      }
    </section>

    <section style={card}>
      <div style={styles.titleRow}>
        <Text textTag={TextTag.H5} {...text}>Arquivos recebidos</Text>
        {files != null && files.length > 0 &&
          <a href={zipUrl(id)} onClick={event => void download(event, zipUrl(id))} style={{ color: config.color }}>Baixar tudo (zip)</a>
        }
      </div>
      {files == null && error === '' && <Text disabled {...text}>Carregando…</Text>}
      {files != null && files.length === 0 &&
        <Text disabled {...text}>
          {request?.status === 'COMPLETED' && request.fileCount === 0
            ? 'O usuário respondeu que não há logs no período.'
            : 'Nenhum arquivo recebido (ainda, ou já passou da retenção de 7 dias).'}
        </Text>
      }
      {files != null && files.length > 0 &&
        <table>
          <thead>
            <tr style={{ borderBottom: '1px solid ' + config.borderColor }}><th>Arquivo</th><th>Tamanho</th><th>Recebido em</th><th /></tr>
          </thead>
          <tbody>
            {files.map(file =>
              <tr key={file.id} style={{ borderBottom: '1px solid ' + config.borderColor }}>
                <td>{file.name}</td>
                <td>{formatBytes(file.sizeBytes)}</td>
                <td>{formatDateTime(file.storedAt)}</td>
                <td><a href={fileUrl(id, file.id)} onClick={event => void download(event, fileUrl(id, file.id))} style={{ color: config.color }}>Baixar</a></td>
              </tr>
            )}
          </tbody>
        </table>
      }
    </section>
  </div>
}

const styles: { [key: string]: React.CSSProperties } = {
  page: { display: 'flex', flexDirection: 'column', gap: '1.5rem' },
  titleRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' },
  details: { display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '0.25rem 1rem', margin: '0.75rem 0 0' },
}
