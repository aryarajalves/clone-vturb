import type {
  ContainerListResponse,
  ContainerLogsResponse,
  LogLevelFilter,
} from '../types/server'
import { API_BASE } from './apiConfig'
import { authHeaders, handleAuthResponse } from './apiHelpers'

export async function fetchServerContainers(): Promise<ContainerListResponse> {
  const res = await fetch(`${API_BASE}/server/containers`, {
    headers: { ...authHeaders() },
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao listar contêineres do servidor.')
  }
  return res.json()
}

export interface FetchLogsParams {
  tail?: number
  level?: LogLevelFilter
  search?: string
}

export async function fetchContainerLogs(
  containerId: string,
  params: FetchLogsParams = {}
): Promise<ContainerLogsResponse> {
  const qs = new URLSearchParams()
  if (params.tail) qs.set('tail', String(params.tail))
  if (params.level && params.level !== 'all') qs.set('level', params.level)
  if (params.search && params.search.trim()) qs.set('search', params.search.trim())
  const query = qs.toString() ? `?${qs.toString()}` : ''

  const res = await fetch(`${API_BASE}/server/containers/${encodeURIComponent(containerId)}/logs${query}`, {
    headers: { ...authHeaders() },
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao carregar logs do contêiner.')
  }
  return res.json()
}
