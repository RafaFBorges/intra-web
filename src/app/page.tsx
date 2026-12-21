'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { PasswordInput, StyledButton, StyledInput, Text, TextTag, useTheme } from '@rafafborges/componentes'

import { login } from '@/comunication/session'

const ERRORS = {
  invalid: 'Usuário ou senha inválidos.',
  forbidden: 'Esta conta não tem acesso ao Intra (só Suporte e Admin).',
  tooMany: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.',
  unavailable: 'Serviço indisponível. Tente de novo em instantes.',
}

export default function LoginPage() {
  const router = useRouter()
  const { config } = useTheme()
  const [user, setUser] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (busy || user.trim() === '' || password === '')
      return

    setBusy(true)
    setError('')
    const result = await login(user.trim(), password)
    setBusy(false)

    if (result.kind === 'ok')
      router.replace('/requests')
    else
      setError(ERRORS[result.kind])
  }

  return <div style={styles.container}>
    <Text textTag={TextTag.H2} fontColor={config.fontColor} disabledFontColor={config.disabledFontColor}>Entrar</Text>
    <StyledInput
      name="user"
      value={user}
      placeholder="Usuário"
      changeHandle={e => setUser(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') void submit() }}
    />
    <PasswordInput
      type="password"
      name="password"
      value={password}
      placeholder="Senha"
      changeHandle={e => setPassword(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') void submit() }}
      iconColor={config.iconColor}
    />
    {error !== '' && <Text color={config.borderErrorColor} fontColor={config.fontColor} disabledFontColor={config.disabledFontColor}>{error}</Text>}
    <StyledButton color={config.color} enabled={!busy} clickHandle={() => void submit()}>{busy ? 'Entrando…' : 'Entrar'}</StyledButton>
  </div>
}

const styles: { [key: string]: React.CSSProperties } = {
  container: { display: 'flex', flexDirection: 'column', gap: '1rem', maxWidth: '360px', margin: '3rem auto' },
}
