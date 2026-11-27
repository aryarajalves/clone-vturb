import React, { useState, useRef, useEffect } from 'react'
import type { Video, VideoMetrics, VslPartMetric } from '../../../types/video'
import { getMediaUrl, updateVideo } from '../../../services/api'
import { VTurbMetricsBreakdown, type BreakdownTab } from './VTurbMetricsBreakdown'
import { RetentionChartNavbar, type ChartTab } from './RetentionChartNavbar'
import { RetentionChartCanvas, type ChartVslPartMarker } from './RetentionChartCanvas'
import { RetentionChartScrubber } from './RetentionChartScrubber'
import { RetentionChartPartsBar } from './RetentionChartPartsBar'
import { VTurbLeadsTable } from './VTurbLeadsTable'
import {
  DEFAULT_VSL_PART_COLORS,
  findActiveVslPart,
  formatTime,
  getTimeTicks,
  hourlyTicks,
  getRetentionValues,
  getInterpolatedRetention,
  generateRetentionPaths,
  generateHourlyPaths,
  getDotYCoordinatePct,
  getInterpolatedHourly,
} from './retentionChartHelpers'

interface VTurbRetentionChartProps {
  video: Video
  metrics: VideoMetrics
  defaultTab?: ChartTab
}

export const VTurbRetentionChart: React.FC<VTurbRetentionChartProps> = ({
  video,
  metrics,
  defaultTab = 'retention',
}) => {
  const [activeTab, setActiveTab] = useState<ChartTab>(defaultTab)
  const [showConversions, setShowConversions] = useState(false)
  const [cursorPercent, setCursorPercent] = useState<number>(44) // Ponto padrão 44% (~01:05)
  const [isScrubberVisible, setIsScrubberVisible] = useState(false)
  const chartRef = useRef<HTMLDivElement>(null)

  const [effectiveDuration, setEffectiveDuration] = useState<number>(() =>
    video.duration > 0 ? video.duration : 0
  )

  useEffect(() => {
    if (video.duration > 0) {
      setEffectiveDuration(video.duration)
      return
    }

    if (video.video_url && typeof window !== 'undefined') {
      const mediaUrl = getMediaUrl(video.video_url)
      const tempVideo = document.createElement('video')
      tempVideo.preload = 'metadata'
      tempVideo.src = mediaUrl
      const handleLoadedMetadata = () => {
        if (tempVideo.duration > 0 && !isNaN(tempVideo.duration)) {
          const dur = Math.round(tempVideo.duration)
          setEffectiveDuration(dur)
          updateVideo(video.id, { duration: dur }).catch(() => {})
        }
      }
      tempVideo.addEventListener('loadedmetadata', handleLoadedMetadata)
      return () => {
        tempVideo.removeEventListener('loadedmetadata', handleLoadedMetadata)
      }
    }
  }, [video.id, video.duration, video.video_url])

  const duration = effectiveDuration > 0 ? effectiveDuration : (video.duration > 0 ? video.duration : 147)
  const totalPlays = metrics.total_plays || 0
  const hourlyList = metrics.hourly_distribution || []

  // Marcadores de tempo do eixo X
  const timeTicks = getTimeTicks(duration)

  // Cálculo de retenção nos marcos e interpolação (baseado em espectadores únicos)
  const uniquePlaysCount = metrics.unique_plays ?? 0
  const audienceBase = uniquePlaysCount > 0 ? uniquePlaysCount : totalPlays
  const retentionValues = getRetentionValues(metrics, audienceBase)

  // Dados para o modo horário (24h)
  const maxActivity = Math.max(
    ...hourlyList.map((h) => Math.max(h.impressions, h.plays)),
    1
  )
  const selectedHourIndex = Math.min(23, Math.floor((cursorPercent / 100) * 24))
  const selectedHourData = hourlyList[selectedHourIndex] || {
    hour: selectedHourIndex,
    label: `${String(selectedHourIndex).padStart(2, '0')}:00`,
    impressions: 0,
    plays: 0,
  }

  // Momento do CTA configurado no vídeo para exibição de marcador no gráfico
  const ctaTime =
    metrics.cta_metric?.cta_time_seconds ||
    video.player_settings?.cta_time ||
    video.player_settings?.pitch_delay?.time ||
    0
  const ctaXPercent =
    activeTab === 'retention' && ctaTime > 0 && duration > 0
      ? Math.min(100, Math.max(0, (ctaTime / duration) * 100))
      : undefined
  const ctaLabel =
    metrics.cta_metric?.cta_time_formatted ||
    formatTime(ctaTime)

  const ctaOverride =
    ctaXPercent !== undefined && metrics.cta_metric
      ? {
          xPercent: ctaXPercent,
          audience: metrics.cta_metric.audience_reached,
          retention: metrics.cta_metric.retention_percent,
        }
      : undefined

  // Partes da VSL para marcadores verticais, faixa de retenção geral e tooltip
  const vslPartsMetrics: VslPartMetric[] = React.useMemo(() => {
    if (metrics.vsl_parts_metrics && metrics.vsl_parts_metrics.length > 0) {
      return metrics.vsl_parts_metrics
    }
    const raw = video.player_settings?.vsl_parts || []
    if (raw.length === 0) return []
    const sorted = [...raw].sort((a, b) => a.start_seconds - b.start_seconds)
    return sorted.map((p, idx) => {
      const nextStart = sorted[idx + 1]?.start_seconds
      const endSec = nextStart !== undefined ? nextStart : duration > 0 ? duration : null
      const isZeroStart = p.start_seconds <= 0 && audienceBase > 0
      return {
        id: p.id,
        name: p.name,
        start_seconds: p.start_seconds,
        end_seconds: endSec,
        start_formatted: formatTime(p.start_seconds),
        end_formatted: endSec !== null ? formatTime(endSec) : null,
        is_offer: Boolean(p.is_offer),
        color: p.color || DEFAULT_VSL_PART_COLORS[idx % DEFAULT_VSL_PART_COLORS.length],
        audience_reached: isZeroStart ? audienceBase : 0,
        retention_percent: isZeroStart ? 100 : 0,
      }
    })
  }, [metrics.vsl_parts_metrics, video.player_settings?.vsl_parts, duration, audienceBase])

  const chartPartMarkers: ChartVslPartMarker[] =
    activeTab === 'retention' && duration > 0
      ? vslPartsMetrics.map((part, idx) => ({
          id: part.id,
          name: part.name,
          startFormatted: part.start_formatted,
          xPercent: Math.min(100, Math.max(0, (part.start_seconds / duration) * 100)),
          retentionPercent: part.retention_percent,
          isOffer: part.is_offer,
          color: part.color || DEFAULT_VSL_PART_COLORS[idx % DEFAULT_VSL_PART_COLORS.length],
        }))
      : []

  const partOverrides = chartPartMarkers.map((m, idx) => ({
    xPercent: m.xPercent,
    audience: vslPartsMetrics[idx]?.audience_reached ?? 0,
    retention: m.retentionPercent,
    isOffer: m.isOffer,
  }))

  const currentRetentionData = getInterpolatedRetention(
    cursorPercent,
    retentionValues,
    totalPlays,
    audienceBase,
    ctaOverride,
    partOverrides
  )
  const currentSecs = Math.round((cursorPercent / 100) * duration)
  const currentTimeFormatted = formatTime(currentSecs)
  const activePartMetric = activeTab === 'retention' ? findActiveVslPart(currentSecs, vslPartsMetrics) : undefined
  const activePartTooltip = activePartMetric
    ? {
        name: activePartMetric.name,
        isOffer: activePartMetric.is_offer,
        color: activePartMetric.is_offer
          ? '#f59e0b'
          : activePartMetric.color || '#22c55e',
      }
    : undefined

  // Geração dos caminhos SVG
  const { retentionPathD, retentionAreaD } = generateRetentionPaths(retentionValues)
  const { hourlyPathD, hourlyAreaD } = generateHourlyPaths(hourlyList, maxActivity)

  const activePathD = activeTab === 'hourly' ? hourlyPathD : retentionPathD
  const activeAreaD = activeTab === 'hourly' ? hourlyAreaD : retentionAreaD

  // Posição vertical do ponto no scrubber calculada com a mesma escala exata da curva SVG
  const currentActivityPct =
    activeTab === 'hourly'
      ? getInterpolatedHourly(cursorPercent, hourlyList, maxActivity)
      : totalPlays > 0
      ? currentRetentionData.retention
      : 0

  const dotYPct = getDotYCoordinatePct(currentActivityPct)

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!chartRef.current) return
    const rect = chartRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const pct = Math.max(0, Math.min(100, Math.round((x / rect.width) * 100)))
    setIsScrubberVisible(true)
    setCursorPercent(pct)
  }

  const tabs: { id: ChartTab; label: string }[] = [
    { id: 'retention', label: 'Retenção Geral' },
    { id: 'hourly', label: 'Melhores Horários (24h)' },
    { id: 'countries', label: 'Países' },
    { id: 'devices', label: 'Dispositivos' },
    { id: 'os', label: 'Sistema Operacional' },
    { id: 'browsers', label: 'Navegadores' },
    { id: 'traffic', label: 'Origem do Tráfego' },
    { id: 'leads', label: 'Contatos' },
  ]

  const isGraphView = activeTab === 'retention' || activeTab === 'hourly'

  return (
    <div
      data-testid="vturb-retention-chart"
      style={{
        background: '#0a0c10',
        borderRadius: '16px',
        padding: '1.25rem 1.5rem',
        color: '#ffffff',
        border: '1px solid #1e293b',
        boxShadow: '0 10px 30px rgba(0, 0, 0, 0.4)',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.25rem',
        fontFamily: 'system-ui, -apple-system, sans-serif',
      }}
    >
      {/* Barra de Navegação de Métricas no Topo */}
      <RetentionChartNavbar
        tabs={tabs}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        showConversions={showConversions}
        onToggleConversions={() => setShowConversions(!showConversions)}
      />

      {/* Gráfico de Retenção e Audiência */}
      {isGraphView ? (
        <div>
          <div
            style={{
              display: 'flex',
              position: 'relative',
              height: '260px',
              userSelect: 'none',
            }}
          >
            {/* Eixo Y com Porcentagens */}
            <div
              style={{
                width: '45px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                paddingRight: '0.5rem',
                fontSize: '0.72rem',
                color: '#64748b',
                fontWeight: 600,
                textAlign: 'right',
                marginBottom: '15px',
              }}
            >
              <span>100%</span>
              <span>80%</span>
              <span>60%</span>
              <span>40%</span>
              <span>20%</span>
              <span>0%</span>
            </div>

            {/* Área Principal do Gráfico (Canvas SVG) */}
            <RetentionChartCanvas
              chartRef={chartRef}
              onMouseMove={handleMouseMove}
              onMouseEnter={() => setIsScrubberVisible(true)}
              onMouseLeave={() => setIsScrubberVisible(false)}
              activeAreaD={activeAreaD}
              activePathD={activePathD}
              showConversions={showConversions}
              ctrPercent={metrics.ctr}
              ctaXPercent={ctaXPercent}
              ctaLabel={ctaLabel}
              vslParts={chartPartMarkers}
            >
              {/* Scrubber Interativo: Linha Vertical Tracejada e Ponto (visível apenas no hover) */}
              {isScrubberVisible && (
                <RetentionChartScrubber
                  cursorPercent={cursorPercent}
                  dotYPct={dotYPct}
                  activeTab={activeTab}
                  selectedHourData={selectedHourData}
                  currentTimeFormatted={currentTimeFormatted}
                  currentRetentionData={currentRetentionData}
                  activePart={activePartTooltip}
                  ctaLabel={ctaLabel}
                />
              )}
            </RetentionChartCanvas>
          </div>

          {/* Eixo X com Timestamps ou Horários */}
          <div
            data-testid="vturb-chart-x-axis"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              paddingLeft: '45px',
              paddingTop: '0.5rem',
              fontSize: '0.75rem',
              color: '#64748b',
              fontWeight: 600,
            }}
          >
            {(activeTab === 'hourly' ? hourlyTicks : timeTicks).map((tick, idx) => (
              <span key={idx}>{tick}</span>
            ))}
          </div>

          {/* Faixa Integrada com Retenção Geral por Parte da VSL */}
          {activeTab === 'retention' && vslPartsMetrics.length > 0 && (
            <div style={{ marginTop: '0.85rem' }}>
              <RetentionChartPartsBar
                parts={vslPartsMetrics}
                duration={duration}
                onSelectPartSecond={(secs) => {
                  if (duration > 0) {
                    setIsScrubberVisible(true)
                    setCursorPercent(Math.max(0, Math.min(100, Math.round((secs / duration) * 100))))
                  }
                }}
              />
            </div>
          )}
        </div>
      ) : activeTab === 'leads' ? (
        <VTurbLeadsTable
          video={video}
          period={metrics.period}
          startDate={metrics.start_date}
          endDate={metrics.end_date}
        />
      ) : (
        <VTurbMetricsBreakdown tab={activeTab as BreakdownTab} />
      )}
    </div>
  )
}
