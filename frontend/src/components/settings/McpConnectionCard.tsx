import React, { useState } from 'react'
import { Check, Copy, Plug } from 'lucide-react'
import { getMcpServerUrl } from '../../services/mcpApi'
import { copyToClipboard } from './mcpFormatters'
import { cardStyle, codeBoxStyle, ghostButtonStyle, labelStyle } from './settingsStyles'

interface McpConnectionCardProps {
  publicAppUrlConfigured: boolean
  showToast: (msg: string) => void
}

interface FieldRowProps {
  label: string
  value: string
  testId: string
  onCopy: (value: string, key: string) => void
  copied: boolean
}

const FieldRow: React.FC<FieldRowProps> = ({ label, value, testId, onCopy, copied }) => (
  <div>
    <span style={labelStyle}>{label}</span>
    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
      <div data-testid={testId} style={codeBoxStyle} title={value}>
        {value}
      </div>
      <button
        type="button"
        data-testid={`${testId}-copy`}
        onClick={() => onCopy(value, testId)}
        style={ghostButtonStyle}
        aria-label={`Copiar ${label}`}
      >
        {copied ? <Check size={14} color="#047857" /> : <Copy size={14} />}
        {copied ? 'Copiado' : 'Copiar'}
      </button>
    </div>
  </div>
)

export const McpConnectionCard: React.FC<McpConnectionCardProps> = ({ publicAppUrlConfigured, showToast }) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const serverUrl = getMcpServerUrl()

  const handleCopy = async (value: string, key: string) => {
    const ok = await copyToClipboard(value)
    if (ok) {
      setCopiedKey(key)
      window.setTimeout(() => setCopiedKey((current) => (current === key ? null : current)), 2000)
    } else {
      showToast('Não foi possível copiar. Selecione o texto e copie manualmente.')
    }
  }

  return (
    <section data-testid="mcp-connection-card" style={cardStyle}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.35rem' }}>
        <Plug size={20} color="#0284c7" />
        <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#1e293b' }}>Conexão MCP</h3>
      </div>
      <p style={{ margin: '0 0 1.25rem', fontSize: '0.875rem', color: '#64748b', lineHeight: 1.5 }}>
        Use estes dados para conectar o Smart VSL a um cliente MCP (ex.: OpenBot). Transporte:{' '}
        <strong>Streamable HTTP</strong>. O login via app (OAuth) não é necessário e pode ficar em branco.
      </p>

      <div style={{ display: 'grid', gap: '1rem' }}>
        <FieldRow label="URL do servidor MCP" value={serverUrl} testId="mcp-field-url" onCopy={handleCopy} copied={copiedKey === 'mcp-field-url'} />
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 2fr)', gap: '0.75rem' }}>
          <FieldRow label="Cabeçalho (chave)" value="Authorization" testId="mcp-field-header-key" onCopy={handleCopy} copied={copiedKey === 'mcp-field-header-key'} />
          <div>
            <span style={labelStyle}>Cabeçalho (valor)</span>
            <div data-testid="mcp-field-header-value" style={{ ...codeBoxStyle, color: '#64748b' }}>
              Bearer &lt;seu token svsl_...&gt;
            </div>
          </div>
        </div>
      </div>

      {!publicAppUrlConfigured && (
        <div
          data-testid="mcp-public-url-warning"
          style={{
            marginTop: '1.25rem',
            padding: '0.75rem 1rem',
            borderRadius: '10px',
            backgroundColor: '#fffbeb',
            border: '1px solid #fde68a',
            color: '#92400e',
            fontSize: '0.825rem',
            lineHeight: 1.5,
          }}
        >
          A variável <code>PUBLIC_APP_URL</code> não está configurada no servidor. O MCP funciona normalmente, mas as
          ferramentas de código de embed e de link de convite não conseguem montar links completos.
        </div>
      )}
    </section>
  )
}
