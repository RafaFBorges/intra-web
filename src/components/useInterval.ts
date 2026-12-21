import { useEffect, useRef } from 'react'

// Chama a função a cada intervalo, só com a aba visível. Sempre a versão mais recente da função, sem reiniciar o relógio
export function useVisibleInterval(callback: () => void, intervalMs: number) {
  const saved = useRef(callback)
  useEffect(() => { saved.current = callback }, [callback])

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible')
        saved.current()
    }, intervalMs)

    return () => clearInterval(id)
  }, [intervalMs])
}
