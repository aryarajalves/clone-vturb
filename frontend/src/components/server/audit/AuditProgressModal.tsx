import React, { useEffect, useState } from 'react'
import { Activity, CheckCircle2, XCircle, Loader2, Clock } from 'lucide-react'
import type { UiAuditSectionResult } from '../../../types/audit'

interface AuditProgressModalProps {
  isOpen: boolean
  step: 1 | 2 | 3
  stepLabel: string
  progressPercent: number
  liveSections: UiAuditSectionResult[]
}

const formatStopwatch = (elapsedMs: number): string => {
  const totalSeconds = Math.floor(elapsedMs / 1000)
  const mins = Math.floor(totalSeconds / 60)
  const secs = totalSeconds % 60
  const tenths = Math.floor((elapsedMs % 1000) / 100)
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`
}

export const AuditProgressModal: React.FC<AuditProgressModalProps> = ({
  isOpen,
  step,
  stepLabel,
  progressPercent,
  liveSections,
}) => {
  const [elapsedMs, setElapsedMs] = useState(0)

  useEffect(() => {
    if (!isOpen) {
      setElapsedMs(0)
      return
    }
    const started = performance.now()
    const timer = window.setInterval(() => {
      setElapsedMs(performance.now() - started)
    }, 100)
    return () => window.clearInterval(timer)
  }, [isOpen])

  if (!isOpen) return null

  return (
    <div
      data-testid="audit-progress-modal-backdrop"
      onClick={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(0, 0, 0, 0.78)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10000,
        padding: '1.5rem',
        boxSizing: 'border-box',
      }}
    >
      <div
        data-testid="audit-progress-modal"
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          border: '1px solid #e2e8f0',
          width: '100%',
          maxWidth: '520px',
          boxShadow: '0 24px 48px rgba(0, 0, 0, 0.28)',
          overflow: 'hidden',
        }}
      >
        {/* Cabeçalho */}
        <div
          style={{
            padding: '1.25rem 1.5rem',
            backgroundColor: '#f8fafc',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
            <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: '#dcfce7', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Activity size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
                Executando Auditoria da Plataforma
              </h3>
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                Etapa {step}/3 · {stepLabel}
              </span>
            </div>
          </div>

          <div
            data-testid="audit-stopwatch"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.35rem 0.7rem',
              borderRadius: '8px',
              backgroundColor: '#e0f2fe',
              color: '#0369a1',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
              fontSize: '0.88rem',
              fontWeight: 700,
            }}
          >
            <Clock size={14} />
            <span>{formatStopwatch(elapsedMs)}</span>
          </div>
        </div>

        {/* Corpo */}
        <div style={{ padding: '1.35rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Barra de Progresso */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#475569', marginBottom: '0.4rem' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600 }}>
                <Loader2 size={14} className="animate-spin" color="#0284c7" />
                <span>{stepLabel}</span>
              </span>
              <strong>{Math.min(100, Math.round(progressPercent))}%</strong>
            </div>
            <div style={{ width: '100%', height: '8px', borderRadius: '999px', backgroundColor: '#e2e8f0', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${Math.min(100, progressPercent)}%`,
                  height: '100%',
                  backgroundColor: '#16a34a',
                  borderRadius: '999px',
                  transition: 'width 0.25s ease',
                }}
              />
            </div>
          </div>

          {/* Lista rolável ao vivo das telas testadas */}
          <div
            data-testid="audit-live-sections"
            style={{
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              backgroundColor: '#f8fafc',
              maxHeight: '220px',
              overflowY: 'auto',
              padding: '0.65rem 0.85rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.45rem',
            }}
          >
            {liveSections.length === 0 ? (
              <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
                Aguardando conclusão da etapa de backend para iniciar a varredura de telas...
              </span>
            ) : (
              liveSections.map((sec) => (
                <div
                  key={sec.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '0.82rem',
                    padding: '0.35rem 0.5rem',
                    borderRadius: '8px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600, color: '#0f172a' }}>
                    {sec.status === 'ok' ? (
                      <CheckCircle2 size={15} color="#16a34a" />
                    ) : (
                      <XCircle size={15} color="#dc2626" />
                    )}
                    <span>{sec.label}</span>
                  </span>
                  <span style={{ color: '#64748b', fontSize: '0.76rem' }}>
                    {sec.buttons_tested} botões · {sec.duration_ms} ms
                  </span>
                </div>
              ))
            )}
          </div>

          <span style={{ fontSize: '0.76rem', color: '#94a3b8', textAlign: 'center' }}>
            Este pop-up fecha automaticamente assim que o relatório completo for salvo.
          </span>
        </div>
      </div>
    </div>
  )
}
