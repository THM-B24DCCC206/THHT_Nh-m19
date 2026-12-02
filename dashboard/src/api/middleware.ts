import { middlewareClient } from './client'
import type {
  DlqResponse,
  EventResponse,
  HealthResponse,
  HttpResult,
  IntegrationEvent,
  LogsResponse,
  ReplayResponse,
  RoutingRulesResponse,
} from '../types/api'

export interface LogFilters {
  event_id?: string
  destination?: string
  status?: string
  limit?: number
}

export interface DlqFilters {
  status?: string
  event_id?: string
  destination?: string
  limit?: number
}

export const middlewareApi = {
  health: async (signal?: AbortSignal) =>
    (await middlewareClient.get<HealthResponse>('/api/health', { signal })).data,
  sendEvent: async (event: IntegrationEvent | string): Promise<HttpResult<EventResponse>> => {
    const started = performance.now()
    const response = await middlewareClient.post<EventResponse>('/api/events', event, {
      headers: { 'Content-Type': 'application/json' },
      transformRequest: typeof event === 'string' ? [(body) => body] : undefined,
      validateStatus: () => true,
    })
    return { httpStatus: response.status, data: response.data, durationMs: Math.round(performance.now() - started) }
  },
  logs: async (params?: LogFilters, signal?: AbortSignal) =>
    (await middlewareClient.get<LogsResponse>('/api/logs', { params, signal })).data,
  dlq: async (params?: DlqFilters, signal?: AbortSignal) =>
    (await middlewareClient.get<DlqResponse>('/api/dlq', { params, signal })).data,
  replay: async (dlqId: number, correctedEvent?: Record<string, unknown>): Promise<HttpResult<ReplayResponse>> => {
    const started = performance.now()
    const response = await middlewareClient.post<ReplayResponse>(
      `/api/dlq/${dlqId}/replay`,
      correctedEvent,
      { validateStatus: () => true },
    )
    return { httpStatus: response.status, data: response.data, durationMs: Math.round(performance.now() - started) }
  },
  routingRules: async (signal?: AbortSignal) =>
    (await middlewareClient.get<RoutingRulesResponse>('/api/routing-rules', { signal })).data,
}
