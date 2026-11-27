import React from 'react'
import { Target, Trash2 } from 'lucide-react'
import type { VslPartConfig } from '../../../types/video'
import { DEFAULT_VSL_PART_COLORS } from './retentionChartHelpers'

interface VslPartRowProps {
  part: VslPartConfig
  index: number
  intervalLabel: string
  onUpdate: (index: number, patch: Partial<VslPartConfig>) => void
  onToggleOffer: (index: number) => void
  onCycleColor: (index: number) => void
  onRemove: (index: number) => void
}

export const VslPartRow: React.FC<VslPartRowProps> = ({
  part,
  index,
  intervalLabel,
  onUpdate,
  onToggleOffer,
  onCycleColor,
  onRemove,
}) => {
  const mins = Math.floor(part.start_seconds / 60)
  const secs = part.start_seconds % 60
  const partColor = part.is_offer
    ? '#f59e0b'
    : part.color || DEFAULT_VSL_PART_COLORS[index % DEFAULT_VSL_PART_COLORS.length]

  return (
    <div
      data-testid={`vsl-part-row-${index}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '0.6rem',
        background: '#ffffff',
        padding: '0.65rem 0.85rem',
        borderRadius: '10px',
        border: `1px solid ${part.is_offer ? '#fcd34d' : '#e2e8f0'}`,
      }}
    >
      <button
        type="button"
        title="Trocar cor da parte"
        data-testid={`vsl-part-color-${index}`}
        onClick={() => onCycleColor(index)}
        style={{
          width: '18px',
          height: '18px',
          borderRadius: '50%',
          background: partColor,
          border: '2px solid #ffffff',
          boxShadow: '0 0 0 1px #cbd5e1',
          cursor: 'pointer',
          flexShrink: 0,
        }}
      />

      <input
        type="text"
        placeholder="Nome da parte (ex: Lead)"
        data-testid={`vsl-part-name-${index}`}
        value={part.name}
        onChange={(e) => onUpdate(index, { name: e.target.value })}
        style={{
          flex: '1 1 160px',
          padding: '0.45rem 0.65rem',
          borderRadius: '7px',
          border: '1px solid #cbd5e1',
          fontSize: '0.86rem',
          fontWeight: 600,
          color: '#1e293b',
        }}
      />

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.25rem',
          background: '#f8fafc',
          padding: '0.3rem 0.5rem',
          borderRadius: '7px',
          border: '1px solid #cbd5e1',
        }}
      >
        <span style={{ fontSize: '0.72rem', color: '#64748b', marginRight: '0.2rem' }}>Início:</span>
        <input
          type="number"
          min={0}
          max={240}
          data-testid={`vsl-part-min-${index}`}
          value={mins}
          onChange={(e) => {
            const newMin = Math.max(0, parseInt(e.target.value, 10) || 0)
            onUpdate(index, { start_seconds: newMin * 60 + secs })
          }}
          style={{
            width: '38px',
            border: 'none',
            background: 'transparent',
            textAlign: 'center',
            fontWeight: 700,
            fontSize: '0.86rem',
            outline: 'none',
          }}
        />
        <span style={{ fontSize: '0.75rem', color: '#64748b' }}>m</span>
        <span style={{ color: '#94a3b8', fontWeight: 700 }}>:</span>
        <input
          type="number"
          min={0}
          max={59}
          data-testid={`vsl-part-sec-${index}`}
          value={secs}
          onChange={(e) => {
            const newSec = Math.max(0, Math.min(59, parseInt(e.target.value, 10) || 0))
            onUpdate(index, { start_seconds: mins * 60 + newSec })
          }}
          style={{
            width: '38px',
            border: 'none',
            background: 'transparent',
            textAlign: 'center',
            fontWeight: 700,
            fontSize: '0.86rem',
            outline: 'none',
          }}
        />
        <span style={{ fontSize: '0.75rem', color: '#64748b' }}>s</span>
      </div>

      <span
        style={{
          fontSize: '0.74rem',
          color: '#64748b',
          fontWeight: 600,
          background: '#f1f5f9',
          padding: '0.25rem 0.5rem',
          borderRadius: '6px',
        }}
      >
        {intervalLabel}
      </span>

      <button
        type="button"
        data-testid={`vsl-part-offer-${index}`}
        onClick={() => onToggleOffer(index)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.3rem',
          padding: '0.4rem 0.65rem',
          borderRadius: '7px',
          border: `1px solid ${part.is_offer ? '#f59e0b' : '#cbd5e1'}`,
          background: part.is_offer ? '#fef3c7' : '#ffffff',
          color: part.is_offer ? '#b45309' : '#475569',
          fontSize: '0.78rem',
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        <Target size={13} />
        <span>{part.is_offer ? 'Oferta (CTA)' : 'Marcar Oferta'}</span>
      </button>

      <button
        type="button"
        aria-label="Remover parte"
        data-testid={`vsl-part-remove-${index}`}
        onClick={() => onRemove(index)}
        style={{
          padding: '0.42rem',
          borderRadius: '7px',
          border: '1px solid #fecaca',
          background: '#fef2f2',
          color: '#dc2626',
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Trash2 size={15} />
      </button>
    </div>
  )
}
