import React, { useState, useEffect } from 'react'
import { Layers, ChevronDown, ChevronUp, Plus, Check, Sparkles } from 'lucide-react'
import type { Video, VslPartConfig } from '../../../types/video'
import { updateVideo } from '../../../services/api'
import { DEFAULT_VSL_PART_COLORS, formatTime } from './retentionChartHelpers'
import { VslPartRow } from './VslPartRow'

interface VslPartsConfigPanelProps {
  video: Video
  onSaved: (updatedVideo: Video) => void
  showToast: (msg: string) => void
}

function buildDefaultTemplate(duration: number): VslPartConfig[] {
  const isShort = duration > 0 && duration < 360
  const t1 = isShort ? Math.max(10, Math.round(duration * 0.2)) : 60
  const t2 = isShort ? Math.max(t1 + 10, Math.round(duration * 0.45)) : 180
  const t3 = isShort ? Math.max(t2 + 10, Math.round(duration * 0.75)) : 300

  return [
    { id: 'part-lead', name: 'Lead', start_seconds: 0, is_offer: false, color: '#22c55e' },
    { id: 'part-historia', name: 'História', start_seconds: t1, is_offer: false, color: '#38bdf8' },
    { id: 'part-conteudo', name: 'Conteúdo', start_seconds: t2, is_offer: false, color: '#a855f7' },
    { id: 'part-oferta', name: 'Oferta', start_seconds: t3, is_offer: true, color: '#f59e0b' },
  ]
}

export const VslPartsConfigPanel: React.FC<VslPartsConfigPanelProps> = ({
  video,
  onSaved,
  showToast,
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [parts, setParts] = useState<VslPartConfig[]>(() => video.player_settings?.vsl_parts || [])

  useEffect(() => {
    setParts(video.player_settings?.vsl_parts || [])
  }, [video.id, video.player_settings?.vsl_parts])

  const sortedPreview = [...parts].sort((a, b) => a.start_seconds - b.start_seconds)

  const handleAddPart = () => {
    const lastSec = sortedPreview.length > 0 ? sortedPreview[sortedPreview.length - 1].start_seconds : -30
    const nextSec = sortedPreview.length === 0 ? 0 : lastSec + 30
    const color = DEFAULT_VSL_PART_COLORS[parts.length % DEFAULT_VSL_PART_COLORS.length]
    setParts((prev) => [
      ...prev,
      {
        id: `part-${Date.now()}-${prev.length + 1}`,
        name: `Parte ${prev.length + 1}`,
        start_seconds: nextSec,
        is_offer: false,
        color,
      },
    ])
  }

  const handleApplyTemplate = () => {
    setParts(buildDefaultTemplate(video.duration || 0))
  }

  const handleUpdatePart = (idx: number, patch: Partial<VslPartConfig>) => {
    setParts((prev) => prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)))
  }

  const handleToggleOffer = (idx: number) => {
    setParts((prev) =>
      prev.map((item, i) => ({
        ...item,
        is_offer: i === idx ? !item.is_offer : false,
      }))
    )
  }

  const handleCycleColor = (idx: number) => {
    const current = parts[idx]?.color || DEFAULT_VSL_PART_COLORS[0]
    const currentIndex = DEFAULT_VSL_PART_COLORS.indexOf(current)
    const nextColor = DEFAULT_VSL_PART_COLORS[(currentIndex + 1) % DEFAULT_VSL_PART_COLORS.length]
    handleUpdatePart(idx, { color: nextColor })
  }

  const handleRemovePart = (idx: number) => {
    setParts((prev) => prev.filter((_, i) => i !== idx))
  }

  const getComputedIntervalLabel = (part: VslPartConfig): string => {
    const orderedIdx = sortedPreview.findIndex((p) => p.id === part.id)
    const startFmt = formatTime(part.start_seconds)
    if (orderedIdx >= 0 && orderedIdx + 1 < sortedPreview.length) {
      return `${startFmt} → ${formatTime(sortedPreview[orderedIdx + 1].start_seconds)}`
    }
    if (video.duration > 0 && video.duration > part.start_seconds) {
      return `${startFmt} → ${formatTime(video.duration)}`
    }
    return `${startFmt} → fim`
  }

  const handleSave = async () => {
    const trimmed = parts.map((p) => ({
      ...p,
      name: p.name.trim(),
      start_seconds: Math.max(0, Math.floor(Number(p.start_seconds) || 0)),
    }))

    if (trimmed.some((p) => !p.name)) {
      showToast('Preencha o nome de todas as partes da VSL.')
      return
    }

    const seenStarts = new Set<number>()
    for (const p of trimmed) {
      if (seenStarts.has(p.start_seconds)) {
        showToast('Cada parte precisa ter um horário de início diferente.')
        return
      }
      seenStarts.add(p.start_seconds)
    }

    const sortedParts = [...trimmed].sort((a, b) => a.start_seconds - b.start_seconds)
    const offerPart = sortedParts.find((p) => p.is_offer)
    const nextCtaTime = offerPart ? offerPart.start_seconds : 0

    try {
      setSaving(true)
      const updatedSettings = {
        ...video.player_settings,
        vsl_parts: sortedParts,
        cta_time: nextCtaTime,
      }
      const updatedVideo = await updateVideo(video.id, { player_settings: updatedSettings })
      setParts(sortedParts)
      onSaved(updatedVideo)
      showToast('Partes da VSL salvas com sucesso!')
    } catch {
      showToast('Erro ao salvar partes da VSL.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      data-testid="vsl-parts-panel-card"
      style={{
        background: '#ffffff',
        borderRadius: '12px',
        border: '1px solid #cbd5e1',
        boxShadow: '0 1px 3px rgba(15, 23, 42, 0.05)',
        overflow: 'hidden',
      }}
    >
      {/* Cabeçalho Recolhível */}
      <div
        style={{
          padding: '0.95rem 1.25rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', flexWrap: 'wrap' }}>
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: '#eef2ff',
              color: '#4f46e5',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Layers size={20} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 700, color: '#1e293b' }}>
                Partes da VSL (Retenção por Etapa)
              </h4>
              <span
                style={{
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  padding: '0.15rem 0.55rem',
                  borderRadius: '999px',
                  background: parts.length > 0 ? '#eef2ff' : '#f1f5f9',
                  color: parts.length > 0 ? '#4338ca' : '#64748b',
                }}
              >
                {parts.length > 0 ? `${parts.length} partes` : 'Não configurado'}
              </span>
            </div>
            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
              Defina apenas o início de cada bloco da VSL e marque qual parte é a Oferta para medir no gráfico.
            </span>
          </div>
        </div>

        <button
          type="button"
          data-testid="vsl-parts-toggle-btn"
          onClick={() => setIsOpen((prev) => !prev)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.5rem 0.95rem',
            borderRadius: '8px',
            border: '1px solid #cbd5e1',
            background: isOpen ? '#f8fafc' : '#ffffff',
            color: '#1e293b',
            fontSize: '0.84rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          <span>{isOpen ? 'Recolher' : 'Configurar Partes'}</span>
          {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>

      {/* Resumo compacto quando recolhido */}
      {!isOpen && sortedPreview.length > 0 && (
        <div
          style={{
            padding: '0 1.25rem 0.9rem',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.4rem',
          }}
        >
          {sortedPreview.map((p) => (
            <span
              key={p.id}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                fontSize: '0.75rem',
                fontWeight: 600,
                padding: '0.2rem 0.55rem',
                borderRadius: '6px',
                background: p.is_offer ? '#fffbeb' : '#f8fafc',
                border: `1px solid ${p.is_offer ? '#fcd34d' : '#e2e8f0'}`,
                color: p.is_offer ? '#92400e' : '#334155',
              }}
            >
              <span
                style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '50%',
                  background: p.is_offer ? '#f59e0b' : p.color || '#22c55e',
                }}
              />
              {p.is_offer ? '🎯 ' : ''}
              {p.name} ({formatTime(p.start_seconds)})
            </span>
          ))}
        </div>
      )}

      {/* Corpo Expandido */}
      {isOpen && (
        <div
          data-testid="vsl-parts-panel-body"
          style={{
            borderTop: '1px solid #e2e8f0',
            padding: '1.1rem 1.25rem',
            background: '#f8fafc',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.85rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.8rem', color: '#475569' }}>
              Cada parte termina automaticamente onde a próxima começa.
            </span>
            <button
              type="button"
              data-testid="vsl-parts-apply-template-btn"
              onClick={handleApplyTemplate}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.4rem 0.75rem',
                borderRadius: '7px',
                border: '1px solid #c7d2fe',
                background: '#eef2ff',
                color: '#4338ca',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Sparkles size={14} />
              <span>Aplicar modelo VSL</span>
            </button>
          </div>

          {parts.length === 0 ? (
            <div
              style={{
                padding: '1.25rem',
                textAlign: 'center',
                background: '#ffffff',
                border: '1px dashed #cbd5e1',
                borderRadius: '10px',
                color: '#64748b',
                fontSize: '0.85rem',
              }}
            >
              Nenhuma parte criada ainda. Clique em <strong>+ Adicionar Parte</strong> ou use <strong>Aplicar modelo VSL</strong>.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {parts.map((part, idx) => (
                <VslPartRow
                  key={part.id}
                  part={part}
                  index={idx}
                  intervalLabel={getComputedIntervalLabel(part)}
                  onUpdate={handleUpdatePart}
                  onToggleOffer={handleToggleOffer}
                  onCycleColor={handleCycleColor}
                  onRemove={handleRemovePart}
                />
              ))}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem', paddingTop: '0.25rem' }}>
            <button
              type="button"
              data-testid="vsl-parts-add-btn"
              onClick={handleAddPart}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.5rem 0.9rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#1e293b',
                fontSize: '0.84rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Plus size={15} />
              <span>Adicionar Parte</span>
            </button>

            <button
              type="button"
              data-testid="vsl-parts-save-btn"
              onClick={handleSave}
              disabled={saving}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.55rem 1.15rem',
                borderRadius: '8px',
                border: 'none',
                background: '#4f46e5',
                color: '#ffffff',
                fontSize: '0.85rem',
                fontWeight: 700,
                cursor: saving ? 'not-allowed' : 'pointer',
                boxShadow: '0 2px 6px rgba(79, 70, 229, 0.25)',
              }}
            >
              <Check size={15} />
              <span>{saving ? 'Salvando...' : 'Salvar Partes'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
