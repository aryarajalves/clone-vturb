import type {
  HttpErrorStatusGroup,
  PaginatedHttpErrorsResponse,
} from '../types/httpErrors'
import { API_BASE } from './apiConfig'
import { authHeaders, handleAuthResponse } from './apiHelpers'

export interface FetchHttpErrorsParams {
  page?: number
  limit?: number
  status_group?: HttpErrorStatusGroup
  search?: string
}

export async function fetchHttpErrorsApi(
  params: FetchHttpErrorsParams = {}
): Promise<PaginatedHttpErrorsResponse> {
  const qs = new URLSearchParams()
  if (params.page) qs.set('page', String(params.page))
  if (params.limit) qs.set('limit', String(params.limit))
  if (params.status_group && params.status_group !== 'all') {
    qs.set('status_group', params.status_group)
  }
  if (params.search && params.search.trim()) {
    qs.set('search', params.search.trim())
  }
  const query = qs.toString() ? `?${qs.toString()}` : ''

  const res = await fetch(`${API_BASE}/server/http-errors/${query}`, {
    headers: { ...authHeaders() },
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao carregar erros HTTP.')
  }
  return res.json()
}

export async function deleteHttpErrorApi(errorId: number): Promise<{ detail: string }> {
  const res = await fetch(`${API_BASE}/server/http-errors/${errorId}`, {
    method: 'DELETE',
    headers: { ...authHeaders() },
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao excluir registro de erro HTTP.')
  }
  return res.json()
}

export interface BulkDeleteHttpErrorsPayload {
  ids?: number[]
  select_all?: boolean
  excluded_ids?: number[]
  status_group?: HttpErrorStatusGroup
  search?: string
}

export async function bulkDeleteHttpErrorsApi(
  payload: BulkDeleteHttpErrorsPayload
): Promise<{ deleted_count: number; detail: string }> {
  const res = await fetch(`${API_BASE}/server/http-errors/bulk-delete`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(payload),
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao excluir erros HTTP em massa.')
  }
  return res.json()
}

export async function clearAllHttpErrorsApi(): Promise<{ deleted_count: number; detail: string }> {
  const res = await fetch(`${API_BASE}/server/http-errors/`, {
    method: 'DELETE',
    headers: { ...authHeaders() },
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao limpar histórico de erros HTTP.')
  }
  return res.json()
}
