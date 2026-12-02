import type { EventType, IntegrationEvent } from '../types/api'

export function uniqueEventId(prefix = 'EVT-UI'): string {
  return `${prefix}-${Date.now()}-${crypto.randomUUID().slice(0, 8)}`
}

export function createEvent(eventType: EventType, eventId = uniqueEventId()): IntegrationEvent {
  const common = { event_id: eventId, event_type: eventType, timestamp: new Date().toISOString() }
  if (eventType === 'registration.created') {
    return { ...common, payload: { student_id: 'SV0001', student_name: 'Nguyễn Văn An', course_code: 'IT4010', course_name: 'Nhập môn Tích hợp Hệ thống', credits: 3, tuition_fee: 1500000 } }
  }
  if (eventType === 'payment.completed') {
    return { ...common, payload: { student_id: 'SV0001', course_code: 'IT4010', amount_paid: 1500000, payment_method: 'BANK_TRANSFER', receipt_no: `PT-${Date.now()}` } }
  }
  return { ...common, payload: { student_id: 'SV0002', course_code: 'IT4010', reason: 'Sinh viên đổi lịch học phần' } }
}

export function invalidEvent(eventId = uniqueEventId('EVT-BAD')) {
  return { event_id: eventId, event_type: 'unknown.event', payload: {} }
}
