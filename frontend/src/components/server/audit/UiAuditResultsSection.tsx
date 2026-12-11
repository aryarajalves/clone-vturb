import React, { useState } from 'react'
import { LayoutGrid, Copy, Check, CheckCircle2, XCircle } from 'lucide-react'
import type { UiAuditReport } from '../../../types/audit'

interface UiAuditResultsSectionProps {
  uiAudit: UiAuditReport
  showToast: (msg: string) => void
}

export function buildCopyableUiAuditReport(uiAudit: UiAuditReport): string {
  const lines: string[] = []
  const errorSections = uiAudit.sections.filter((s) => s.status !== 'ok' || s.errors.length > 0)
  const durationSec = (uiAudit.duration_ms / 1000).toFixed(1)

  lines.push('=== RELATÓRIO DE AUDITORIA DE TELAS & BOTÕES (SmartVSL) ===')
  lines.push(
    `Resumo: ${uiAudit.ok_sections}/${uiAudit.total_sections} telas OK · ${uiAudit.total_buttons_tested} botões testados · ${durationSec}s`
  )
  lines.push('')

  if (errorSections.length > 0) {
    lines.push('--- ERROS ENCONTRADOS ---')
    for (const sec of errorSections) {
      lines.push(`[ERRO] ${sec.label} (${sec.duration_ms} ms):`)
      for (const err of sec.errors) {
        lines.push(`  - ${err}`)
      }
    }
    lines.push('')
  } else {
    lines.push('Erros Encontrados: Nenhum erro encontrado nas telas auditadas!')
    lines.push('')
  }

  lines.push('--- DETALHAMENTO POR SEÇÃO ---')
  for (const sec of uiAudit.sections) {
    lines.push(
      `• ${sec.label} | Botões testados: ${sec.buttons_tested} | Tempo: ${sec.duration_ms} ms | Status: ${sec.status === 'ok' ? 'OK' : 'ERRO'}`
    )
  }
  return lines.join('\n')
}

export const UiAuditResultsSection: React.FC<UiAuditResultsSectionProps> = ({
  uiAudit,
  showToast,
}) => {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    const text = buildCopyableUiAuditReport(uiAudit)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      showToast('Relatório de telas e botões copiado para a área de transferência!')
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      showToast('Não foi possível copiar o relatório.')
    }
  }

  return (
    <div
      data-testid="ui-audit-results-section"
      style={{
        backgroundColor: '#ffffff',
        borderRadius: '16px',
        border: '1px solid #e2e8f0',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
        overflow: 'hidden',
      }}
    >
      {/* Cabeçalho */}
      <div
        style={{
          padding: '1.1rem 1.4rem',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
          <LayoutGrid size={18} color="#16a34a" />
          <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: '#0f172a' }}>
            Auditoria de Telas & Botões da Barra Lateral
          </h4>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
            {uiAudit.ok_sections}/{uiAudit.total_sections} telas OK · {uiAudit.total_buttons_tested} botões testados ·{' '}
            {(uiAudit.duration_ms / 1000).toFixed(1)}s
          </span>

          <button
            type="button"
            data-testid="btn-copy-ui-audit-report"
            data-audit-ignore="true"
            onClick={handleCopy}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.45rem 0.9rem',
              borderRadius: '8px',
              border: copied ? '1px solid #86efac' : '1px solid #bae6fd',
              backgroundColor: copied ? '#dcfce7' : '#f0f9ff',
              color: copied ? '#15803d' : '#0284c7',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? 'Copiado!' : 'Copiar Relatório'}</span>
          </button>
        </div>
      </div>

      {/* Tabela */}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
              <th style={{ padding: '0.8rem 1.4rem', fontSize: '0.78rem', fontWeight: 600, color: '#64748b' }}>Seção (Barra Lateral)</th>
              <th style={{ padding: '0.8rem 1.4rem', fontSize: '0.78rem', fontWeight: 600, color: '#64748b' }}>Botões Testados</th>
              <th style={{ padding: '0.8rem 1.4rem', fontSize: '0.78rem', fontWeight: 600, color: '#64748b' }}>Tempo</th>
              <th style={{ padding: '0.8rem 1.4rem', fontSize: '0.78rem', fontWeight: 600, color: '#64748b', textAlign: 'right' }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {uiAudit.sections.map((sec) => (
              <tr key={sec.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '0.85rem 1.4rem' }}>
                  <div style={{ fontWeight: 600, fontSize: '0.88rem', color: '#0f172a' }}>{sec.label}</div>
                  {sec.errors.length > 0 && (
                    <div style={{ marginTop: '0.35rem', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                      {sec.errors.map((err, idx) => (
                        <span key={idx} style={{ fontSize: '0.78rem', color: '#dc2626' }}>
                          • {err}
                        </span>
                      ))}
                    </div>
                  )}
                </td>
                <td style={{ padding: '0.85rem 1.4rem', fontSize: '0.86rem', color: '#475569' }}>
                  {sec.buttons_tested}
                </td>
                <td style={{ padding: '0.85rem 1.4rem', fontSize: '0.86rem', fontWeight: 600, color: '#0f172a' }}>
                  {sec.duration_ms} ms
                </td>
                <td style={{ padding: '0.85rem 1.4rem', textAlign: 'right' }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      padding: '0.2rem 0.65rem',
                      borderRadius: '999px',
                      backgroundColor: sec.status === 'ok' ? '#dcfce7' : '#fee2e2',
                      color: sec.status === 'ok' ? '#15803d' : '#dc2626',
                    }}
                  >
                    {sec.status === 'ok' ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                    <span>{sec.status === 'ok' ? 'OK' : 'Erro'}</span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
