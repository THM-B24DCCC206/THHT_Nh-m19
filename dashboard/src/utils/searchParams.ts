import type { SetURLSearchParams } from 'react-router-dom'

export function readSearchParams<K extends string>(params: URLSearchParams, keys: readonly K[]): Partial<Record<K, string>> {
  return Object.fromEntries(keys.map((key) => [key, params.get(key) || undefined])) as Partial<Record<K, string>>
}

export function writeSearchParams(setParams: SetURLSearchParams, values: object) {
  const next = new URLSearchParams()
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '' && value !== false) next.set(key, String(value))
  })
  setParams(next)
}
