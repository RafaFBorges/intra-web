import type { Metadata } from 'next'

import './globals.css'
import { ThemeProvider } from '@rafafborges/componentes'
import Shell from '@/components/Shell'

export const metadata: Metadata = {
  title: { default: 'Intra', template: '%s | Intra' },
  description: 'Pedidos e recebimento de logs dos usuários',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR">
    <body>
      <ThemeProvider>
        <Shell>{children}</Shell>
      </ThemeProvider>
    </body>
  </html>
}
