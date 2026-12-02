import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { middlewareApi } from '../api/middleware'
import type { EventResponse, HttpResult, IntegrationEvent } from '../types/api'
import { ProducerPage } from './ProducerPage'

vi.mock('../api/middleware', () => ({ middlewareApi: { sendEvent: vi.fn() } }))

const delivered: HttpResult<EventResponse> = {
  httpStatus: 200,
  durationMs: 12,
  data: {
    event_id: 'EVT-TEST', event_type: 'registration.created', rule_matched: 'R1', overall_status: 'DELIVERED',
    results: [{ destination: 'finance', status: 'SUCCESS', attempts: 1, http_status: 200, error_message: null }],
  },
}

describe('ProducerPage', () => {
  const sendEvent = vi.mocked(middlewareApi.sendEvent)

  beforeEach(() => sendEvent.mockResolvedValue(delivered))

  it('does not call API when a required form field is missing', async () => {
    const user = userEvent.setup()
    render(<ProducerPage />)
    await user.clear(screen.getByLabelText('Course code'))
    await user.click(screen.getByRole('button', { name: /Gửi sự kiện/i }))
    expect(await screen.findByText(/Form chưa hợp lệ/i)).toBeInTheDocument()
    expect(sendEvent).not.toHaveBeenCalled()
  })

  it('sends a valid payload with validator-required fields', async () => {
    const user = userEvent.setup()
    render(<ProducerPage />)
    await user.click(screen.getByRole('button', { name: /Gửi sự kiện/i }))
    await waitFor(() => expect(sendEvent).toHaveBeenCalledOnce())
    const payload = sendEvent.mock.calls[0][0] as IntegrationEvent
    expect(payload).toMatchObject({ event_type: 'registration.created', payload: { student_id: 'SV0001', course_code: 'IT4010', tuition_fee: 1500000 } })
    expect(payload.event_id).toMatch(/^EVT-UI-/)
    expect(Date.parse(payload.timestamp)).not.toBeNaN()
  })

  it('allows intentionally malformed JSON in raw mode', async () => {
    const user = userEvent.setup()
    render(<ProducerPage />)
    await user.click(screen.getByRole('switch'))
    const editor = screen.getByRole('textbox')
    fireEvent.change(editor, { target: { value: '{broken json!!!' } })
    await user.click(screen.getByRole('button', { name: /Gửi sự kiện/i }))
    await waitFor(() => expect(sendEvent).toHaveBeenCalledWith('{broken json!!!'))
  })

  it('generates a different event_id for each normal send', async () => {
    const user = userEvent.setup()
    render(<ProducerPage />)
    const button = screen.getByRole('button', { name: /Gửi sự kiện/i })
    await user.click(button)
    await waitFor(() => expect(sendEvent).toHaveBeenCalledTimes(1))
    await user.click(button)
    await waitFor(() => expect(sendEvent).toHaveBeenCalledTimes(2))
    const first = sendEvent.mock.calls[0][0] as IntegrationEvent
    const second = sendEvent.mock.calls[1][0] as IntegrationEvent
    expect(second.event_id).not.toBe(first.event_id)
  })

  it('does not present HTTP 200 PARTIAL_DLQ as full success', async () => {
    sendEvent.mockResolvedValue({ ...delivered, data: { ...delivered.data, overall_status: 'PARTIAL_DLQ' } })
    const user = userEvent.setup()
    render(<ProducerPage />)
    await user.click(screen.getByRole('button', { name: /Gửi sự kiện/i }))
    expect(await screen.findByText('Chỉ thành công một phần')).toBeInTheDocument()
    expect(screen.getByText('PARTIAL_DLQ')).toBeInTheDocument()
  })
})
