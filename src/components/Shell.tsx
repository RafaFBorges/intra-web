'use client'

import React, { createContext, useContext, useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { FaMoon as DarkIcon, FaSun as LightIcon } from 'react-icons/fa'
import { StyledButton, Text, TextTag, ThemeOptions, ThemeToggle, useTheme } from '@rafafborges/componentes'

import { SESSION_EXPIRED_EVENT } from '@/comunication/api'
import { Session, currentSession, logout } from '@/comunication/session'

const SessionContext = createContext<Session | null>(null)

// Quem está logado (as páginas só montam depois de a sessão ser conferida)
export function useSession(): Session {
  const session = useContext(SessionContext)
  if (!session)
    throw new Error('useSession fora de uma página com sessão')

  return session
}

const LOGIN_PATH = '/'
const HOME_PATH = '/requests'

// Moldura do app: cabeçalho (título, usuário, tema, sair) e o controle de sessão. Fora do login, sem sessão volta para o login; no login, com
// sessão vai para a lista
export default function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { config, settedTheme, setTheme } = useTheme()
  const [session, setSession] = useState<Session | null>(null)
  const [checked, setChecked] = useState(false)
  const isLogin = pathname === LOGIN_PATH

  useEffect(() => {
    let active = true
    currentSession().then(found => {
      if (!active)
        return

      setSession(found)
      setChecked(true)
      if (found == null && !isLogin)
        router.replace(LOGIN_PATH)
      if (found != null && isLogin)
        router.replace(HOME_PATH)
    })

    return () => { active = false }
  }, [pathname, isLogin, router])

  // O /api avisa quando a sessão acabou de vez (refresh token vencido ou encerrado em outro lugar)
  useEffect(() => {
    const onExpired = () => {
      setSession(null)
      router.replace(LOGIN_PATH)
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)

    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  }, [router])

  async function handleLogout() {
    await logout()
    setSession(null)
    router.replace(LOGIN_PATH)
  }

  const page: React.CSSProperties = { minHeight: '100vh', backgroundColor: config.backgroundColor, color: config.fontColor }

  return <div style={page}>
    <header style={{ ...styles.header, borderBottom: '1px solid ' + config.borderColor }}>
      <Text textTag={TextTag.H4} fontColor={config.fontColor} disabledFontColor={config.disabledFontColor}>Intra · Pedidos de logs</Text>
      <div style={styles.right}>
        {session != null &&
          <Text fontColor={config.fontColor} disabledFontColor={config.disabledFontColor}>{session.name} ({session.role})</Text>
        }
        <ThemeToggle
          name={settedTheme === ThemeOptions.DARK ? 'Escuro' : 'Claro'}
          enabled={settedTheme === ThemeOptions.DARK}
          clickHandle={() => setTheme(settedTheme === ThemeOptions.DARK ? ThemeOptions.LIGHT : ThemeOptions.DARK)}
          EnableIcon={DarkIcon}
          DisableIcon={LightIcon}
        />
        {session != null && <StyledButton color={config.color} clickHandle={handleLogout} isSecondary>Sair</StyledButton>}
      </div>
    </header>
    <main style={styles.main}>
      {checked && (isLogin || session != null) &&
        <SessionContext.Provider value={session}>{children}</SessionContext.Provider>
      }
    </main>
  </div>
}

const styles: { [key: string]: React.CSSProperties } = {
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', padding: '0.75rem 1.5rem', flexWrap: 'wrap' },
  right: { display: 'flex', alignItems: 'center', gap: '1rem' },
  main: { padding: '1.5rem', maxWidth: '1100px', margin: '0 auto' },
}
