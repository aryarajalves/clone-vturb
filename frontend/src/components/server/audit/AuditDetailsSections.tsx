import React, { useState } from 'react'
import { CheckCircle2, AlertTriangle, XCircle, Database, Clock, Copy, Check, ExternalLink } from 'lucide-react'
import type { AuditIssue, SystemHealthAuditRecord } from '../../../types/audit'
import { UiAuditResultsSection } from './UiAuditResultsSection'

interface AuditDetailsSectionsProps {
  audit: SystemHealthAuditRecord
  issuesSectionRef: React.RefObject<HTMLDivElement | null>
  showToast: (msg: string) => void
  onOpenVideo?: (videoId?: string, videoTitle?: string) => void
}

export function buildCopyableIssuesReport(
  audit: SystemHealthAuditRecord,
  issues: AuditIssue[]
): string {
  const lines: string[] = [
    `=== PROBLEMAS DETECTADOS NA AUDITORIA #${audit.id} (SmartVSL) ===`,
    `Escopo: ${audit.scope_label} | Erros: ${audit.error_count} | Avisos: ${audit.warning_count}`,
    '',
  ]
  if (issues.length === 0) {
    lines.push('Nenhum problema encontrado no filtro atual.')
    return lines.join('\n')
  }
  issues.forEach((issue, idx) => {
    const sev = issue.severity === 'error' ? 'ERRO' : 'AVISO'
    const videoInfo = issue.video_title
      ? ` | Vídeo: ${issue.video_title}${issue.video_id ? ` (ID: ${issue.video_id})` : ''}`
      : ''
    lines.push(`${idx + 1}. [${sev}] ${issue.category} · ${issue.section}${videoInfo}`)
    lines.push(`   Problema: ${issue.message}`)
    lines.push(`   Como resolver: ${issue.recommendation}`)
    lines.push('')
  })
  return lines.join('\n').trim()
}

const getStatusVisual = (status: string) => {
  if (status === 'critical' || status === 'error') {
    return { label: 'Crítico', bg: '#fee2e2', color: '#dc2626' }
  }
  if (status === 'warning') {
    return { label: 'Avisos', bg: '#fef3c7', color: '#d97706' }
  }
  return { label: 'Saudável', bg: '#dcfce7', color: '#15803d' }
}

export const AuditDetailsSections: React.FC<AuditDetailsSectionsProps> = ({
  audit,
  issuesSectionRef,
  showToast,
  onOpenVideo,
}) => {
  const [issueFilter, setIssueFilter] = useState<'all' | 'error' | 'warning'>('all')
  const [copiedIssues, setCopiedIssues] = useState(false)
  const perf = audit.perf_metrics || {}
  const videoPerf = perf.video_perf || []
  const checklist = perf.checklist || []
  const integrations = perf.integrations || []
  const uiAudit = perf.ui_audit || null
  const simulation = perf.simulation

  const statusVis = getStatusVisual(audit.status)
  const filteredIssues = audit.issues.filter((i) =>
    issueFilter === 'all' ? true : i.severity === issueFilter
  )

  const cardStyle: React.CSSProperties = {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    border: '1px solid #e2e8f0',
    padding: '1.2rem 1.4rem',
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* 4 Cards de Resumo */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
        <div style={cardStyle}>
          <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Status Geral</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginTop: '0.4rem', fontSize: '1.25rem', fontWeight: 800, color: statusVis.color }}>
            {audit.status === 'ok' ? <CheckCircle2 size={20} /> : audit.status === 'warning' ? <AlertTriangle size={20} /> : <XCircle size={20} />}
            <span data-testid="audit-overall-status">{statusVis.label}</span>
          </div>
          <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>{audit.scope_label}</span>
        </div>

        <div style={cardStyle}>
          <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Vídeos Saudáveis</span>
          <div data-testid="audit-videos-healthy" style={{ marginTop: '0.4rem', fontSize: '1.35rem', fontWeight: 800, color: '#0f172a' }}>
            {audit.videos_healthy} / {audit.videos_checked}
          </div>
          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
            {audit.error_count} erro(s) · {audit.warning_count} aviso(s)
          </span>
        </div>

        <div style={cardStyle}>
          <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Velocidade no Banco</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.4rem', fontSize: '1.35rem', fontWeight: 800, color: '#16a34a' }}>
            <Database size={18} />
            <span>{audit.avg_db_query_ms.toFixed(2)} ms</span>
          </div>
          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
            Máx: {audit.max_db_query_ms.toFixed(2)} ms · {audit.total_sql_queries} queries SQL
          </span>
        </div>

        <div style={cardStyle}>
          <span style={{ fontSize: '0.8rem', color: '#64748b' }}>Simulação no Banco</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.4rem', fontSize: '1.2rem', fontWeight: 800, color: simulation?.ok === false ? '#dc2626' : '#16a34a' }}>
            <Clock size={18} />
            <span>{simulation?.detail || 'OK'}</span>
          </div>
          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
            Média TTFB mídia: {(perf.avg_ttfb_ms || 0).toFixed(2)} ms
          </span>
        </div>
      </div>

      {/* Velocidade de Carregamento por Vídeo */}
      <div style={{ ...cardStyle, padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '1.05rem 1.4rem', borderBottom: '1px solid #e2e8f0' }}>
          <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 700, color: '#0f172a' }}>
            Velocidade de Carregamento por Vídeo (Listagem: {(perf.vitrine_ms || 0).toFixed(2)} ms)
          </h4>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                <th style={{ padding: '0.75rem 1.4rem', fontSize: '0.78rem', color: '#64748b' }}>Vídeo</th>
                <th style={{ padding: '0.75rem 1.4rem', fontSize: '0.78rem', color: '#64748b' }}>Eventos / Leads</th>
                <th style={{ padding: '0.75rem 1.4rem', fontSize: '0.78rem', color: '#64748b' }}>Tempo Banco</th>
                <th style={{ padding: '0.75rem 1.4rem', fontSize: '0.78rem', color: '#64748b' }}>Queries SQL</th>
                <th style={{ padding: '0.75rem 1.4rem', fontSize: '0.78rem', color: '#64748b', textAlign: 'right' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {videoPerf.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: '1.5rem', textAlign: 'center', fontSize: '0.86rem', color: '#64748b' }}>
                    Nenhum vídeo cadastrado no escopo selecionado.
                  </td>
                </tr>
              ) : (
                videoPerf.map((vp) => (
                  <tr key={vp.video_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '0.8rem 1.4rem', fontWeight: 600, fontSize: '0.88rem', color: '#0f172a' }}>{vp.title}</td>
                    <td style={{ padding: '0.8rem 1.4rem', fontSize: '0.84rem', color: '#64748b' }}>
                      {vp.analytics_count} eventos · {vp.leads_count} leads
                    </td>
                    <td style={{ padding: '0.8rem 1.4rem', fontSize: '0.86rem', fontWeight: 600, color: '#0f172a' }}>{vp.db_ms.toFixed(2)} ms</td>
                    <td style={{ padding: '0.8rem 1.4rem', fontSize: '0.84rem', color: '#64748b' }}>{vp.sql_queries}</td>
                    <td style={{ padding: '0.8rem 1.4rem', textAlign: 'right' }}>
                      <span
                        style={{
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          padding: '0.2rem 0.6rem',
                          borderRadius: '999px',
                          backgroundColor: vp.status === 'fast' ? '#dcfce7' : vp.status === 'attention' ? '#fef3c7' : '#fee2e2',
                          color: vp.status === 'fast' ? '#15803d' : vp.status === 'attention' ? '#d97706' : '#dc2626',
                        }}
                      >
                        {vp.status === 'fast' ? 'Rápido' : vp.status === 'attention' ? 'Atenção' : 'Lento'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Checklist de Verificações Executadas */}
      {checklist.length > 0 && (
        <div style={cardStyle}>
          <h4 style={{ margin: '0 0 1rem', fontSize: '0.96rem', fontWeight: 700, color: '#0f172a' }}>
            Checklist de Verificações Executadas ({checklist.length})
          </h4>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '0.75rem' }}>
            {checklist.map((item) => (
              <div
                key={item.key}
                style={{
                  padding: '0.85rem 1rem',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#f8fafc',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.6rem',
                }}
              >
                {item.status === 'ok' ? (
                  <CheckCircle2 size={16} color="#16a34a" style={{ flexShrink: 0, marginTop: '2px' }} />
                ) : item.status === 'warning' ? (
                  <AlertTriangle size={16} color="#d97706" style={{ flexShrink: 0, marginTop: '2px' }} />
                ) : (
                  <XCircle size={16} color="#dc2626" style={{ flexShrink: 0, marginTop: '2px' }} />
                )}
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.84rem', color: '#0f172a' }}>{item.title}</div>
                  <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '0.15rem' }}>{item.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Saúde das Integrações & Plataforma */}
      {integrations.length > 0 && (
        <div style={cardStyle}>
          <h4 style={{ margin: '0 0 1rem', fontSize: '0.96rem', fontWeight: 700, color: '#0f172a' }}>
            Saúde das Integrações & Plataforma
          </h4>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '0.75rem' }}>
            {integrations.map((integ) => (
              <div
                key={integ.name}
                style={{
                  padding: '0.85rem 1rem',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#f8fafc',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.35rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <strong style={{ fontSize: '0.84rem', color: '#0f172a' }}>{integ.name}</strong>
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      padding: '0.12rem 0.5rem',
                      borderRadius: '999px',
                      backgroundColor: integ.status === 'ok' ? '#dcfce7' : integ.status === 'warning' ? '#fef3c7' : '#fee2e2',
                      color: integ.status === 'ok' ? '#15803d' : integ.status === 'warning' ? '#b45309' : '#dc2626',
                    }}
                  >
                    {integ.status === 'ok' ? 'OK' : integ.status === 'warning' ? 'Aviso' : 'Erro'}
                  </span>
                </div>
                <span style={{ fontSize: '0.77rem', color: '#64748b' }}>{integ.detail}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Auditoria de Telas & Botões da Barra Lateral */}
      {uiAudit && <UiAuditResultsSection uiAudit={uiAudit} showToast={showToast} />}

      {/* Problemas Detectados */}
      <div ref={issuesSectionRef} data-testid="audit-issues-section" style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
          <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 700, color: '#0f172a' }}>
            Problemas Detectados ({audit.issues.length})
          </h4>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {audit.issues.length > 0 && (
              <button
                type="button"
                data-testid="btn-copy-audit-issues"
                data-audit-ignore="true"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(buildCopyableIssuesReport(audit, filteredIssues))
                    setCopiedIssues(true)
                    showToast('Problemas detectados copiados para a área de transferência!')
                    window.setTimeout(() => setCopiedIssues(false), 2500)
                  } catch {
                    showToast('Não foi possível copiar os problemas detectados.')
                  }
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  padding: '0.35rem 0.8rem',
                  borderRadius: '8px',
                  border: copiedIssues ? '1px solid #86efac' : '1px solid #bae6fd',
                  backgroundColor: copiedIssues ? '#dcfce7' : '#f0f9ff',
                  color: copiedIssues ? '#15803d' : '#0284c7',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {copiedIssues ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedIssues ? 'Copiado!' : 'Copiar Problemas'}</span>
              </button>
            )}
            {(['all', 'error', 'warning'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setIssueFilter(f)}
                style={{
                  padding: '0.32rem 0.75rem',
                  borderRadius: '8px',
                  border: issueFilter === f ? '1px solid #0284c7' : '1px solid #cbd5e1',
                  backgroundColor: issueFilter === f ? '#0284c7' : '#ffffff',
                  color: issueFilter === f ? '#ffffff' : '#475569',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {f === 'all' ? 'Todos' : f === 'error' ? 'Erros' : 'Avisos'}
              </button>
            ))}
          </div>
        </div>

        {filteredIssues.length === 0 ? (
          <div style={{ padding: '1.5rem', textAlign: 'center', color: '#16a34a', fontWeight: 600, fontSize: '0.9rem' }}>
            Nenhum problema encontrado nesta auditoria!
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {filteredIssues.map((issue, idx) => {
              const isVideoIssue = Boolean(issue.video_id) || issue.category === 'Vídeos & Mídias'
              const displayVideoName = issue.video_title || issue.section
              return (
                <div
                  key={`${issue.category}-${issue.video_id || idx}-${idx}`}
                  style={{
                    padding: '0.85rem 1rem',
                    borderRadius: '10px',
                    border: issue.severity === 'error' ? '1px solid #fecaca' : '1px solid #fde68a',
                    backgroundColor: issue.severity === 'error' ? '#fef2f2' : '#fffbeb',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '1rem',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ flex: 1, minWidth: '240px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: issue.severity === 'error' ? '#dc2626' : '#b45309', textTransform: 'uppercase' }}>
                        {issue.severity === 'error' ? 'Erro' : 'Aviso'}
                      </span>
                      <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                        {issue.category} · <strong style={{ color: '#0f172a' }}>{displayVideoName}</strong>
                        {issue.video_id ? ` (ID: ${issue.video_id.slice(0, 8)})` : ''}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.86rem', fontWeight: 600, color: '#0f172a' }}>{issue.message}</div>
                    <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '0.25rem' }}>
                      <strong>Como resolver:</strong> {issue.recommendation}
                    </div>
                  </div>

                  {isVideoIssue && onOpenVideo && (
                    <button
                      type="button"
                      data-testid={`btn-open-issue-video-${idx}`}
                      data-audit-ignore="true"
                      onClick={() => onOpenVideo(issue.video_id, displayVideoName)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.45rem 0.85rem',
                        borderRadius: '8px',
                        border: '1px solid #bae6fd',
                        backgroundColor: '#ffffff',
                        color: '#0284c7',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      <span>Abrir Vídeo</span>
                      <ExternalLink size={13} />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
