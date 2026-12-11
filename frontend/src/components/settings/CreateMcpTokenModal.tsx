import React, { useState } from 'react'
import { AlertTriangle, Check, Copy, KeyRound, X } from 'lucide-react'
import type { McpScopeItem, McpScopeKey, McpTokenCreated } from '../../types/mcp'
import { createMcpToken } from '../../services/mcpApi'
import { EXPIRATION_OPTIONS, copyToClipboard } from './mcpFormatters'
import {
  codeBoxStyle,
  ghostButtonStyle,
  inputStyle,
  labelStyle,
  modalBackdropStyle,
  modalPanelStyle,
  primaryButtonStyle,
} from './settingsStyles'

interface CreateMcpTokenModalProps {
  scopes: McpScopeItem[]
  onClose: () => void
  onCreated: (token: McpTokenCreated) => void
}

export const CreateMcpTokenModal: React.FC<CreateMcpTokenModalProps> = ({ scopes, onClose, onCreated }) => {
  const [name, setName] = useState('OpenBot')
  const [expiration, setExpiration] = useState('90')
  const [selected, setSelected] = useState<McpScopeKey[]>(['videos:read', 'metrics:read'])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<McpTokenCreated | null>(null)
  const [copied, setCopied] = useState(false)

  const toggleScope = (key: McpScopeKey) => {
    setSelected((prev) => (prev.includes(key) ? prev.filter((s) => s !== key) : [...prev, key]))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!name.trim()) {
      setError('Informe um nome para identificar o token.')
      return
    }
    if (selected.length === 0) {
      setError('Selecione pelo menos um escopo.')
      return
    }
    const option = EXPIRATION_OPTIONS.find((o) => o.value === expiration)
    setSubmitting(true)
    try {
      const result = await createMcpToken({ name: name.trim(), scopes: selected, expires_in_days: option ? option.days : null })
      setCreated(result)
      onCreated(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar o token de acesso.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleCopy = async () => {
    if (!created) return
    const ok = await copyToClipboard(`Bearer ${created.token}`)
    setCopied(ok)
    if (!ok) setError('Não foi possível copiar. Selecione o token e copie manualmente.')
  }

  return (
    <div style={modalBackdropStyle} data-testid="mcp-create-modal">
      <div style={modalPanelStyle} role="dialog" aria-modal="true" aria-labelledby="mcp-create-title">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <KeyRound size={22} color="#0284c7" />
            <h3 id="mcp-create-title" style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>
              {created ? 'Token gerado' : 'Gerar token de acesso'}
            </h3>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
            <X size={20} />
          </button>
        </div>

        {created ? (
          <div data-testid="mcp-created-token">
            <div
              style={{
                display: 'flex',
                gap: '0.6rem',
                padding: '0.85rem 1rem',
                borderRadius: '10px',
                backgroundColor: '#fffbeb',
                border: '1px solid #fde68a',
                color: '#92400e',
                fontSize: '0.85rem',
                lineHeight: 1.5,
                marginBottom: '1rem',
              }}
            >
              <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>
                Copie este token agora. Por segurança ele <strong>não será exibido novamente</strong>. Se perder, revogue e
                gere outro.
              </span>
            </div>
            <span style={labelStyle}>Valor do cabeçalho Authorization</span>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '1.5rem' }}>
              <div data-testid="mcp-created-token-value" style={{ ...codeBoxStyle, whiteSpace: 'normal', wordBreak: 'break-all' }}>
                Bearer {created.token}
              </div>
              <button type="button" data-testid="mcp-created-token-copy" onClick={handleCopy} style={ghostButtonStyle}>
                {copied ? <Check size={14} color="#047857" /> : <Copy size={14} />}
                {copied ? 'Copiado' : 'Copiar'}
              </button>
            </div>
            <p style={{ margin: '0 0 1.25rem', fontSize: '0.8rem', color: '#64748b' }}>
              O botão copia o valor completo (já com “Bearer ”). No OpenBot, cole no valor do cabeçalho{' '}
              <code>Authorization</code>.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" data-testid="mcp-created-done" onClick={onClose} style={primaryButtonStyle}>
                Concluir
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} data-testid="mcp-create-form">
            <div style={{ marginBottom: '1rem' }}>
              <label htmlFor="mcp-token-name" style={labelStyle}>
                Nome do token
              </label>
              <input
                id="mcp-token-name"
                data-testid="mcp-token-name"
                value={name}
                maxLength={120}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: OpenBot - produção"
                style={inputStyle}
              />
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label htmlFor="mcp-token-expiration" style={labelStyle}>
                Validade
              </label>
              <select
                id="mcp-token-expiration"
                data-testid="mcp-token-expiration"
                value={expiration}
                onChange={(e) => setExpiration(e.target.value)}
                style={inputStyle}
              >
                {EXPIRATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <fieldset style={{ border: 'none', padding: 0, margin: '0 0 1rem' }}>
              <legend style={labelStyle}>Escopos (o que o token pode fazer)</legend>
              <div style={{ display: 'grid', gap: '0.5rem' }}>
                {scopes.map((scope) => {
                  const checked = selected.includes(scope.key)
                  return (
                    <label
                      key={scope.key}
                      data-testid={`mcp-scope-${scope.key}`}
                      style={{
                        display: 'flex',
                        gap: '0.65rem',
                        alignItems: 'flex-start',
                        padding: '0.65rem 0.8rem',
                        borderRadius: '10px',
                        border: `1px solid ${checked ? '#7dd3fc' : '#e2e8f0'}`,
                        backgroundColor: checked ? '#f0f9ff' : '#ffffff',
                        cursor: 'pointer',
                      }}
                    >
                      <input type="checkbox" checked={checked} onChange={() => toggleScope(scope.key)} style={{ marginTop: '3px' }} />
                      <span>
                        <span style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: '#1e293b' }}>
                          {scope.label} <code style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 400 }}>{scope.key}</code>
                        </span>
                        <span style={{ display: 'block', fontSize: '0.78rem', color: '#64748b', marginTop: '0.15rem' }}>{scope.description}</span>
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>

            {error && (
              <div data-testid="mcp-create-error" style={{ color: '#b91c1c', fontSize: '0.85rem', marginBottom: '1rem' }}>
                {error}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button type="button" onClick={onClose} style={{ ...ghostButtonStyle, padding: '0.7rem 1.1rem', fontSize: '0.9rem' }}>
                Cancelar
              </button>
              <button type="submit" data-testid="mcp-create-submit" disabled={submitting} style={{ ...primaryButtonStyle, opacity: submitting ? 0.7 : 1 }}>
                {submitting ? 'Gerando...' : 'Gerar token'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
