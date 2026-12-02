/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MIDDLEWARE_URL?: string
  readonly VITE_FINANCE_URL?: string
  readonly VITE_LMS_URL?: string
  readonly VITE_NOTIFICATION_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
