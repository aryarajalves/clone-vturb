import { API_BASE } from './apiConfig'

const MEDIA_ERROR_LABELS: Record<number, string> = {
  1: 'Carregamento abortado pelo navegador',
  2: 'Erro de rede ou bloqueio de provedor/firewall ao baixar mídia',
  3: 'Erro ao decodificar vídeo (codec incompatível ou arquivo corrompido)',
  4: 'URL de mídia inacessível ou formato não suportado',
}

export function getMediaErrorDescription(code?: number | null): string {
  if (!code) return 'Falha desconhecida ao carregar mídia'
  return MEDIA_ERROR_LABELS[code] || `Erro de mídia (código ${code})`
}

export function getCurrentOriginDomain(): string {
  if (typeof document !== 'undefined' && document.referrer) {
    try {
      return new URL(document.referrer).hostname
    } catch {
      // fallback abaixo
    }
  }
  if (typeof window !== 'undefined' && window.location?.hostname) {
    return window.location.hostname
  }
  return 'desconhecido'
}

export function reportPlayerClientError(payload: {
  video_id: string
  error_type: 'domain_blocked' | 'media_error'
  origin_domain?: string
  media_code?: number
  detail?: string
}): void {
  try {
    void fetch(`${API_BASE}/server/http-errors/player-report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        origin_domain: payload.origin_domain || getCurrentOriginDomain(),
        ...payload,
      }),
    }).catch(() => {})
  } catch {
    // Nunca interrompe o player em caso de falha de rede
  }
}
