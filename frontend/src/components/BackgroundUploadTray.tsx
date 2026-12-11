import React from 'react'
import { Loader2, CheckCircle2, AlertTriangle, RotateCw, X } from 'lucide-react'
import { useUploadManager } from '../contexts/UploadManagerContext'

export const BackgroundUploadTray: React.FC = () => {
  const { jobs, retryUpload, dismissUpload } = useUploadManager()

  if (jobs.length === 0) return null

  return (
    <div
      data-testid="background-upload-tray"
      style={{
        position: 'fixed',
        bottom: '20px',
        right: '24px',
        width: '340px',
        maxWidth: 'calc(100vw - 32px)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.65rem',
        zIndex: 9500,
      }}
    >
      {jobs.map((job) => {
        const isUploading = job.status === 'uploading'
        const isCompleted = job.status === 'completed'
        const isError = job.status === 'error'

        return (
          <div
            key={job.videoId}
            data-testid={`upload-tray-item-${job.videoId}`}
            style={{
              background: '#0f172a',
              color: '#f8fafc',
              borderRadius: '12px',
              padding: '0.85rem 1rem',
              border: isError
                ? '1px solid rgba(248, 113, 113, 0.45)'
                : isCompleted
                ? '1px solid rgba(16, 185, 129, 0.45)'
                : '1px solid rgba(56, 189, 248, 0.35)',
              boxShadow: '0 14px 32px rgba(2, 6, 23, 0.45)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                {isUploading && (
                  <Loader2 size={16} color="#38bdf8" style={{ animation: 'spin 1s linear infinite', flexShrink: 0 }} />
                )}
                {isCompleted && <CheckCircle2 size={16} color="#10b981" style={{ flexShrink: 0 }} />}
                {isError && <AlertTriangle size={16} color="#f87171" style={{ flexShrink: 0 }} />}

                <span
                  style={{
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {job.videoTitle}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
                <span
                  data-testid={`upload-tray-percent-${job.videoId}`}
                  style={{ fontSize: '0.78rem', fontWeight: 700, color: isError ? '#fca5a5' : isCompleted ? '#34d399' : '#38bdf8' }}
                >
                  {isError ? 'Erro' : `${job.progress}%`}
                </span>
                {!isUploading && (
                  <button
                    type="button"
                    aria-label="Fechar notificação de upload"
                    data-testid={`upload-tray-dismiss-${job.videoId}`}
                    onClick={() => dismissUpload(job.videoId)}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#94a3b8',
                      cursor: 'pointer',
                      padding: '2px',
                      display: 'flex',
                      alignItems: 'center',
                    }}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            {isUploading && (
              <div style={{ width: '100%', height: '6px', background: 'rgba(148, 163, 184, 0.2)', borderRadius: '999px', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${job.progress}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #38bdf8, #6366f1)',
                    transition: 'width 0.25s ease',
                  }}
                />
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', fontSize: '0.76rem', color: '#94a3b8' }}>
              <span>
                {isUploading
                  ? 'Enviando vídeo em segundo plano...'
                  : isCompleted
                  ? 'Upload concluído! Pronto para reprodução.'
                  : job.errorMessage || 'Falha durante o envio.'}
              </span>

              {isError && (
                <button
                  type="button"
                  data-testid={`upload-tray-retry-${job.videoId}`}
                  onClick={() => retryUpload(job.videoId)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    padding: '0.25rem 0.6rem',
                    borderRadius: '6px',
                    border: '1px solid rgba(248, 113, 113, 0.45)',
                    background: 'rgba(239, 68, 68, 0.15)',
                    color: '#fecaca',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <RotateCw size={12} />
                  Tentar novamente
                </button>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
