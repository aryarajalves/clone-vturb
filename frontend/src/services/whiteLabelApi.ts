import { getMediaUrl } from './api'
import { API_BASE } from './apiConfig'
import { authHeaders } from './apiHelpers'

export interface WhiteLabelSettings {
  brand_name: string
  logo_icon_url: string | null
  login_image_url: string | null
  updated_at?: string | null
}

export const DEFAULT_WHITE_LABEL: WhiteLabelSettings = {
  brand_name: 'Smart VSL',
  logo_icon_url: null,
  login_image_url: null,
  updated_at: null,
}

export function resolveWhiteLabelAssetUrl(url: string | null | undefined, fallback?: string): string | undefined {
  if (!url || !url.trim()) return fallback
  const trimmed = url.trim()
  if (trimmed.startsWith('/static/')) {
    return getMediaUrl(trimmed)
  }
  return trimmed
}

export async function fetchWhiteLabelSettings(): Promise<WhiteLabelSettings> {
  const res = await fetch(`${API_BASE}/settings/white-label`)
  if (!res.ok) {
    throw new Error('Erro ao carregar configurações de White Label.')
  }
  return res.json()
}

export async function updateWhiteLabelSettings(payload: {
  brand_name: string
  logo_icon_url: string | null
  login_image_url: string | null
}): Promise<WhiteLabelSettings> {
  const res = await fetch(`${API_BASE}/settings/white-label`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.detail || 'Erro ao salvar configurações de White Label.')
  }
  return res.json()
}

export async function resetWhiteLabelSettings(): Promise<WhiteLabelSettings> {
  const res = await fetch(`${API_BASE}/settings/white-label/reset`, {
    method: 'POST',
    headers: {
      ...authHeaders(),
    },
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.detail || 'Erro ao restaurar padrão do White Label.')
  }
  return res.json()
}

export async function uploadWhiteLabelAsset(
  file: File,
  assetType: 'logo_icon' | 'login_image'
): Promise<{ url: string; asset_type: string }> {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('asset_type', assetType)

  const res = await fetch(`${API_BASE}/settings/white-label/upload`, {
    method: 'POST',
    headers: {
      ...authHeaders(),
    },
    body: formData,
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.detail || 'Erro ao enviar imagem.')
  }
  return res.json()
}
