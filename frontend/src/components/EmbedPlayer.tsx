import React, { useEffect, useRef, useState } from 'react'
import type { Video } from '../types/video'
import { fetchVideo, getMediaUrl } from '../services/api'
import { getMediaErrorDescription, reportPlayerClientError } from '../services/playerErrorReporter'
import { SmartAutoplayOverlay } from './SmartAutoplayOverlay'
import { BigPlayOverlay } from './BigPlayOverlay'
import { DirectUnmuteBanner } from './DirectUnmuteBanner'
import { CustomPlayerControls } from './CustomPlayerControls'
import { CtaButtonOverlay } from './CtaButtonOverlay'
import { useDomainProtection } from '../hooks/useDomainProtection'
import { EmbedLoadingState, EmbedErrorState, EmbedBlockedState } from './EmbedPlayerStates'
import {
  EmbedBufferingOverlay,
  EmbedFloatingCloseButton,
  useEmbedTransparency,
  useEmbedFloatingPlayer,
  useEmbedPlayback,
  getOrCreateVisitorId,
  parseEmbedDimensions,
  computeEmbedContainerStyle,
  getVideoPreloadStrategy,
  ensurePreconnectOrigin,
} from './embed'

interface EmbedPlayerProps {
  videoId: string
}

export const EmbedPlayer: React.FC<EmbedPlayerProps> = ({ videoId }) => {
  const [video, setVideo] = useState<Video | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [visitorId] = useState(getOrCreateVisitorId)

  const containerRef = useRef<HTMLDivElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const reportedDomainBlockRef = useRef(false)
  const reportedMediaErrorRef = useRef<number | null>(null)

  const domainBlocked = useDomainProtection(video)
  const { effectiveRatio, configuredWidth, isTransparent, isInsideIframe } = parseEmbedDimensions(video)

  const { isVideoReady, setIsVideoReady } = useEmbedTransparency({
    video,
    videoRef,
    isTransparent,
  })

  const {
    isPlaying,
    setIsPlaying,
    isMuted,
    volumeLevel,
    showCta,
    isSmartAutoplaying,
    showDirectUnmuteBanner,
    currentTime,
    duration,
    currentSpeed,
    areControlsVisible,
    isFullscreen,
    isPlayerVisible,
    trackImpression,
    resetControlsVisibilityTimeout,
    handleTimeUpdate,
    handlePlay,
    handleSmartAutoplayUnmute,
    handleTogglePlay,
    handleToggleMute,
    handleVolumeChange,
    handleRewind10,
    handleForward10,
    handleSeek,
    handleCycleSpeed,
    handleToggleFullscreen,
    handleDirectUnmute,
    handleEnded,
    handleCtaClick,
  } = useEmbedPlayback({
    video,
    videoId,
    visitorId,
    videoRef,
    containerRef,
    setIsVideoReady,
    isVideoReady,
  })

  const {
    isFloatingActive,
    floatingConfig,
    handleDismissFloating,
  } = useEmbedFloatingPlayer({
    video,
    videoId,
    isPlaying,
    setIsPlaying,
    containerRef,
    videoRef,
    isInsideIframe,
  })

  useEffect(() => {
    async function init() {
      try {
        setLoading(true)
        const data = await fetchVideo(videoId)
        setVideo(data)
      } catch (err: any) {
        setError('Vídeo indisponível ou excluído.')
      } finally {
        setLoading(false)
      }
    }
    init()
  }, [videoId, visitorId])

  useEffect(() => {
    if (video?.video_url) {
      ensurePreconnectOrigin(getMediaUrl(video.video_url))
    }
  }, [video?.video_url])

  useEffect(() => {
    if (video && isPlayerVisible && !domainBlocked) {
      trackImpression()
    }
  }, [video, isPlayerVisible, domainBlocked])

  useEffect(() => {
    if (domainBlocked && video && !reportedDomainBlockRef.current) {
      reportedDomainBlockRef.current = true
      reportPlayerClientError({
        video_id: videoId,
        error_type: 'domain_blocked',
      })
    }
  }, [domainBlocked, video, videoId])

  if (loading) return <EmbedLoadingState />
  if (error || !video) return <EmbedErrorState error={error} />
  if (!video.video_url) return <EmbedErrorState error="Este vídeo ainda está sendo enviado. Atualize em instantes." />
  if (domainBlocked) return <EmbedBlockedState />

  const primaryColor = video.player_settings?.primary_color || '#6366f1'
  const antiDownloadActive = video.player_settings?.domain_protection?.anti_download !== false

  const containerStyle = computeEmbedContainerStyle({
    isFloatingActive,
    isFullscreen,
    isTransparent,
    isVideoReady,
    floatingConfig,
    effectiveRatio,
    configuredWidth,
    isInsideIframe,
    borderRadius: video.player_settings?.border_radius,
  })

  return (
    <div
      ref={containerRef}
      data-testid="vturb-embed-player"
      onContextMenu={(e) => {
        if (antiDownloadActive) e.preventDefault()
      }}
      onMouseEnter={resetControlsVisibilityTimeout}
      onMouseMove={resetControlsVisibilityTimeout}
      onMouseLeave={() => {
        if (isPlaying) resetControlsVisibilityTimeout()
      }}
      style={containerStyle}
    >
      <EmbedFloatingCloseButton
        isFloatingActive={isFloatingActive}
        closeable={floatingConfig?.closeable}
        onClose={handleDismissFloating}
      />

      <EmbedBufferingOverlay
        isVideoReady={isVideoReady}
        primaryColor={primaryColor}
      />

      <video
        ref={videoRef}
        src={getMediaUrl(video.video_url)}
        poster={getMediaUrl(video.thumbnail_url)}
        controls={false}
        controlsList={antiDownloadActive ? 'nodownload' : undefined}
        preload={getVideoPreloadStrategy(video)}
        onLoadedData={() => {
          if (videoRef.current) {
            videoRef.current.playbackRate = currentSpeed
            if (videoRef.current.readyState >= 2) {
              requestAnimationFrame(() => setIsVideoReady(true))
            }
          }
        }}
        onCanPlay={() => {
          if (videoRef.current && videoRef.current.readyState >= 3) {
            setIsVideoReady(true)
          }
        }}
        onPlaying={() => {
          requestAnimationFrame(() => setIsVideoReady(true))
        }}
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
        onError={(e) => {
          const mediaErr = e.currentTarget.error
          const code = mediaErr?.code ?? 0
          if (reportedMediaErrorRef.current !== code) {
            reportedMediaErrorRef.current = code
            reportPlayerClientError({
              video_id: videoId,
              error_type: 'media_error',
              media_code: code,
              detail: getMediaErrorDescription(code),
            })
          }
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onClick={handleTogglePlay}
        style={{
          width: '100%',
          height: '100%',
          objectFit: isFullscreen || !isTransparent ? 'contain' : (video.player_settings?.fit_mode || 'contain'),
          cursor: 'pointer',
          backgroundColor: isFullscreen ? '#000000' : isTransparent && isVideoReady ? 'transparent' : '#000000',
        }}
        playsInline
      />

      {/* Barra de Controles Personalizada do Player (Respeita controles visuais e show_controls) */}
      {video.player_settings?.show_controls !== false && (isPlaying || areControlsVisible) && !isSmartAutoplaying && (
        <div
          style={{
            opacity: isPlaying && !areControlsVisible ? 0 : 1,
            pointerEvents: isPlaying && !areControlsVisible ? 'none' : 'auto',
            transition: 'opacity 0.25s ease',
          }}
        >
          <CustomPlayerControls
            isPlaying={isPlaying}
            isMuted={isMuted}
            volumeLevel={volumeLevel}
            currentTime={currentTime}
            duration={duration || video.duration || 60}
            currentSpeed={currentSpeed}
            primaryColor={primaryColor}
            controlsConfig={video.player_settings?.controls_config || undefined}
            chapters={video.player_settings?.chapters || undefined}
            onTogglePlay={handleTogglePlay}
            onToggleMute={handleToggleMute}
            onVolumeChange={handleVolumeChange}
            onRewind10={handleRewind10}
            onForward10={handleForward10}
            onCycleSpeed={handleCycleSpeed}
            onToggleFullscreen={handleToggleFullscreen}
            onSeek={handleSeek}
          />
        </div>
      )}

      {/* Smart Autoplay™ Overlay */}
      {isSmartAutoplaying && (
        <SmartAutoplayOverlay
          settings={video.player_settings?.smart_autoplay}
          onUnmute={handleSmartAutoplayUnmute}
        />
      )}

      {/* Banner Informativo Discreto de Autoplay Direto */}
      {showDirectUnmuteBanner && (
        <DirectUnmuteBanner
          buttonColor={video.player_settings?.smart_autoplay?.button_color || '#ef4444'}
          text={video.player_settings?.smart_autoplay?.text || 'Seu vídeo já começou!'}
          buttonText={video.player_settings?.smart_autoplay?.button_text || 'OUVIR'}
          onUnmute={handleDirectUnmute}
        />
      )}

      {/* Botão de Play Inteligente (Overlay Padrão) */}
      {!isPlaying && !isSmartAutoplaying && (
        <BigPlayOverlay
          primaryColor={primaryColor}
          shape={video.player_settings?.play_button_shape}
          size={video.player_settings?.play_button_size}
          onPlay={handlePlay}
        />
      )}

      {/* Botão de CTA com delay */}
      <CtaButtonOverlay
        show={showCta && Boolean(video.player_settings?.cta_enabled)}
        ctaLink={video.player_settings?.cta_link}
        ctaText={video.player_settings?.cta_text}
        onClick={handleCtaClick}
      />
    </div>
  )
}
