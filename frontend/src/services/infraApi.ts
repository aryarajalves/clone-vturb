import type {
  InfraAlertConfig,
  InfraAlertUpdatePayload,
  InfraMetricsSnapshot,
} from '../types/infra'
import { API_BASE } from './apiConfig'
import { authHeaders, handleAuthResponse } from './apiHelpers'

export async function fetchInfraMetrics(): Promise<InfraMetricsSnapshot> {
  const res = await fetch(`${API_BASE}/server/infra/metrics`, {
    headers: { ...authHeaders() },
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao carregar métricas de infraestrutura.')
  }
  return res.json()
}

export async function updateInfraAlertConfig(
  payload: InfraAlertUpdatePayload
): Promise<InfraAlertConfig> {
  const res = await fetch(`${API_BASE}/server/infra/alerts`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(payload),
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao salvar configurações de alerta.')
  }
  return res.json()
}

export async function testInfraWebhook(
  webhookUrl: string
): Promise<{ success: boolean; message: string }> {
  const res = await fetch(`${API_BASE}/server/infra/alerts/test-webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify({ webhook_url: webhookUrl }),
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao testar Webhook.')
  }
  return res.json()
}
