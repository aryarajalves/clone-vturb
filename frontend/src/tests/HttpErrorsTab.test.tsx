import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { HttpErrorsTab } from '../components/server/HttpErrorsTab'
import * as httpErrorsApi from '../services/httpErrorsApi'

vi.mock('../services/httpErrorsApi', () => ({
  fetchHttpErrorsApi: vi.fn(),
  deleteHttpErrorApi: vi.fn(),
  bulkDeleteHttpErrorsApi: vi.fn(),
  clearAllHttpErrorsApi: vi.fn(),
}))

const mockErrorItem = {
  id: 42,
  method: 'POST',
  path: '/videos/lead-play',
  query_string: null,
  status_code: 429,
  detail: 'Muitas requisições. Tente novamente em breve.',
  client_ip: '203.0.113.50',
  user_agent: 'Mozilla/5.0',
  duration_ms: 4.5,
  created_at: '2026-12-11T18:05:00Z',
  created_at_brt: '11/12/2026 15:05:00',
}

describe('HttpErrorsTab - Aba de Erros HTTP em Servidor e Logs', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(httpErrorsApi.fetchHttpErrorsApi).mockResolvedValue({
      items: [mockErrorItem],
      total: 1,
      page: 1,
      limit: 20,
      total_pages: 1,
      summary: { total_all: 1, count_5xx: 0, count_429: 1, count_4xx: 1 },
    })
    vi.mocked(httpErrorsApi.deleteHttpErrorApi).mockResolvedValue({ detail: 'Removido' })
    vi.mocked(httpErrorsApi.bulkDeleteHttpErrorsApi).mockResolvedValue({
      deleted_count: 35,
      detail: '35 registro(s) de erro excluído(s) com sucesso.',
    })
    vi.mocked(httpErrorsApi.clearAllHttpErrorsApi).mockResolvedValue({
      deleted_count: 1,
      detail: '1 registro(s) removidos.',
    })
  })

  it('exibe resumo, data/horário de Brasília, status HTTP e permite copiar erros e excluir', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    const showToast = vi.fn()

    render(<HttpErrorsTab showToast={showToast} />)

    await waitFor(() => {
      expect(screen.getByTestId('http-errors-total')).toHaveTextContent('1')
      expect(screen.getByTestId('http-error-row-42')).toHaveTextContent('11/12/2026 15:05:00')
      expect(screen.getByTestId('http-error-row-42')).toHaveTextContent('HTTP 429')
      expect(screen.getByTestId('http-error-row-42')).toHaveTextContent('/videos/lead-play')
    })

    // Copia erros
    fireEvent.click(screen.getByTestId('btn-copy-http-errors'))
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('HTTP 429'))
      expect(screen.getByTestId('btn-copy-http-errors')).toHaveTextContent('Copiado!')
    })

    // Exclui registro via modal claro
    fireEvent.click(screen.getByTestId('btn-delete-http-error-42'))
    expect(screen.getByText('Excluir Erro HTTP')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Sim, Excluir'))

    await waitFor(() => {
      expect(httpErrorsApi.deleteHttpErrorApi).toHaveBeenCalledWith(42)
    })
  })

  it('permite selecionar todos os erros de todas as páginas e excluir em massa', async () => {
    vi.mocked(httpErrorsApi.fetchHttpErrorsApi).mockResolvedValue({
      items: [mockErrorItem],
      total: 35,
      page: 1,
      limit: 20,
      total_pages: 2,
      summary: { total_all: 35, count_5xx: 0, count_429: 1, count_4xx: 35 },
    })
    const showToast = vi.fn()
    render(<HttpErrorsTab showToast={showToast} />)

    await waitFor(() => {
      expect(screen.getByTestId('btn-select-all-http-errors')).toBeInTheDocument()
    })

    // Seleciona todos os 35 erros de todas as páginas
    fireEvent.click(screen.getByTestId('btn-select-all-http-errors'))
    expect(screen.getByTestId('bulk-http-errors-count')).toHaveTextContent('35 erros selecionados')

    fireEvent.click(screen.getByTestId('btn-bulk-delete-http-errors'))
    expect(screen.getByText('Excluir Erros Selecionados')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Sim, Excluir'))

    await waitFor(() => {
      expect(httpErrorsApi.bulkDeleteHttpErrorsApi).toHaveBeenCalledWith({
        select_all: true,
        excluded_ids: [],
        status_group: 'all',
        search: undefined,
      })
    })
  })
})
