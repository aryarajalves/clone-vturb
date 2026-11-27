import React from 'react'
import { Target } from 'lucide-react'
import type { VslPartMetric } from '../../../types/video'
import { DEFAULT_VSL_PART_COLORS } from './retentionChartHelpers'

interface RetentionChartPartsBarProps {
  parts: VslPartMetric[]
  duration: number
  onSelectPartSecond: (seconds: number) => void
}

export const RetentionChartPartsBar: React.FC<RetentionChartPartsBarProps> = ({
  parts,
  duration,
  onSelectPartSecond,
}) => {
  if (!parts || parts.length === 0) return null

  return (
    <div
      data-testid="chart-vsl-parts-strip"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
        gap: '0.6rem',
        paddingTop: '0.35rem',
        borderTop: '1px solid rgba(255, 255, 255, 0.08)',
      }}
    >
      {parts.map((part, idx) => {
        const accent = part.is_offer
          ? '#f59e0b'
          : part.color || DEFAULT_VSL_PART_COLORS[idx % DEFAULT_VSL_PART_COLORS.length]
        const intervalLabel = part.end_formatted
          ? `${part.start_formatted} – ${part.end_formatted}`
          : `${part.start_formatted} – fim`
        const audienceLabel = part.audience_reached === 1 ? '1 pessoa' : `${part.audience_reached} pessoas`

        return (
          <button
            key={part.id}
            type="button"
            data-testid={`chart-vsl-part-item-${part.id}`}
            onClick={() => {
              if (duration > 0) onSelectPartSecond(part.start_seconds)
            }}
            style={{
              textAlign: 'left',
              background: part.is_offer ? 'rgba(245, 158, 11, 0.08)' : 'rgba(255, 255, 255, 0.03)',
              border: `1px solid ${part.is_offer ? 'rgba(245, 158, 11, 0.45)' : 'rgba(255, 255, 255, 0.09)'}`,
              borderTop: `3px solid ${accent}`,
              borderRadius: '8px',
              padding: '0.55rem 0.7rem',
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.2rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.35rem' }}>
              <span
                style={{
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: part.is_offer ? '#fbbf24' : '#f1f5f9',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {part.is_offer && <Target size={12} color="#fbbf24" />}
                {part.name}
              </span>
              <span
                style={{
                  fontSize: '0.88rem',
                  fontWeight: 800,
                  color: part.is_offer ? '#fbbf24' : '#22c55e',
                }}
              >
                {part.retention_percent.toFixed(1).replace(/\.0$/, '').replace('.', ',')}%
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.68rem', color: '#94a3b8' }}>
              <span>{intervalLabel}</span>
              <span>{audienceLabel}</span>
            </div>
          </button>
        )
      })}
    </div>
  )
}
