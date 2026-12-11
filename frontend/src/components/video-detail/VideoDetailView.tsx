import React, { useState } from 'react'
import { ArrowLeft, Video as VideoIcon, Loader2, AlertTriangle, RotateCw } from 'lucide-react'
import type { Video } from '../../types/video'
import { getMediaUrl } from '../../services/api'
import { useUploadManager } from '../../contexts/UploadManagerContext'
import { VideoDetailSidebar, type ActiveTab } from './VideoDetailSidebar'
import { VideoSettingsTab } from './VideoSettingsTab'
import { VideoStylingTab } from './VideoStylingTab'
import { VideoEmbedTab } from './VideoEmbedTab'
import { VideoMetricsTab } from './VideoMetricsTab'
import { VideoTurboTab } from './VideoTurboTab'
import { VideoSmartAutoplayTab } from './VideoSmartAutoplayTab'
import { VideoFloatingPlayerTab } from './VideoFloatingPlayerTab'
import { VideoPitchDelayTab } from './VideoPitchDelayTab'
import { VideoPixelsTab } from './VideoPixelsTab'
import { VideoSecurityTab } from './VideoSecurityTab'

interface VideoDetailViewProps {
  video: Video
  onBack: () => void
  onUpdateVideo: (updated: Video) => void
  showToast: (msg: string) => void
}


export const VideoDetailView: React.FC<VideoDetailViewProps> = ({
  video,
  onBack,
  onUpdateVideo,
  showToast,
}) => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('settings')
  const { getUploadForVideo, retryUpload } = useUploadManager()
  const activeUpload = getUploadForVideo(video.id)

  // Enquanto o upload ainda estiver em andamento, usa o Blob URL local nas prévias visuais sem gravar no banco
  const effectiveVideo: Video =
    !video.video_url && activeUpload?.localPreviewUrl
      ? { ...video, video_url: activeUpload.localPreviewUrl }
      : video

  return (
    <div
      data-testid="video-detail-view"
      style={{ display: 'flex', flexDirection: 'column', flex: 1, width: '100%', height: '100%', minHeight: 0, overflow: 'hidden' }}
    >
      {/* Topo / Header da Mídia (Fixo e visível durante rolagem) */}
      <div
        data-testid="detail-header"
        style={{
          background: '#ffffff',
          borderBottom: '1px solid #e2e8f0',
          padding: '0.85rem 2.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
          zIndex: 80,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
          <button
            type="button"
            data-testid="back-to-videos-btn"
            data-audit-ignore="true"
            onClick={onBack}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              background: 'transparent',
              border: 'none',
              color: '#475569',
              fontSize: '0.875rem',
              fontWeight: 700,
              cursor: 'pointer',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              padding: '0.4rem 0.6rem',
              borderRadius: '6px',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f1f5f9')}
            onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
          >
            <ArrowLeft size={16} />
            Voltar aos Vídeos
          </button>

          {/* Divisor vertical */}
          <div style={{ width: '1px', height: '24px', background: '#cbd5e1' }} />

          {/* Thumbnail e Título do Vídeo Ativo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div
              style={{
                width: '44px',
                height: '28px',
                borderRadius: '4px',
                overflow: 'hidden',
                backgroundColor: '#1e293b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {video.thumbnail_url ? (
                <img
                  src={getMediaUrl(video.thumbnail_url)}
                  alt={video.title}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <VideoIcon size={14} color="#94a3b8" />
              )}
            </div>
            <h2
              data-testid="detail-video-title"
              style={{
                fontSize: '1.15rem',
                fontWeight: 700,
                color: '#0f172a',
                margin: 0,
              }}
            >
              {video.title}
            </h2>
          </div>
        </div>
      </div>

      {/* Banner discreto quando o arquivo do vídeo está sendo enviado em segundo plano */}
      {activeUpload && activeUpload.status === 'uploading' && (
        <div
          data-testid="detail-upload-banner"
          style={{
            background: '#eff6ff',
            borderBottom: '1px solid #bfdbfe',
            padding: '0.5rem 2.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            fontSize: '0.82rem',
            color: '#1e40af',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
            <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
            <span>Enviando vídeo em segundo plano ({activeUpload.progress}%) — você já pode configurar tudo normalmente.</span>
          </div>
          <div style={{ width: '160px', height: '6px', background: '#dbeafe', borderRadius: '999px', overflow: 'hidden' }}>
            <div style={{ width: `${activeUpload.progress}%`, height: '100%', background: '#2563eb', transition: 'width 0.25s ease' }} />
          </div>
        </div>
      )}

      {activeUpload && activeUpload.status === 'error' && (
        <div
          data-testid="detail-upload-error-banner"
          style={{
            background: '#fef2f2',
            borderBottom: '1px solid #fecaca',
            padding: '0.5rem 2.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            fontSize: '0.82rem',
            color: '#b91c1c',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
            <AlertTriangle size={14} />
            <span>Falha ao enviar o arquivo do vídeo: {activeUpload.errorMessage || 'Erro de rede.'}</span>
          </div>
          <button
            type="button"
            onClick={() => retryUpload(video.id)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.3rem 0.7rem',
              borderRadius: '6px',
              border: '1px solid #f87171',
              background: '#ffffff',
              color: '#b91c1c',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <RotateCw size={12} />
            Tentar novamente
          </button>
        </div>
      )}

      {/* Conteúdo: Segunda Barra Lateral + Área de Trabalho Principal */}
      <div style={{ display: 'flex', flex: 1, width: '100%', minHeight: 0, overflow: 'hidden' }}>
        {/* Segunda Barra Lateral Modular (9 opções com badges e ícones) */}
        <VideoDetailSidebar
          video={effectiveVideo}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
        />

        {/* Área Central de Conteúdo da Aba */}
        <main
          data-testid="video-detail-main-content"
          style={{
            flex: 1,
            padding: '2rem 3rem',
            height: '100%',
            overflowY: 'auto',
            background: '#f8fafc',
            minWidth: 0,
          }}
        >
          {activeTab === 'settings' && (
            <VideoSettingsTab
              video={video}
              onSave={onUpdateVideo}
              showToast={showToast}
            />
          )}

          {activeTab === 'styling' && (
            <VideoStylingTab
              video={effectiveVideo}
              onSave={onUpdateVideo}
              showToast={showToast}
            />
          )}

          {activeTab === 'embed' && (
            <VideoEmbedTab
              video={effectiveVideo}
              onSave={onUpdateVideo}
              showToast={showToast}
            />
          )}

          {activeTab === 'metrics' && (
            <VideoMetricsTab
              video={effectiveVideo}
              onSave={onUpdateVideo}
              showToast={showToast}
            />
          )}

          {activeTab === 'turbo' && (
            <VideoTurboTab
              video={effectiveVideo}
              onSave={onUpdateVideo}
              showToast={showToast}
            />
          )}

          {activeTab === 'smart_autoplay' && (
            <VideoSmartAutoplayTab
              video={effectiveVideo}
              onSave={onUpdateVideo}
              showToast={showToast}
            />
          )}

          {activeTab === 'floating_player' && (
            <VideoFloatingPlayerTab
              video={effectiveVideo}
              onSave={onUpdateVideo}
              showToast={showToast}
            />
          )}

          {activeTab === 'pitch_delay' && (
            <VideoPitchDelayTab
              video={effectiveVideo}
              onSave={onUpdateVideo}
              showToast={showToast}
            />
          )}

          {activeTab === 'pixels' && (
            <VideoPixelsTab
              video={effectiveVideo}
              onSave={onUpdateVideo}
              showToast={showToast}
            />
          )}

          {activeTab === 'security' && (
            <VideoSecurityTab
              video={effectiveVideo}
              onSave={onUpdateVideo}
              showToast={showToast}
            />
          )}
        </main>
      </div>
    </div>
  )
}
