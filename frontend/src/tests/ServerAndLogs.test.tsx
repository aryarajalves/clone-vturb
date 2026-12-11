import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ServerAndLogsView } from '../components/server/ServerAndLogsView'
import { Sidebar } from '../components/Sidebar'
import * as serverApi from '../services/serverApi'
import * as backupApi from '../services/backupApi'
import * as infraApi from '../services/infraApi'
import type { User } from '../types/auth'

vi.mock('../services/serverApi', () => ({
  fetchServerContainers: vi.fn(),
  fetchContainerLogs: vi.fn(),
}))

vi.mock('../services/backupApi', () => ({
  fetchBackups: vi.fn(),
  fetchBackupMetrics: vi.fn(),
  fetchBackupSchedule: vi.fn(),
  createManualBackup: vi.fn(),
  updateBackupSchedule: vi.fn(),
  restoreBackup: vi.fn(),
  deleteBackup: vi.fn(),
  bulkDeleteBackups: vi.fn(),
  uploadExternalBackup: vi.fn(),
}))

vi.mock('../services/infraApi', () => ({
  fetchInfraMetrics: vi.fn(),
  updateInfraAlertConfig: vi.fn(),
  testInfraWebhook: vi.fn(),
}))

const mockSuperAdmin: User = {
  id: 'super-1',
  email: 'admin@vturb.com',
  name: 'Super Admin',
  role: 'super_admin',
  is_super_admin: true,
  created_at: '2026-01-01T00:00:00Z',
}

const mockInfraSnapshot = {
  hardware: {
    ram_used_gb: 2.72,
    ram_total_gb: 11.54,
    ram_free_gb: 8.82,
    ram_percent: 23.6,
    api_container_ram_mb: 173.8,
    cpu_percent: 11.4,
    cpu_cores: 16,
  },
  database: {
    database_name: 'vturb_db',
    pool_active: 1,
    pool_idle: 4,
    pool_project_open: 5,
    pool_max_simultaneous: 10,
    pool_percent: 10.0,
    uvicorn_workers: 1,
    pool_base_total: 5,
    pool_base_per_worker: 5,
    overflow_total: 5,
    overflow_per_worker: 5,
    global_connections_total: 9,
    global_connections_active: 1,
    global_connections_idle: 8,
    project_size_bytes: 25165824,
    project_size_human: '24 MB',
    cluster_size_bytes: 33554432,
    cluster_size_human: '32 MB',
  },
  peaks_today: {
    peak_date: '2026-12-11',
    max_ram_percent: 23.6,
    max_ram_used_gb: 2.72,
    max_ram_at_brt: '11/12/2026 14:05:20',
    max_cpu_percent: 11.4,
    max_cpu_at_brt: '11/12/2026 14:05:20',
    max_pool_active: 1,
    max_pool_percent: 10.0,
    max_pool_at_brt: '11/12/2026 11:17:24',
  },
  alerts_summary: {
    webhook_active: false,
    pool_alert_enabled: true,
    pool_threshold_percent: 75,
    ram_alert_enabled: true,
    ram_threshold_percent: 80,
    cpu_alert_enabled: true,
    cpu_threshold_percent: 85,
    cooldown_minutes: 15,
    webhook_url: '',
  },
  collected_at_brt: '11/12/2026 14:10:00',
}

describe('Servidor e Logs (Infraestrutura + Backup Automático + Logs)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    vi.mocked(infraApi.fetchInfraMetrics).mockResolvedValue(mockInfraSnapshot)
    vi.mocked(infraApi.updateInfraAlertConfig).mockResolvedValue({
      ...mockInfraSnapshot.alerts_summary,
      webhook_active: true,
      webhook_url: 'https://webhook.site/test-1234',
    })
    vi.mocked(infraApi.testInfraWebhook).mockResolvedValue({
      success: true,
      message: 'Webhook entregue com sucesso (HTTP 200).',
    })
    vi.mocked(serverApi.fetchServerContainers).mockResolvedValue({
      docker_available: true,
      message: null,
      containers: [
        {
          id: 'c-backend',
          name: 'backend',
          service: 'backend',
          image: 'projetovturb-backend',
          state: 'running',
          status: 'Up 15 minutes',
        },
      ],
    })
    vi.mocked(serverApi.fetchContainerLogs).mockResolvedValue({
      docker_available: true,
      container: {
        id: 'c-backend',
        name: 'backend',
        service: 'backend',
        image: 'projetovturb-backend',
        state: 'running',
        status: 'Up 15 minutes',
      },
      lines: [
        {
          timestamp: '2026-12-11T16:50:00Z',
          level: 'info',
          message: 'INFO: Uvicorn running on http://0.0.0.0:8000',
          raw: '2026-12-11T16:50:00Z INFO: Uvicorn running on http://0.0.0.0:8000',
        },
      ],
      total_lines: 1,
      message: null,
    })
    vi.mocked(backupApi.fetchBackups).mockResolvedValue([])
    vi.mocked(backupApi.fetchBackupMetrics).mockResolvedValue({
      total_backups: 0,
      total_size_bytes: 0,
      last_backup_at: null,
      next_backup_at: null,
      retention_limit: 30,
      s3_connected: false,
    } as any)
    vi.mocked(backupApi.fetchBackupSchedule).mockResolvedValue({
      is_active: false,
      frequency: 'hours',
      interval_value: 24,
      s3_folder: 'vturb/backups/',
      retention_limit: 30,
    } as any)
  })

  it('exibe botão "Servidor e Logs" na Sidebar acima de Gestão de Usuário apenas para Super Admin', () => {
    render(<Sidebar currentTab="backups" user={mockSuperAdmin} />)
    const serverBtn = screen.getByTestId('nav-backup-automatico')
    const userBtn = screen.getByTestId('nav-gestao-usuarios')
    expect(serverBtn).toHaveTextContent('Servidor e Logs')
    expect(serverBtn.compareDocumentPosition(userBtn)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('abre em Infraestrutura & Recursos por padrão, navega pelas 3 sub-abas e salva/testa Webhook', async () => {
    const showToast = vi.fn()
    render(<ServerAndLogsView showToast={showToast} />)

    await waitFor(() => {
      expect(screen.getByTestId('infra-resources-subtab')).toBeInTheDocument()
      expect(screen.getByTestId('infra-ram-used')).toHaveTextContent('2.72 GB')
      expect(screen.getByTestId('infra-cpu-percent')).toHaveTextContent('11.4%')
    })

    // Sub-aba Conexões & Banco (PostgreSQL)
    fireEvent.click(screen.getByTestId('subtab-infra-database'))
    expect(screen.getByTestId('infra-database-subtab')).toBeInTheDocument()
    expect(screen.getByTestId('infra-db-size')).toHaveTextContent('24 MB')
    expect(screen.getByTestId('infra-global-connections')).toHaveTextContent('9')

    // Sub-aba Configurações de Alertas (Webhook)
    fireEvent.click(screen.getByTestId('subtab-infra-alerts'))
    expect(screen.getByTestId('infra-alerts-subtab')).toBeInTheDocument()

    fireEvent.change(screen.getByTestId('input-alert-webhook-url'), {
      target: { value: 'https://webhook.site/test-1234' },
    })
    fireEvent.click(screen.getByTestId('btn-test-webhook'))
    await waitFor(() => {
      expect(infraApi.testInfraWebhook).toHaveBeenCalledWith('https://webhook.site/test-1234')
    })

    fireEvent.click(screen.getByTestId('btn-save-alert-config'))
    await waitFor(() => {
      expect(infraApi.updateInfraAlertConfig).toHaveBeenCalledWith(
        expect.objectContaining({
          webhook_url: 'https://webhook.site/test-1234',
          cooldown_minutes: 15,
        })
      )
      expect(showToast).toHaveBeenCalledWith('Configurações de alerta salvas com sucesso!')
    })
  })

  it('permite alternar para as abas Backup Automático (S3) e Logs dos Contêineres', async () => {
    render(<ServerAndLogsView showToast={vi.fn()} />)

    await waitFor(() => {
      expect(screen.getByTestId('infra-overview-tab')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('tab-server-backups'))
    await waitFor(() => {
      expect(screen.getByTestId('backup-management-view')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('tab-server-logs'))
    await waitFor(() => {
      expect(screen.getByTestId('container-logs-tab')).toBeInTheDocument()
      expect(screen.getByTestId('container-card-backend')).toBeInTheDocument()
      expect(screen.getByTestId('logs-terminal-output')).toHaveTextContent('Uvicorn running')
    })
  })
})
