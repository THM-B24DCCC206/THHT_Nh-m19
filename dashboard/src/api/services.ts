import { API_URLS } from '../constants/config'
import type { FaultModeRequest } from '../types/api'
import { createServiceClient } from './client'

export type ServiceName = 'finance' | 'lms' | 'notification'

const clients = {
  finance: createServiceClient(API_URLS.finance),
  lms: createServiceClient(API_URLS.lms),
  notification: createServiceClient(API_URLS.notification),
}

export const destinationApi = {
  records: async (service: ServiceName, signal?: AbortSignal) =>
    (await clients[service].get<unknown>(`/api/${service}/records`, { signal })).data,
  setFaultMode: async (service: ServiceName, body: FaultModeRequest) =>
    (await clients[service].post<unknown>(`/api/${service}/fault-mode`, body)).data,
}
