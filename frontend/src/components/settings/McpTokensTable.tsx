import React from 'react'
import { Ban, KeyRound } from 'lucide-react'
import type { McpScopeItem, McpToken } from '../../types/mcp'
import { STATUS_META, formatDateTimeBR } from './mcpFormatters'
import { ghostButtonStyle } from './settingsStyles'

interface McpTokensTableProps {
  tokens: McpToken[]
  scopes: McpScopeItem[]
  loading: boolean
  onRevoke: (token: McpToken) => void
}

const thStyle: React.CSSProperties = {
  textAlign: 'left',
  padding: '0.75rem 1rem',
  fontSize: '0.72rem',
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.05em',
  color: '#64748b',
  borderBottom: '1px solid #e2e8f0',
  whiteSpace: 'nowrap',
}

const tdStyle: React.CSSProperties = {
  padding: '0.85rem 1rem',
  fontSize: '0.85rem',
  color: '#334155',
  borderBottom: '1px solid #f1f5f9',
  verticalAlign: 'top',
}

export const McpTokensTable: React.FC<McpTokensTableProps> = ({ tokens, scopes, loading, onRevoke }) => {
  const scopeLabel = (key: string) => scopes.find((s) => s.key === key)?.label || key

  if (loading) {
    return (
      <div data-testid="mcp-tokens-loading" style={{ padding: '2rem', textAlign: 'center', color: '#64748b', fontSize: '0.9rem' }}>
        Carregando tokens...
      </div>
    )
  }

  if (tokens.length === 0) {
    return (
      <div data-testid="mcp-tokens-empty" style={{ padding: '2.5rem 1rem', textAlign: 'center', color: '#64748b' }}>
        <KeyRound size={28} color="#94a3b8" style={{ marginBottom: '0.5rem' }} />
        <p style={{ margin: 0, fontSize: '0.9rem' }}>Nenhum token de acesso gerado ainda.</p>
      </div>
    )
  }

  return (
    <div style={{ overflowX: 'auto' }}>
      <table data-testid="mcp-tokens-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={thStyle}>Nome</th>
            <th style={thStyle}>Token</th>
            <th style={thStyle}>Escopos</th>
            <th style={thStyle}>Expira em</th>
            <th style={thStyle}>Último uso</th>
            <th style={thStyle}>Status</th>
            <th style={thStyle} aria-label="Ações" />
          </tr>
        </thead>
        <tbody>
          {tokens.map((token) => {
            const status = STATUS_META[token.status] || STATUS_META.active
            return (
              <tr key={token.id} data-testid={`mcp-token-row-${token.id}`}>
                <td style={{ ...tdStyle, fontWeight: 600, color: '#1e293b' }}>{token.name}</td>
                <td style={{ ...tdStyle, fontFamily: 'ui-monospace, Menlo, Consolas, monospace', whiteSpace: 'nowrap' }}>
                  {token.token_prefix}…
                </td>
                <td style={tdStyle}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', maxWidth: '320px' }}>
                    {token.scopes.map((scope) => (
                      <span
                        key={scope}
                        title={scope}
                        style={{
                          fontSize: '0.72rem',
                          padding: '0.2rem 0.5rem',
                          borderRadius: '999px',
                          backgroundColor: '#e0f2fe',
                          color: '#0369a1',
                          fontWeight: 500,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {scopeLabel(scope)}
                      </span>
                    ))}
                  </div>
                </td>
                <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>{token.expires_at ? formatDateTimeBR(token.expires_at) : 'Sem expiração'}</td>
                <td style={{ ...tdStyle, whiteSpace: 'nowrap' }}>{token.last_used_at ? formatDateTimeBR(token.last_used_at) : 'Nunca'}</td>
                <td style={tdStyle}>
                  <span
                    data-testid={`mcp-token-status-${token.id}`}
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      padding: '0.25rem 0.6rem',
                      borderRadius: '999px',
                      color: status.color,
                      backgroundColor: status.background,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {status.label}
                  </span>
                </td>
                <td style={{ ...tdStyle, textAlign: 'right' }}>
                  {token.status === 'active' && (
                    <button
                      type="button"
                      data-testid={`mcp-token-revoke-${token.id}`}
                      onClick={() => onRevoke(token)}
                      style={{ ...ghostButtonStyle, color: '#b91c1c', borderColor: '#fecaca', backgroundColor: '#fef2f2' }}
                    >
                      <Ban size={14} />
                      Revogar
                    </button>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
