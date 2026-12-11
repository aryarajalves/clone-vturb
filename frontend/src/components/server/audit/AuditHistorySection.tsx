import React from 'react'
import { RefreshCw, Trash2, ChevronLeft, ChevronRight } from 'lucide-react'
import type { SystemHealthAuditRecord } from '../../../types/audit'

interface AuditHistorySectionProps {
  items: SystemHealthAuditRecord[]
  total: number
  page: number
  limit: number
  totalPages: number
  selectedAuditId: number | null
  loading: boolean
  onSelectAudit: (audit: SystemHealthAuditRecord) => void
  onDeleteAudit: (audit: SystemHealthAuditRecord) => void
  onRefresh: () => void
  onPageChange: (page: number) => void
}

const getBadgeStyle = (status: string) => {
  if (status === 'critical') return { label: 'Crítico', bg: '#fee2e2', color: '#dc2626' }
  if (status === 'warning') return { label: 'Avisos', bg: '#fef3c7', color: '#d97706' }
  return { label: 'Saudável', bg: '#dcfce7', color: '#15803d' }
}

export const AuditHistorySection: React.FC<AuditHistorySectionProps> = ({
  items,
  total,
  page,
  limit,
  totalPages,
  selectedAuditId,
  loading,
  onSelectAudit,
  onDeleteAudit,
  onRefresh,
  onPageChange,
}) => {
  const start = total === 0 ? 0 : (page - 1) * limit + 1
  const end = total === 0 ? 0 : Math.min(page * limit, total)

  return (
    <div
      data-testid="audit-history-section"
      style={{
        backgroundColor: '#ffffff',
        borderRadius: '16px',
        border: '1px solid #e2e8f0',
        padding: '1.35rem 1.5rem',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
        <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: '#0f172a' }}>
          Histórico de Auditorias ({total})
        </h4>
        <button
          type="button"
          data-testid="btn-refresh-audit-history"
          data-audit-ignore="true"
          onClick={onRefresh}
          disabled={loading}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.45rem 0.85rem',
            borderRadius: '8px',
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            color: '#334155',
            fontSize: '0.82rem',
            fontWeight: 600,
            cursor: loading ? 'not-allowed' : 'pointer',
          }}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          <span>Atualizar</span>
        </button>
      </div>

      {items.length === 0 ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: '#64748b', fontSize: '0.88rem' }}>
          Nenhuma auditoria executada ainda. Clique em "Executar Auditoria Agora" para iniciar.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {items.map((item) => {
            const badge = getBadgeStyle(item.status)
            const isSelected = item.id === selectedAuditId
            return (
              <div
                key={item.id}
                data-testid={`audit-history-row-${item.id}`}
                onClick={() => onSelectAudit(item)}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '1rem',
                  padding: '0.85rem 1.1rem',
                  borderRadius: '12px',
                  border: isSelected ? '2px solid #16a34a' : '1px solid #e2e8f0',
                  backgroundColor: isSelected ? '#f0fdf4' : '#f8fafc',
                  cursor: 'pointer',
                  transition: 'all 0.15s',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.74rem', fontWeight: 700, padding: '0.2rem 0.65rem', borderRadius: '999px', backgroundColor: badge.bg, color: badge.color }}>
                    {badge.label}
                  </span>
                  <strong style={{ fontSize: '0.88rem', color: '#0f172a' }}>
                    #{item.id} · {item.trigger_type === 'scheduled' ? 'Automática' : 'Manual'} · {item.scope_label}
                  </strong>
                  <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    {item.videos_checked} vídeo(s) · {item.duration_ms.toFixed(1)} ms
                    {item.created_at_brt ? ` · ${item.created_at_brt}` : ''}
                  </span>
                </div>

                <button
                  type="button"
                  data-testid={`btn-delete-audit-${item.id}`}
                  data-audit-ignore="true"
                  title="Excluir registro do histórico"
                  onClick={(e) => {
                    e.stopPropagation()
                    onDeleteAudit(item)
                  }}
                  style={{
                    padding: '0.4rem',
                    borderRadius: '8px',
                    border: '1px solid #fecaca',
                    backgroundColor: '#fef2f2',
                    color: '#ef4444',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            )
          })}
        </div>
      )}

      {/* Rodapé de Paginação */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.5rem', borderTop: '1px solid #f1f5f9', fontSize: '0.82rem', color: '#64748b' }}>
        <span>
          {total === 0 ? '0 registros · Página 1 de 1' : `Exibindo ${start}–${end} de ${total} · Página ${page} de ${totalPages}`}
        </span>
        <div style={{ display: 'flex', gap: '0.45rem' }}>
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(Math.max(1, page - 1))}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
              padding: '0.35rem 0.7rem',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: page <= 1 ? '#94a3b8' : '#334155',
              cursor: page <= 1 ? 'not-allowed' : 'pointer',
            }}
          >
            <ChevronLeft size={14} />
            <span>Anterior</span>
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.25rem',
              padding: '0.35rem 0.7rem',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: page >= totalPages ? '#94a3b8' : '#334155',
              cursor: page >= totalPages ? 'not-allowed' : 'pointer',
            }}
          >
            <span>Próxima</span>
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
    </div>
  )
}
