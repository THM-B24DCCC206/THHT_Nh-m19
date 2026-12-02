export const APP_NAME = 'University Integration Hub'

export const API_URLS = {
  middleware: import.meta.env.VITE_MIDDLEWARE_URL ?? 'http://localhost:8000',
  finance: import.meta.env.VITE_FINANCE_URL ?? 'http://localhost:8001',
  lms: import.meta.env.VITE_LMS_URL ?? 'http://localhost:8002',
  notification: import.meta.env.VITE_NOTIFICATION_URL ?? 'http://localhost:8003',
} as const

// Middleware may spend about 9s on three target attempts plus backoff.
export const API_TIMEOUT_MS = 15_000
