import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { middlewareApi } from '../api/middleware'
import type { DlqMessage, HttpResult, ReplayResponse } from '../types/api'
import { DlqPage } from './DlqPage'

vi.mock('../api/middleware', () => ({ middlewareApi: { dlq: vi.fn(), logs: vi.fn(), replay: vi.fn() } }))

const message: DlqMessage = {
  dlq_id: 7, event_id: 'EVT-DLQ-7', event_type: 'registration.created', destination: 'finance',
  reason_type: 'MAX_RETRY_EXCEEDED', error_message: 'Finance unavailable', attempts: 3,
  raw_message: { event_id: 'EVT-DLQ-7', event_type: 'registration.created', timestamp: '2026-12-02T00:00:00Z', payload: { student_id: 'SV1', course_code: 'IT1', tuition_fee: 1 } },
  status: 'PENDING', created_at: '2026-12-02T00:00:00+07:00', replayed_at: null,
}

function renderPage() {
  return render(<MemoryRouter initialEntries={['/dlq']}><DlqPage /></MemoryRouter>)
}

async function openReplayModal(user: ReturnType<typeof userEvent.setup>) {
  await waitFor(() => {
    expect(document.querySelector('.ant-spin-spinning')).not.toBeInTheDocument()
  })
  await user.click(await screen.findByRole('button', { name: /Chi tiết/i }))
  await user.click(screen.getByRole('button', { name: /^Replay$/i }))
  return screen.getByRole('button', { name: /Replay ngay/i })
}

describe('DlqPage replay', () => {
  const dlq = vi.mocked(middlewareApi.dlq)
  const logs = vi.mocked(middlewareApi.logs)
  const replay = vi.mocked(middlewareApi.replay)

  beforeEach(() => {
    dlq.mockResolvedValue({ total: 1, messages: [message] })
    logs.mockResolvedValue({ total: 0, logs: [] })
  })

  it('renders replay success', async () => {
    replay.mockResolvedValue({ httpStatus: 200, durationMs: 10, data: { dlq_id: 7, event_id: message.event_id, status: 'REPLAYED_SUCCESS', replayed_destinations: ['finance'], results: [] } })
    const user = userEvent.setup(); renderPage()
    await user.click(await openReplayModal(user))
    expect(await screen.findByText(/200 REPLAYED_SUCCESS/)).toBeInTheDocument()
  })

  it('does not crash when an error response has no dlq_id or status', async () => {
    const response: HttpResult<ReplayResponse> = { httpStatus: 404, durationMs: 5, data: { error: 'DLQ_NOT_FOUND', message: 'Không tìm thấy DLQ.' } }
    replay.mockResolvedValue(response)
    const user = userEvent.setup(); renderPage()
    await user.click(await openReplayModal(user))
    expect((await screen.findAllByText(/DLQ_NOT_FOUND/)).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Không tìm thấy DLQ/).length).toBeGreaterThan(0)
  })

  it('prevents double-submit while replay is in flight', async () => {
    let resolveReplay!: (value: HttpResult<ReplayResponse>) => void
    replay.mockImplementation(() => new Promise((resolve) => { resolveReplay = resolve }))
    const user = userEvent.setup(); renderPage()
    const confirm = await openReplayModal(user)
    fireEvent.click(confirm); fireEvent.click(confirm)
    expect(replay).toHaveBeenCalledOnce()
    resolveReplay({ httpStatus: 200, durationMs: 10, data: { dlq_id: 7, event_id: message.event_id, status: 'REPLAYED_SUCCESS', replayed_destinations: ['finance'], results: [] } })
    expect(await screen.findByText(/200 REPLAYED_SUCCESS/)).toBeInTheDocument()
  })
})
