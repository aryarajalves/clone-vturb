import { API_BASE } from './apiConfig'
import { authHeaders, getMediaUrl, handleAuthResponse } from './apiHelpers'

interface PresignResponse {
  direct_upload?: boolean
  upload_url?: string
  public_url?: string
  content_type?: string
}

export interface UploadFileOptions {
  onProgress?: (percent: number) => void
}

function uploadWithXhr(
  method: 'PUT' | 'POST',
  url: string,
  body: XMLHttpRequestBodyInit,
  headers: Record<string, string>,
  onProgress?: (percent: number) => void,
  emitSessionExpired = false
): Promise<{ ok: boolean; status: number; responseText: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open(method, url, true)

    Object.entries(headers).forEach(([key, value]) => {
      if (value) xhr.setRequestHeader(key, value)
    })

    if (xhr.upload && onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          const pct = Math.min(99, Math.max(1, Math.round((event.loaded / event.total) * 100)))
          onProgress(pct)
        }
      }
    }

    xhr.onload = () => {
      if (emitSessionExpired && xhr.status === 401 && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('auth:session_expired'))
      }
      resolve({
        ok: xhr.status >= 200 && xhr.status < 300,
        status: xhr.status,
        responseText: xhr.responseText || '',
      })
    }

    xhr.onerror = () => reject(new Error('Falha de rede durante o upload.'))
    xhr.onabort = () => reject(new Error('Upload cancelado.'))
    xhr.send(body)
  })
}

async function uploadViaBackendFallback(
  file: File,
  options?: UploadFileOptions
): Promise<{ filename: string; url: string }> {
  const formData = new FormData()
  formData.append('file', file)

  if (options?.onProgress && typeof XMLHttpRequest !== 'undefined') {
    const res = await uploadWithXhr(
      'POST',
      `${API_BASE}/videos/upload`,
      formData,
      { ...authHeaders() },
      options.onProgress,
      true
    )

    if (!res.ok) {
      let detail = 'Falha ao realizar upload do arquivo.'
      try {
        const parsed = JSON.parse(res.responseText)
        if (parsed?.detail) detail = parsed.detail
      } catch {}
      throw new Error(detail)
    }

    options.onProgress(100)
    const data = JSON.parse(res.responseText || '{}')
    return {
      filename: data.filename || file.name,
      url: getMediaUrl(data.url),
    }
  }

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
 * Suporta callback onProgress com progresso real via XMLHttpRequest.
 */
export async function uploadFile(
  file: File,
  options?: UploadFileOptions
): Promise<{ filename: string; url: string }> {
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
        const contentType = presignData.content_type || file.type || 'application/octet-stream'
        try {
          if (options?.onProgress && typeof XMLHttpRequest !== 'undefined') {
            const putRes = await uploadWithXhr(
              'PUT',
              presignData.upload_url,
              file,
              { 'Content-Type': contentType },
              options.onProgress
            )
            if (putRes.ok) {
              options.onProgress(100)
              return {
                filename: file.name,
                url: getMediaUrl(presignData.public_url),
              }
            }
            console.warn('Upload direto ao storage retornou status não-ok; usando fallback do backend.', putRes.status)
          } else {
            const putRes = await fetch(presignData.upload_url, {
              method: 'PUT',
              headers: {
                'Content-Type': contentType,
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
          }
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

  return uploadViaBackendFallback(file, options)
}
