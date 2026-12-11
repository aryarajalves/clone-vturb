import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { isSafeButtonToClick } from '../utils/uiAuditRunner'
import { AuditProgressModal } from '../components/server/audit/AuditProgressModal'
import {
  UiAuditResultsSection,
  buildCopyableUiAuditReport,
} from '../components/server/audit/UiAuditResultsSection'
import { PlatformAuditTab } from '../components/server/audit/PlatformAuditTab'
import * as auditApi from '../services/auditApi'
import * as api from '../services/api'

vi.mock('../services/auditApi', () => ({
  runPlatformAuditApi: vi.fn(),
  attachUiAuditReportApi: vi.fn(),
  fetchAuditHistoryApi: vi.fn(),
  deleteAuditRecordApi: vi.fn(),
}))

vi.mock('../services/api', () => ({
  fetchVideos: vi.fn(),
}))

const mockAuditRecord = {
  id: 7,
  trigger_type: 'manual',
  scope_label: 'Todos os vídeos',
  status: 'ok' as const,
  duration_ms: 120.5,
  videos_checked: 2,
  videos_healthy: 2,
  error_count: 0,
  warning_count: 0,
  avg_db_query_ms: 4.18,
  max_db_query_ms: 11.13,
  total_sql_queries: 8,
  issues: [],
  perf_metrics: {
    vitrine_ms: 0.53,
    avg_ttfb_ms: 45.0,
    simulation: { ok: true, duration_ms: 5.65, detail: 'OK (5.65 ms)' },
    video_perf: [
      {
        video_id: 'v-1',
        title: 'VSL Principal',
        analytics_count: 100,
        leads_count: 12,
        db_ms: 3.5,
        sql_queries: 2,
        status: 'fast' as const,
      },
    ],
    integrations: [{ name: 'PostgreSQL / Banco', status: 'ok' as const, detail: 'Conectado (1.2 ms)' }],
    checklist: [{ key: 'videos_media', title: 'Vídeos, Mídias e Thumbnails', status: 'ok' as const, detail: '2/2 vídeos saudáveis' }],
    ui_audit: {
      duration_ms: 3200,
      total_sections: 2,
      ok_sections: 2,
      total_buttons_tested: 8,
      sections: [
        { id: 'videos', label: 'Meus vídeos', buttons_tested: 5, duration_ms: 1500, status: 'ok' as const, errors: [] },
        { id: 'users', label: 'Gestão de Usuário', buttons_tested: 3, duration_ms: 1700, status: 'ok' as const, errors: [] },
      ],
    },
  },
  created_at: '2026-12-11T17:00:00Z',
  created_at_brt: '11/12/2026 14:00:00',
}

describe('Auditoria da Plataforma (uiAuditRunner, Modal, Copiar Relatório e Aba)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(api.fetchVideos).mockResolvedValue([])
    vi.mocked(auditApi.fetchAuditHistoryApi).mockResolvedValue({
      items: [mockAuditRecord],
      total: 1,
      page: 1,
      limit: 10,
      total_pages: 1,
    })
    vi.mocked(auditApi.deleteAuditRecordApi).mockResolvedValue({ detail: 'Excluída' })
  })

  it('isSafeButtonToClick bloqueia botões destrutivos/mutação e permite filtros/abas seguras', () => {
    const safeTab = document.createElement('button')
    safeTab.type = 'button'
    safeTab.textContent = 'Usuários Ativos'
    expect(isSafeButtonToClick(safeTab)).toBe(true)

    const deleteBtn = document.createElement('button')
    deleteBtn.type = 'button'
    deleteBtn.textContent = 'Excluir Usuário'
    expect(isSafeButtonToClick(deleteBtn)).toBe(false)

    const submitBtn = document.createElement('button')
    submitBtn.type = 'submit'
    submitBtn.textContent = 'Filtrar'
    expect(isSafeButtonToClick(submitBtn)).toBe(false)

    const ignoredBtn = document.createElement('button')
    ignoredBtn.type = 'button'
    ignoredBtn.setAttribute('data-audit-ignore', 'true')
    ignoredBtn.textContent = 'Copiar Relatório'
    expect(isSafeButtonToClick(ignoredBtn)).toBe(false)
  })

  it('AuditProgressModal renderiza centralizado com cronômetro e lista de telas ao vivo', () => {
    render(
      <AuditProgressModal
        isOpen={true}
        step={2}
        stepLabel="Varrendo telas..."
        progressPercent={60}
        liveSections={[
          { id: 'videos', label: 'Meus vídeos', buttons_tested: 4, duration_ms: 500, status: 'ok', errors: [] },
        ]}
      />
    )
    expect(screen.getByTestId('audit-progress-modal')).toBeInTheDocument()
    expect(screen.getByTestId('audit-stopwatch')).toHaveTextContent('00:00.0')
    expect(screen.getByTestId('audit-live-sections')).toHaveTextContent('Meus vídeos')
  })

  it('UiAuditResultsSection copia relatório com erros no topo e exibe feedback Copiado!', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    const showToast = vi.fn()

    const report = {
      duration_ms: 2100,
      total_sections: 2,
      ok_sections: 1,
      total_buttons_tested: 5,
      sections: [
        { id: 'videos', label: 'Meus vídeos', buttons_tested: 3, duration_ms: 900, status: 'ok' as const, errors: [] },
        { id: 'users', label: 'Gestão de Usuário', buttons_tested: 2, duration_ms: 1200, status: 'error' as const, errors: ['HTTP 500 em /users/'] },
      ],
    }

    const formatted = buildCopyableUiAuditReport(report)
    expect(formatted).toContain('ERROS ENCONTRADOS')
    expect(formatted).toContain('HTTP 500 em /users/')

    render(<UiAuditResultsSection uiAudit={report} showToast={showToast} />)
    fireEvent.click(screen.getByTestId('btn-copy-ui-audit-report'))

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('HTTP 500 em /users/'))
      expect(screen.getByTestId('btn-copy-ui-audit-report')).toHaveTextContent('Copiado!')
      expect(showToast).toHaveBeenCalled()
    })
  })

  it('PlatformAuditTab exibe métricas, histórico paginado e modal claro de exclusão', async () => {
    const showToast = vi.fn()
    render(<PlatformAuditTab showToast={showToast} />)

    await waitFor(() => {
      expect(screen.getByTestId('audit-overall-status')).toHaveTextContent('Saudável')
      expect(screen.getByTestId('audit-videos-healthy')).toHaveTextContent('2 / 2')
      expect(screen.getByTestId('audit-history-row-7')).toBeInTheDocument()
    })

    // Clica em excluir registro do histórico -> abre DeleteConfirmModal claro
    fireEvent.click(screen.getByTestId('btn-delete-audit-7'))
    expect(screen.getByText('Excluir Registro de Auditoria')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Sim, Excluir'))

    await waitFor(() => {
      expect(auditApi.deleteAuditRecordApi).toHaveBeenCalledWith(7)
    })
  })

  it('permite copiar os problemas detectados e clicar em Abrir Vídeo para redirecionar ao vídeo com erro', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    const onOpenVideo = vi.fn()
    const showToast = vi.fn()

    vi.mocked(auditApi.fetchAuditHistoryApi).mockResolvedValue({
      items: [
        {
          ...mockAuditRecord,
          status: 'critical',
          error_count: 1,
          issues: [
            {
              severity: 'error',
              category: 'Vídeos & Mídias',
              section: 'Embed MCP',
              video_id: 'vid-12345678-abcd',
              video_title: 'Embed MCP',
              message: "Mídia inacessível em 'Embed MCP': Mídia respondeu HTTP 404.",
              recommendation: 'Verifique se o arquivo existe no Backblaze B2/CDN ou reenvie o vídeo.',
            },
          ],
        },
      ],
      total: 1,
      page: 1,
      limit: 10,
      total_pages: 1,
    })

    render(<PlatformAuditTab showToast={showToast} onOpenVideo={onOpenVideo} />)

    await waitFor(() => {
      expect(screen.getByTestId('btn-copy-audit-issues')).toBeInTheDocument()
      expect(screen.getByTestId('btn-open-issue-video-0')).toBeInTheDocument()
    })

    // Copia problemas detectados
    fireEvent.click(screen.getByTestId('btn-copy-audit-issues'))
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Vídeo: Embed MCP (ID: vid-12345678-abcd)'))
      expect(screen.getByTestId('btn-copy-audit-issues')).toHaveTextContent('Copiado!')
    })

    // Clica em Abrir Vídeo
    fireEvent.click(screen.getByTestId('btn-open-issue-video-0'))
    expect(onOpenVideo).toHaveBeenCalledWith('vid-12345678-abcd', 'Embed MCP')
  })
})
