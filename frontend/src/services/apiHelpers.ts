import { API_BASE } from './apiConfig'

const TOKEN_KEY = 'vturb_access_token'

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setAuthToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
}

export function removeAuthToken(): void {
  localStorage.removeItem(TOKEN_KEY)
}

export function authHeaders(): Record<string, string> {
  const token = getAuthToken()
  if (!token) return {}
  return { Authorization: `Bearer ${token}` }
}

export function handleAuthResponse(res: Response): void {
  if (res.status === 401) {
    removeAuthToken()
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('auth:session_expired'))
    }
  }
}

export function getMediaUrl(url?: string): string {
  if (!url) return ''
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:') || url.startsWith('data:')) {
    // Corrige URL do Backblaze B2 quando montada erroneamente com /file/ no endpoint S3
    let normalized = url.replace(/(https?:\/\/s3\.[^/]+\.backblazeb2\.com)\/file\//, '$1/')
    // Corrige URL de CDN Backblaze/Cloudflare se tiver sido salva sem o segmento obrigatório /file/
    if (normalized.includes('/zap-voice/') && !normalized.includes('/file/zap-voice/') && !normalized.includes('.backblazeb2.com')) {
      normalized = normalized.replace('/zap-voice/', '/file/zap-voice/')
    }
    return normalized
  }
  return `${API_BASE}${url}`
}
