import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { errorDescription, toApiError } from '../api/client'
import { middlewareApi } from '../api/middleware'
import type { HealthResponse } from '../types/api'

interface HealthContextValue {
  health?: HealthResponse
  error?: string
  loading: boolean
  lastSync?: string
  pollMs: number
  setPollMs: (value: number) => void
  refresh: () => Promise<void>
}

const HealthContext = createContext<HealthContextValue | undefined>(undefined)

export function HealthProvider({ children }: { children: ReactNode }) {
  const [health, setHealth] = useState<HealthResponse>()
  const [error, setError] = useState<string>()
  const [loading, setLoading] = useState(true)
  const [lastSync, setLastSync] = useState<string>()
  const [pollMs, setPollMs] = useState(10_000)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      setHealth(await middlewareApi.health())
      setError(undefined)
      setLastSync(new Date().toLocaleTimeString('vi-VN'))
    } catch (reason) {
      if (toApiError(reason).kind !== 'cancelled') {
        setError(errorDescription(reason))
        setHealth(undefined)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { queueMicrotask(() => void refresh()) }, [refresh])
  useEffect(() => {
    if (!pollMs) return
    const timer = window.setInterval(() => void refresh(), pollMs)
    return () => window.clearInterval(timer)
  }, [pollMs, refresh])

  const value = useMemo(() => ({ health, error, loading, lastSync, pollMs, setPollMs, refresh }), [error, health, lastSync, loading, pollMs, refresh])
  return <HealthContext.Provider value={value}>{children}</HealthContext.Provider>
}

// The hook shares this module so provider and polling contract cannot drift.
// eslint-disable-next-line react-refresh/only-export-components
export function useHealth() {
  const value = useContext(HealthContext)
  if (!value) throw new Error('useHealth must be used inside HealthProvider')
  return value
}
