import type { Video, VideoMetrics, PlayerSettings } from '../types/video'
import type {
  LoginResponse,
  User,
  UserInvite,
  CreateInvitePayload,
  CreateUserPayload,
  InviteValidation,
  RegisterInvitePayload,
  SendVerificationCodePayload,
  BulkDeletePayload,
  BulkDeleteResponse,
  PaginatedResponse,
} from '../types/auth'
import { getApiBaseUrl, API_BASE } from './apiConfig'
import {
  getAuthToken,
  setAuthToken,
  removeAuthToken,
  authHeaders,
  handleAuthResponse,
  getMediaUrl,
} from './apiHelpers'
export {
  getApiBaseUrl,
  API_BASE,
  getAuthToken,
  setAuthToken,
  removeAuthToken,
  authHeaders,
  handleAuthResponse,
  getMediaUrl,
}

export { fetchVideoLeads, trackLeadPlay } from './leadsApi'
export { uploadFile } from './uploadApi'


export async function loginApi(credentials: { email: string; password: string }): Promise<LoginResponse> {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
  })
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}))
    throw new Error(errorData.detail || 'Falha ao autenticar.')
  }
  const data: LoginResponse = await res.json()
  setAuthToken(data.access_token)
  return data
}

export async function getCurrentUserApi(): Promise<User> {
  const res = await fetch(`${API_BASE}/auth/me`, {
    headers: {
      ...authHeaders(),
    },
  })
  handleAuthResponse(res)
  if (!res.ok) {
    throw new Error('Sessão expirada ou não autenticado.')
  }
  return res.json()
}

export async function fetchVideos(): Promise<Video[]> {
  const res = await fetch(`${API_BASE}/videos/`, {
    headers: {
      ...authHeaders(),
    },
  })
  handleAuthResponse(res)
  if (!res.ok) throw new Error('Falha ao carregar lista de vídeos.')
  return res.json()
}

export async function fetchVideo(id: string): Promise<Video> {
  const base = getApiBaseUrl()
  const res = await fetch(`${base}/videos/${id}`)
  if (!res.ok) throw new Error('Falha ao carregar dados do vídeo.')
  return res.json()
}

export async function createVideo(data: {
  title: string
  video_url: string
  thumbnail_url?: string
  duration?: number
  player_settings?: Partial<PlayerSettings>
}): Promise<Video> {
  const res = await fetch(`${API_BASE}/videos/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(data),
  })
  handleAuthResponse(res)
  if (!res.ok) throw new Error('Falha ao criar o vídeo.')
  return res.json()
}

export async function updateVideo(
  id: string,
  data: {
    title?: string
    video_url?: string
    thumbnail_url?: string
    duration?: number
    player_settings?: Partial<PlayerSettings>
  }
): Promise<Video> {
  const res = await fetch(`${API_BASE}/videos/${id}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(data),
  })
  handleAuthResponse(res)
  if (!res.ok) throw new Error('Falha ao atualizar o vídeo.')
  return res.json()
}

export async function deleteVideo(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/videos/${id}`, {
    method: 'DELETE',
    headers: {
      ...authHeaders(),
    },
  })
  handleAuthResponse(res)
  if (!res.ok) throw new Error('Falha ao excluir o vídeo.')
}

export async function bulkDeleteVideos(ids: string[]): Promise<{ deleted_count: number; deleted_ids: string[] }> {
  const res = await fetch(`${API_BASE}/videos/bulk-delete`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify({ video_ids: ids }),
  })
  handleAuthResponse(res)
  if (!res.ok) throw new Error('Falha ao excluir os vídeos selecionados.')
  return res.json()
}

export async function fetchVideoMetrics(
  id: string,
  params?: {
    period?: string
    start_date?: string
    end_date?: string
  }
): Promise<VideoMetrics> {
  const query = new URLSearchParams()
  if (params?.period) query.set('period', params.period)
  if (params?.start_date) query.set('start_date', params.start_date)
  if (params?.end_date) query.set('end_date', params.end_date)

  const qs = query.toString() ? `?${query.toString()}` : ''
  const res = await fetch(`${API_BASE}/videos/${id}/metrics${qs}`, {
    headers: {
      ...authHeaders(),
    },
  })
  handleAuthResponse(res)
  if (!res.ok) throw new Error('Falha ao obter métricas do vídeo.')
  return res.json()
}

export async function sendTelemetryEvent(
  videoId: string,
  event: {
    event_type: string
    watch_time_seconds?: number
    session_id?: string
    referer?: string
    lead_id?: string
    name?: string
    phone?: string
  },
  options?: { useBeacon?: boolean }
): Promise<void> {
  const endpoint = `${API_BASE}/videos/${videoId}/events`

  if (options?.useBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    try {
      const blob = new Blob([JSON.stringify(event)], { type: 'application/json' })
      if (navigator.sendBeacon(endpoint, blob)) {
        return
      }
    } catch (err) {
      console.warn('Falha no sendBeacon de telemetria; tentando fetch keepalive.', err)
    }
  }

  try {
    await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event),
      keepalive: true,
    })
  } catch (err) {
    console.error('Erro ao enviar telemetria:', err)
  }
}

export interface FetchUsersParams {
  page?: number
  limit?: number
  role?: string
}

export async function fetchUsers(params: FetchUsersParams = {}): Promise<PaginatedResponse<User>> {
  const qs = new URLSearchParams()
  if (params.page) qs.set('page', String(params.page))
  if (params.limit) qs.set('limit', String(params.limit))
  if (params.role && params.role !== 'all') qs.set('role', params.role)
  const query = qs.toString() ? `?${qs.toString()}` : ''

  const res = await fetch(`${API_BASE}/users/${query}`, {
    headers: { ...authHeaders() },
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao carregar lista de usuários.')
  }
  return res.json()
}

export async function createUser(data: CreateUserPayload): Promise<User> {
  const res = await fetch(`${API_BASE}/users/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(data),
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao criar usuário.')
  }
  return res.json()
}

export async function deleteUser(userId: string): Promise<{ detail: string }> {
  const res = await fetch(`${API_BASE}/users/${userId}`, {
    method: 'DELETE',
    headers: { ...authHeaders() },
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao excluir usuário.')
  }
  return res.json()
}

export interface UpdateUserData {
  name?: string
  email?: string
  phone?: string
  role?: string
  password?: string
}

export async function updateUser(userId: string, data: UpdateUserData): Promise<User> {
  const res = await fetch(`${API_BASE}/users/${userId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(data),
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao atualizar dados do usuário.')
  }
  return res.json()
}

export interface ResetPasswordTriggerResult {
  success: boolean
  message: string
  token: string
  reset_url: string
}

export async function triggerUserPasswordReset(userId: string): Promise<ResetPasswordTriggerResult> {
  const res = await fetch(`${API_BASE}/users/${userId}/reset-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao solicitar redefinição de senha.')
  }
  return res.json()
}

export interface ValidateResetTokenResult {
  valid: boolean
  email: string
  name?: string
}

export async function validateResetToken(token: string): Promise<ValidateResetTokenResult> {
  const res = await fetch(`${API_BASE}/auth/validate-reset-token?token=${encodeURIComponent(token)}`)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Link de redefinição de senha inválido ou expirado.')
  }
  return res.json()
}

export async function executePasswordReset(token: string, password: string): Promise<{ success: boolean; message: string }> {
  const res = await fetch(`${API_BASE}/auth/reset-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ token, password }),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao redefinir a senha.')
  }
  return res.json()
}

export async function createInvite(payload: CreateInvitePayload): Promise<UserInvite> {
  const res = await fetch(`${API_BASE}/users/invites`, {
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
    throw new Error(err.detail || 'Falha ao gerar link de convite.')
  }
  return res.json()
}

export interface FetchInvitesParams {
  page?: number
  limit?: number
}

export async function fetchInvites(params: FetchInvitesParams = {}): Promise<PaginatedResponse<UserInvite>> {
  const qs = new URLSearchParams()
  if (params.page) qs.set('page', String(params.page))
  if (params.limit) qs.set('limit', String(params.limit))
  const query = qs.toString() ? `?${qs.toString()}` : ''

  const res = await fetch(`${API_BASE}/users/invites${query}`, {
    headers: { ...authHeaders() },
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao carregar convites.')
  }
  return res.json()
}

export async function validateInvite(token: string): Promise<InviteValidation> {
  const res = await fetch(`${API_BASE}/auth/invite/${encodeURIComponent(token)}`)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Link de convite inválido ou expirado.')
  }
  return res.json()
}

export async function registerViaInvite(payload: RegisterInvitePayload): Promise<LoginResponse> {
  const res = await fetch(`${API_BASE}/auth/register-invite`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao cadastrar usuário.')
  }
  const data: LoginResponse = await res.json()
  setAuthToken(data.access_token)
  return data
}

export async function deleteInvite(inviteId: string): Promise<{ detail: string }> {
  const res = await fetch(`${API_BASE}/users/invites/${inviteId}`, {
    method: 'DELETE',
    headers: { ...authHeaders() },
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao excluir convite.')
  }
  return res.json()
}

export async function sendVerificationCode(payload: SendVerificationCodePayload): Promise<{ message: string; email: string }> {
  const res = await fetch(`${API_BASE}/auth/send-verification-code`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao enviar código de verificação.')
  }
  return res.json()
}

export async function bulkDeleteUsers(
  input: string[] | BulkDeletePayload
): Promise<BulkDeleteResponse> {
  const body: BulkDeletePayload = Array.isArray(input) ? { ids: input } : input
  const res = await fetch(`${API_BASE}/users/bulk-delete`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(body),
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao excluir usuários selecionados.')
  }
  return res.json()
}

export async function bulkDeleteInvites(
  input: string[] | BulkDeletePayload
): Promise<BulkDeleteResponse> {
  const body: BulkDeletePayload = Array.isArray(input) ? { ids: input } : input
  const res = await fetch(`${API_BASE}/users/invites/bulk-delete`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
    },
    body: JSON.stringify(body),
  })
  handleAuthResponse(res)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail || 'Falha ao excluir convites selecionados.')
  }
  return res.json()
}





