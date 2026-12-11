import type {
  PaginatedAuditHistory,
  SystemHealthAuditRecord,
  UiAuditReport,
} from '../types/audit'
import { API_BASE } from './apiConfig'
import { authHeaders, handleAuthResponse } from './apiHelpers'

export interface RunAuditParams {
  video_id?: string | null
  check_media_urls: boolean
  simulate_db_write: boolean
}

export async function runPlatformAuditApi(
  params: RunAuditParams
): Promise<SystemHealthAuditRecord> {
  const res = await fetch(`${API_BASE}/server/audit/run`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(params),
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao executar auditoria da plataforma.')
  }
  return res.json()
}

export async function attachUiAuditReportApi(
  auditId: number,
  report: UiAuditReport
): Promise<SystemHealthAuditRecord> {
  const res = await fetch(`${API_BASE}/server/audit/history/${auditId}/ui-audit`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(report),
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao anexar relatório de telas e botões.')
  }
  return res.json()
}

export async function fetchAuditHistoryApi(
  page = 1,
  limit = 10
): Promise<PaginatedAuditHistory> {
  const res = await fetch(`${API_BASE}/server/audit/history?page=${page}&limit=${limit}`, {
    headers: { ...authHeaders() },
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao carregar histórico de auditorias.')
  }
  return res.json()
}

export async function deleteAuditRecordApi(auditId: number): Promise<{ detail: string }> {
  const res = await fetch(`${API_BASE}/server/audit/history/${auditId}`, {
    method: 'DELETE',
    headers: { ...authHeaders() },
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao excluir auditoria.')
  }
  return res.json()
}
