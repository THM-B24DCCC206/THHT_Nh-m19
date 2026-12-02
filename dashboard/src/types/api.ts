export type Destination = 'finance' | 'lms' | 'notification'
export type EventType = 'registration.created' | 'payment.completed' | 'registration.cancelled'
export type OverallStatus = 'DELIVERED' | 'PARTIAL_DLQ' | 'SENT_TO_DLQ'
export type DlqStatus = 'PENDING' | 'REPLAYED_SUCCESS' | 'REPLAY_FAILED'
export type DlqReason = 'INVALID_FORMAT' | 'NON_RETRYABLE_ERROR' | 'MAX_RETRY_EXCEEDED'

export interface IntegrationEvent {
  event_id: string
  event_type: EventType
  timestamp: string
  payload: Record<string, unknown> & { student_id: string }
}

export interface DeliveryResult {
  destination: Destination
  status: 'SUCCESS' | 'FAILED_TO_DLQ'
  reason_type?: DlqReason
  attempts: number
  http_status: number | null
  error_message: string | null
  dlq_id?: number | null
}

export interface EventResponse {
  event_id: string
  event_type: string | null
  rule_matched: string | null
  overall_status: OverallStatus
  results: DeliveryResult[]
  error?: string
  message?: string
  dlq_id?: number
}

export interface AuditLog {
  id: number
  event_id: string
  event_type: string | null
  rule_id: string | null
  destination: Destination | 'dlq'
  attempt: number
  status: string
  http_status: number | null
  error_message: string | null
  latency_ms: number | null
  is_replay: boolean
  created_at: string
}

export interface DlqMessage {
  dlq_id: number
  event_id: string
  event_type: string | null
  destination: Destination | 'dlq'
  reason_type: DlqReason
  error_message: string
  attempts: number
  raw_message: unknown
  status: DlqStatus
  created_at: string
  replayed_at: string | null
}

export interface LogsResponse {
  total: number
  logs: AuditLog[]
}

export interface DlqResponse {
  total: number
  messages: DlqMessage[]
}

export interface SummaryCounts {
  total_logs: number
  total_dlq: number
  pending_dlq: number
  replayed_dlq: number
}

export interface HealthResponse {
  service: string
  status: 'OK' | string
  timestamp: string
  config: {
    max_retries: number
    retry_backoff_seconds: number[]
    request_timeout_seconds: number
    destinations: Record<Destination, string>
  }
  summary: SummaryCounts
}

export interface RoutingCondition {
  field: string
  operator: 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte'
  value: unknown
}

export interface RoutingRule {
  rule_id: string
  event_type: EventType
  condition: RoutingCondition | null
  destinations: Destination[]
  description: string
}

export interface RoutingRulesResponse {
  version: string
  description: string
  rules: RoutingRule[]
}

export interface ReplaySuccessResponse {
  dlq_id: number
  event_id: string
  status: 'REPLAYED_SUCCESS'
  replayed_destinations: Destination[]
  results: DeliveryResult[]
}

export interface ReplayFailedResponse {
  dlq_id: number
  event_id?: string
  status: 'REPLAY_FAILED'
  replayed_destinations?: Destination[]
  results?: DeliveryResult[]
  error?: string
  message: string
}

export interface ReplayRequestErrorResponse {
  error: 'DLQ_NOT_FOUND' | 'INVALID_JSON_BODY' | string
  message: string
  dlq_id?: never
  status?: never
}

export type ReplayResponse = ReplaySuccessResponse | ReplayFailedResponse | ReplayRequestErrorResponse

export function hasReplayStatus(response: ReplayResponse): response is ReplaySuccessResponse | ReplayFailedResponse {
  return 'status' in response && response.status !== undefined
}

export function isReplaySuccess(response: ReplayResponse): response is ReplaySuccessResponse {
  return hasReplayStatus(response) && response.status === 'REPLAYED_SUCCESS'
}

export type FaultMode = 'NORMAL' | 'TRANSIENT_FAIL' | 'PERSISTENT_FAIL'

export interface FaultModeRequest {
  mode: FaultMode
  fail_times?: number
}

export interface HttpResult<T> {
  httpStatus: number
  data: T
  durationMs: number
}

export type ScenarioStatus = 'PASS' | 'FAIL' | 'BLOCKED' | 'NOT_RUN'

export interface ScenarioEvidence {
  status: ScenarioStatus
  actual: string
  eventId?: string
  request?: unknown
  response?: unknown
  httpStatus?: number
  durationMs?: number
  logs?: AuditLog[]
  dlq?: DlqMessage[]
  replay?: unknown
  warning?: string
}
