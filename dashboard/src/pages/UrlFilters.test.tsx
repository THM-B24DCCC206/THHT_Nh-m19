import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { middlewareApi } from '../api/middleware'
import { LogsPage } from './LogsPage'

vi.mock('../api/middleware', () => ({ middlewareApi: { logs: vi.fn() } }))

describe('URL filter synchronization', () => {
  it('hydrates the Logs form and API request from query parameters', async () => {
    const logs = vi.mocked(middlewareApi.logs).mockResolvedValue({ total: 0, logs: [] })
    render(<MemoryRouter initialEntries={['/logs?event_id=EVT-42&destination=finance&status=SUCCESS&is_replay=true']}><LogsPage /></MemoryRouter>)
    await waitFor(() => expect(logs).toHaveBeenCalledWith({ event_id: 'EVT-42', destination: 'finance', status: 'SUCCESS', limit: 500 }, expect.any(AbortSignal)))
    expect(screen.getByPlaceholderText('event_id')).toHaveValue('EVT-42')
    expect(screen.getByRole('switch')).toBeChecked()
  })
})
