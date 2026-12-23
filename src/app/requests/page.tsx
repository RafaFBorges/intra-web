'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { StyledButton, StyledInput, Text, TextTag, useTheme } from '@rafafborges/componentes'

import { statusOf } from '@/comunication/api'
import { LogRequest, createRequest, formatDateTime, listRequests, readErrorLabel, statusLabel } from '@/comunication/requests'
import { useVisibleInterval } from '@/components/useInterval'

const REFRESH_MS = 30_000

function isoDay(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10)
}

function createError(status: number): string {
  switch (status) {
    case 400: return 'Pedido inválido: confira o usuário e o período (até 30 dias, sem datas futuras).'
    case 404: return 'Usuário não encontrado.'
    case 502: return 'A API não registrou o pedido. Tente de novo.'
    case 403: return 'Sem permissão para pedir logs.'
    default: return 'Não foi possível criar o pedido. Tente de novo.'
  }
}

export default function RequestsPage() {
  const { config } = useTheme()
  const [requests, setRequests] = useState<LogRequest[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [userId, setUserId] = useState('')
  const [from, setFrom] = useState(isoDay(2))
  const [to, setTo] = useState(isoDay(0))
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      setRequests(await listRequests())
      setLoadError(false)
    } catch {
      setLoadError(true)
    }
  }, [])

  useEffect(() => { void load() }, [load])
  useVisibleInterval(() => void load(), REFRESH_MS)

  async function submit() {
    const id = Number(userId)
    if (busy)
      return
    if (!Number.isInteger(id) || id <= 0 || from === '' || to === '') {
      setFormError('Informe o id do usuário e o período.')
      return
    }

    setBusy(true)
    setFormError('')
    try {
      await createRequest(id, from, to)
      setUserId('')
      await load()
    } catch (error) {
      setFormError(createError(statusOf(error)))
    } finally {
      setBusy(false)
    }
  }

  const text = { fontColor: config.fontColor, disabledFontColor: config.disabledFontColor }
  const card: React.CSSProperties = { backgroundColor: config.cardBackground, border: '1px solid ' + config.borderColor, borderRadius: '8px', padding: '1rem' }

  return <div style={styles.page}>
    <section style={card}>
      <Text textTag={TextTag.H5} {...text}>Pedir logs de um usuário</Text>
      <div style={styles.form}>
        <label style={styles.field}>
          <Text {...text}>Id do usuário</Text>
          <StyledInput type="number" name="userId" value={userId} inputMode="numeric" changeHandle={e => setUserId(e.target.value)} />
        </label>
        <label style={styles.field}>
          <Text {...text}>De</Text>
          <StyledInput type="date" name="from" value={from} changeHandle={e => setFrom(e.target.value)} />
        </label>
        <label style={styles.field}>
          <Text {...text}>Até</Text>
          <StyledInput type="date" name="to" value={to} changeHandle={e => setTo(e.target.value)} />
        </label>
        <StyledButton color={config.color} enabled={!busy} clickHandle={() => void submit()}>{busy ? 'Enviando…' : 'Pedir logs'}</StyledButton>
      </div>
      {formError !== '' && <Text color={config.borderErrorColor} {...text}>{formError}</Text>}
      <Text disabled {...text}>O usuário responde na próxima vez que abrir o app (ou na hora, se já estiver logado). Datas em UTC, até 30 dias.</Text>
    </section>

    <section style={card}>
      <div style={styles.titleRow}>
        <Text textTag={TextTag.H5} {...text}>Pedidos</Text>
        <StyledButton color={config.color} isSecondary clickHandle={() => void load()}>Atualizar</StyledButton>
      </div>
      {loadError && <Text color={config.borderErrorColor} {...text}>Não foi possível carregar os pedidos.</Text>}
      {requests == null && !loadError && <Text disabled {...text}>Carregando…</Text>}
      {requests != null && requests.length === 0 && <Text disabled {...text}>Nenhum pedido ainda.</Text>}
      {requests != null && requests.length > 0 &&
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr style={{ borderBottom: '1px solid ' + config.borderColor }}>
                <th>Pedido</th><th>Usuário</th><th>Período</th><th>Estado</th><th>Arquivos</th><th>Criado em</th><th>Vence em</th>
              </tr>
            </thead>
            <tbody>
              {requests.map(request => {
                const readError = readErrorLabel(request)

                return <tr key={request.id} style={{ borderBottom: '1px solid ' + config.borderColor }}>
                  <td><Link href={`/requests/${request.id}`} style={{ color: config.color }}>{request.id.slice(0, 8)}</Link></td>
                  <td>{request.userId}</td>
                  <td>{request.from} a {request.to}</td>
                  <td>
                    {statusLabel(request)}
                    {readError != null && <div title={readError}>⚠ Não conseguiu ler os logs</div>}
                  </td>
                  <td>{request.fileCount}</td>
                  <td>{formatDateTime(request.createdAt)}</td>
                  <td>{formatDateTime(request.expiresAt)}</td>
                </tr>
              })}
            </tbody>
          </table>
        </div>
      }
    </section>
  </div>
}

const styles: { [key: string]: React.CSSProperties } = {
  page: { display: 'flex', flexDirection: 'column', gap: '1.5rem' },
  form: { display: 'flex', gap: '1rem', alignItems: 'flex-end', flexWrap: 'wrap', margin: '0.75rem 0' },
  field: { display: 'flex', flexDirection: 'column', gap: '0.25rem' },
  titleRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' },
}
