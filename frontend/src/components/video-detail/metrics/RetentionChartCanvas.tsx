import React from 'react'
import { getYCoordinate } from './retentionChartHelpers'

export interface ChartVslPartMarker {
  id: string
  name: string
  startFormatted: string
  xPercent: number
  retentionPercent: number
  isOffer: boolean
  color: string
}

interface RetentionChartCanvasProps {
  chartRef: React.RefObject<HTMLDivElement | null>
  onMouseMove: (e: React.MouseEvent<HTMLDivElement>) => void
  onMouseEnter?: () => void
  onMouseLeave?: () => void
  activeAreaD: string
  activePathD: string
  showConversions: boolean
  ctrPercent: number
  ctaXPercent?: number
  ctaLabel?: string
  vslParts?: ChartVslPartMarker[]
  children: React.ReactNode
}

export const RetentionChartCanvas: React.FC<RetentionChartCanvasProps> = ({
  chartRef,
  onMouseMove,
  onMouseEnter,
  onMouseLeave,
  activeAreaD,
  activePathD,
  showConversions,
  ctrPercent,
  ctaXPercent,
  ctaLabel,
  vslParts = [],
  children,
}) => {
  const hasOfferPartMarker = vslParts.some((p) => p.isOffer && p.xPercent > 0 && p.xPercent <= 100)

  return (
    <div
      ref={chartRef}
      data-testid="vturb-chart-canvas"
      onMouseMove={onMouseMove}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{
        flex: 1,
        position: 'relative',
        background: '#000000',
        borderRadius: '10px',
        overflow: 'hidden',
        cursor: 'crosshair',
        border: '1px solid rgba(255, 255, 255, 0.05)',
      }}
    >
      {/* Linhas de Grade Horizontais */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '15px 0 20px',
          pointerEvents: 'none',
        }}
      >
        <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.07)', width: '100%' }} />
        <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.07)', width: '100%' }} />
        <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.07)', width: '100%' }} />
        <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.07)', width: '100%' }} />
        <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.07)', width: '100%' }} />
        <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.07)', width: '100%' }} />
      </div>

      {/* Curva SVG Neon de Retenção e Audiência */}
      <svg
        viewBox="0 0 1000 200"
        preserveAspectRatio="none"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          zIndex: 2,
          pointerEvents: 'none',
        }}
      >
        <defs>
          <linearGradient id="neonGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#22c55e" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#22c55e" stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <path d={activeAreaD} fill="url(#neonGradient)" />
        <path
          data-testid="vturb-neon-retention-curve"
          d={activePathD}
          fill="none"
          stroke="#22c55e"
          strokeWidth="2.5"
          style={{
            filter: 'drop-shadow(0 0 6px rgba(34, 197, 94, 0.75))',
          }}
        />
        {showConversions && (
          <line
            x1="0"
            y1={getYCoordinate(ctrPercent)}
            x2="1000"
            y2={getYCoordinate(ctrPercent)}
            stroke="#f59e0b"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
        )}
        {vslParts.map(
          (part) =>
            part.xPercent > 0 &&
            part.xPercent <= 100 && (
              <line
                key={part.id}
                data-testid={`chart-part-marker-line-${part.id}`}
                x1={part.xPercent * 10}
                y1="0"
                x2={part.xPercent * 10}
                y2="200"
                stroke={part.isOffer ? '#f59e0b' : part.color}
                strokeWidth={part.isOffer ? '1.8' : '1.3'}
                strokeDasharray="3 3"
                opacity="0.8"
              />
            )
        )}
        {!hasOfferPartMarker && ctaXPercent !== undefined && ctaXPercent > 0 && ctaXPercent <= 100 && (
          <line
            data-testid="chart-cta-marker-line"
            x1={ctaXPercent * 10}
            y1="0"
            x2={ctaXPercent * 10}
            y2="200"
            stroke="#f59e0b"
            strokeWidth="1.5"
            strokeDasharray="3 3"
            opacity="0.85"
          />
        )}
      </svg>

      {/* Badges das Partes da VSL no Topo do Gráfico */}
      {vslParts.map(
        (part) =>
          part.xPercent > 0 &&
          part.xPercent <= 100 && (
            <div
              key={part.id}
              data-testid={`chart-part-badge-${part.id}`}
              style={{
                position: 'absolute',
                left: `${part.xPercent}%`,
                top: '8px',
                transform: 'translateX(-50%)',
                background: part.isOffer ? 'rgba(245, 158, 11, 0.92)' : 'rgba(15, 23, 42, 0.88)',
                color: '#ffffff',
                border: `1px solid ${part.isOffer ? 'rgba(251, 191, 36, 0.8)' : part.color}`,
                fontSize: '0.65rem',
                fontWeight: 700,
                padding: '0.12rem 0.4rem',
                borderRadius: '4px',
                zIndex: 3,
                pointerEvents: 'none',
                whiteSpace: 'nowrap',
              }}
            >
              {part.isOffer ? '🎯 ' : ''}
              {part.name} · {Math.round(part.retentionPercent)}%
            </div>
          )
      )}

      {/* Badge Flutuante no Topo da Linha da Oferta */}
      {!hasOfferPartMarker && ctaXPercent !== undefined && ctaXPercent > 0 && ctaXPercent <= 100 && (
        <div
          data-testid="chart-cta-badge"
          style={{
            position: 'absolute',
            left: `${ctaXPercent}%`,
            top: '8px',
            transform: 'translateX(-50%)',
            background: 'rgba(245, 158, 11, 0.92)',
            color: '#ffffff',
            fontSize: '0.68rem',
            fontWeight: 800,
            padding: '0.15rem 0.45rem',
            borderRadius: '4px',
            zIndex: 3,
            boxShadow: '0 2px 8px rgba(245, 158, 11, 0.4)',
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: '0.2rem',
            letterSpacing: '0.02em',
            whiteSpace: 'nowrap',
          }}
        >
          <span>🎯 Oferta {ctaLabel}</span>
        </div>
      )}

      {/* Scrubber e Tooltip passados como children */}
      {children}
    </div>
  )
}
