import React, { useCallback, useEffect, useState } from 'react'
import { Plus, Settings } from 'lucide-react'
import type { McpConnectionInfo, McpToken } from '../../types/mcp'
import { fetchMcpInfo, fetchMcpTokens, revokeMcpToken } from '../../services/mcpApi'
import { McpConnectionCard } from './McpConnectionCard'
import { McpTokensTable } from './McpTokensTable'
import { CreateMcpTokenModal } from './CreateMcpTokenModal'
import { RevokeMcpTokenModal } from './RevokeMcpTokenModal'
import { cardStyle, primaryButtonStyle } from './settingsStyles'

interface SettingsViewProps {
  showToast: (msg: string) => void
}

export const SettingsView: React.FC<SettingsViewProps> = ({ showToast }) => {
  const [info, setInfo] = useState<McpConnectionInfo | null>(null)
  const [tokens, setTokens] = useState<McpToken[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [tokenToRevoke, setTokenToRevoke] = useState<McpToken | null>(null)
  const [revoking, setRevoking] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [infoData, tokenData] = await Promise.all([fetchMcpInfo(), fetchMcpTokens()])
      setInfo(infoData)
      setTokens(tokenData)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao carregar as configurações do MCP.')
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const handleConfirmRevoke = async () => {
    if (!tokenToRevoke) return
    setRevoking(true)
    try {
      const updated = await revokeMcpToken(tokenToRevoke.id)
      setTokens((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
      showToast(`Token "${updated.name}" revogado.`)
      setTokenToRevoke(null)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao revogar o token.')
    } finally {
      setRevoking(false)
    }
  }

  return (
    <main
      data-testid="settings-view"
      style={{ flex: 1, padding: '2rem 3rem', width: '100%', minWidth: 0, boxSizing: 'border-box', height: '100%', overflowY: 'auto' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.35rem' }}>
        <Settings size={24} color="#0284c7" />
        <h2 data-testid="page-title" style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, color: '#1e293b' }}>
          Configuração
        </h2>
      </div>
      <p style={{ margin: '0 0 1.75rem', color: '#64748b', fontSize: '0.9rem' }}>
        Conecte o Smart VSL a assistentes de IA via MCP (Model Context Protocol) e gerencie os tokens de acesso.
      </p>

      <div style={{ display: 'grid', gap: '1.5rem', maxWidth: '1100px' }}>
        <McpConnectionCard publicAppUrlConfigured={info?.public_app_url_configured ?? true} showToast={showToast} />

        <section style={{ ...cardStyle, padding: 0 }} data-testid="mcp-tokens-section">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1rem',
              padding: '1.25rem 1.5rem',
              borderBottom: '1px solid #f1f5f9',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#1e293b' }}>Tokens de acesso</h3>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.825rem', color: '#64748b' }}>
                Cada token tem seus próprios escopos e pode ter validade. O valor completo só aparece uma vez, na criação.
              </p>
            </div>
            <button
              type="button"
              data-testid="mcp-open-create"
              onClick={() => setShowCreate(true)}
              disabled={!info}
              style={{ ...primaryButtonStyle, opacity: info ? 1 : 0.6 }}
            >
              <Plus size={16} />
              Gerar token
            </button>
          </div>
          <McpTokensTable tokens={tokens} scopes={info?.scopes ?? []} loading={loading} onRevoke={setTokenToRevoke} />
        </section>
      </div>

      {showCreate && info && (
        <CreateMcpTokenModal
          scopes={info.scopes}
          onClose={() => setShowCreate(false)}
          onCreated={(created) => {
            const { token: _raw, ...publicData } = created
            void _raw
            setTokens((prev) => [publicData, ...prev])
            showToast(`Token "${created.name}" gerado com sucesso.`)
          }}
        />
      )}

      {tokenToRevoke && (
        <RevokeMcpTokenModal
          token={tokenToRevoke}
          revoking={revoking}
          onCancel={() => setTokenToRevoke(null)}
          onConfirm={handleConfirmRevoke}
        />
      )}
    </main>
  )
}
