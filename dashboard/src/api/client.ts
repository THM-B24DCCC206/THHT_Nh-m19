import axios, { AxiosError } from 'axios'
import { API_TIMEOUT_MS, API_URLS } from '../constants/config'

export interface ApiError {
  kind: 'http' | 'network' | 'cancelled' | 'unknown'
  message: string
  status?: number
  details?: unknown
}

export function errorDescription(error: unknown): string {
  const apiError = toApiError(error)
  const prefix = apiError.status ? `HTTP ${apiError.status}: ` : ''
  return `${prefix}${apiError.message}`
}

export const middlewareClient = axios.create({
  baseURL: API_URLS.middleware,
  timeout: API_TIMEOUT_MS,
  headers: { Accept: 'application/json' },
})

export function createServiceClient(baseURL: string) {
  return axios.create({ baseURL, timeout: API_TIMEOUT_MS, headers: { Accept: 'application/json' } })
}

export function toApiError(error: unknown): ApiError {
  if (axios.isCancel(error)) return { kind: 'cancelled', message: 'Yêu cầu đã bị hủy.' }
  if (error instanceof AxiosError) {
    if (error.response) {
      const body = error.response.data as { message?: string; detail?: string; error?: string } | undefined
      return {
        kind: 'http',
        status: error.response.status,
        message: body?.message ?? body?.detail ?? body?.error ?? `HTTP ${error.response.status}`,
        details: error.response.data,
      }
    }
    return { kind: 'network', message: 'Không thể kết nối tới dịch vụ.', details: error.message }
  }
  return { kind: 'unknown', message: error instanceof Error ? error.message : 'Lỗi không xác định.' }
}
