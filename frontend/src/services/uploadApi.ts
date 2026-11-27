import { API_BASE } from './apiConfig'
import { authHeaders, getMediaUrl, handleAuthResponse } from './apiHelpers'

interface PresignResponse {
  direct_upload?: boolean
  upload_url?: string
  public_url?: string
  content_type?: string
}

async function uploadViaBackendFallback(file: File): Promise<{ filename: string; url: string }> {
  const formData = new FormData()
  formData.append('file', file)

  const res = await fetch(`${API_BASE}/videos/upload`, {
    method: 'POST',
    headers: {
      ...authHeaders(),
    },
    body: formData,
  })
  handleAuthResponse(res)

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}))
    throw new Error(errorData.detail || 'Falha ao realizar upload do arquivo.')
  }

  const data = await res.json()
  return {
    filename: data.filename || file.name,
    url: getMediaUrl(data.url),
  }
}

/**
 * Realiza upload direto para o Backblaze B2 via Presigned URL quando disponível,
 * com fallback transparente para o endpoint streaming do backend (/videos/upload).
 */
export async function uploadFile(file: File): Promise<{ filename: string; url: string }> {
  try {
    const presignRes = await fetch(`${API_BASE}/videos/upload/presign`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
      },
      body: JSON.stringify({
        filename: file.name,
        content_type: file.type || undefined,
      }),
    })
    handleAuthResponse(presignRes)

    if (presignRes.ok) {
      const presignData: PresignResponse = await presignRes.json()
      if (presignData?.direct_upload && presignData.upload_url && presignData.public_url) {
        try {
          const putRes = await fetch(presignData.upload_url, {
            method: 'PUT',
            headers: {
              'Content-Type': presignData.content_type || file.type || 'application/octet-stream',
            },
            body: file,
          })
          if (putRes.ok) {
            return {
              filename: file.name,
              url: getMediaUrl(presignData.public_url),
            }
          }
          console.warn('Upload direto ao storage retornou status não-ok; usando fallback do backend.', putRes.status)
        } catch (err) {
          console.warn('Falha no upload direto ao storage (CORS/rede); usando fallback do backend.', err)
        }
      }
    } else if (presignRes.status === 400) {
      const errData = await presignRes.json().catch(() => ({}))
      throw new Error(errData.detail || 'Formato de arquivo não suportado.')
    }
  } catch (err: any) {
    if (err instanceof Error && err.message && err.message.includes('não suportado')) {
      throw err
    }
    console.warn('Não foi possível obter Presigned URL; usando fallback do backend.', err)
  }

  return uploadViaBackendFallback(file)
}
