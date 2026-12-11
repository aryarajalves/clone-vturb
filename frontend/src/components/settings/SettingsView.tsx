import React, { useCallback, useEffect, useState } from 'react'
import { Palette, Plug, Plus, Settings } from 'lucide-react'
import type { User } from '../../types/auth'
import type { McpConnectionInfo, McpToken } from '../../types/mcp'
import { fetchMcpInfo, fetchMcpTokens, revokeMcpToken } from '../../services/mcpApi'
import { McpConnectionCard } from './McpConnectionCard'
import { McpTokensTable } from './McpTokensTable'
import { CreateMcpTokenModal } from './CreateMcpTokenModal'
import { RevokeMcpTokenModal } from './RevokeMcpTokenModal'
import { WhiteLabelTab } from './WhiteLabelTab'
import { cardStyle, primaryButtonStyle } from './settingsStyles'

type SettingsTabId = 'mcp' | 'whitelabel'

interface SettingsViewProps {
  showToast: (msg: string) => void
  user?: User | null
}

export const SettingsView: React.FC<SettingsViewProps> = ({ showToast, user }) => {
  const canSeeMcp = user ? Boolean(user.is_super_admin || user.role === 'super_admin') : true
  const [activeTab, setActiveTab] = useState<SettingsTabId>(canSeeMcp ? 'mcp' : 'whitelabel')

  const [info, setInfo] = useState<McpConnectionInfo | null>(null)
  const [tokens, setTokens] = useState<McpToken[]>([])
  const [loading, setLoading] = useState(canSeeMcp)
  const [showCreate, setShowCreate] = useState(false)
  const [tokenToRevoke, setTokenToRevoke] = useState<McpToken | null>(null)
  const [revoking, setRevoking] = useState(false)

  useEffect(() => {
    if (!canSeeMcp && activeTab === 'mcp') {
      setActiveTab('whitelabel')
    }
  }, [canSeeMcp, activeTab])

  const loadData = useCallback(async () => {
    if (!canSeeMcp) return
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
  }, [canSeeMcp, showToast])

  useEffect(() => {
    if (canSeeMcp) {
      void loadData()
    }
  }, [canSeeMcp, loadData])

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
      <p style={{ margin: '0 0 1.25rem', color: '#64748b', fontSize: '0.9rem' }}>
        {activeTab === 'mcp'
          ? 'Conecte a plataforma a assistentes de IA via MCP (Model Context Protocol) e gerencie os tokens de acesso.'
          : 'Personalize o nome, o ícone e a imagem da tela de login da sua plataforma (White Label).'}
      </p>

      {/* Barra de Abas (MCP & Tokens + White Label) */}
      <div
        role="tablist"
        style={{
          display: 'flex',
          gap: '0.25rem',
          borderBottom: '1px solid #e2e8f0',
          marginBottom: '1.75rem',
          maxWidth: '1100px',
        }}
      >
        {canSeeMcp && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'mcp'}
            data-testid="settings-tab-mcp"
            onClick={() => setActiveTab('mcp')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.75rem 1.25rem',
              background: 'transparent',
              border: 'none',
              borderBottom: activeTab === 'mcp' ? '2px solid #0284c7' : '2px solid transparent',
              color: activeTab === 'mcp' ? '#0284c7' : '#64748b',
              fontWeight: activeTab === 'mcp' ? 700 : 500,
              fontSize: '0.9rem',
              cursor: 'pointer',
              marginBottom: '-1px',
            }}
          >
            <Plug size={16} />
            MCP & Tokens
          </button>
        )}

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'whitelabel'}
          data-testid="settings-tab-whitelabel"
          onClick={() => setActiveTab('whitelabel')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.75rem 1.25rem',
            background: 'transparent',
            border: 'none',
            borderBottom: activeTab === 'whitelabel' ? '2px solid #0284c7' : '2px solid transparent',
            color: activeTab === 'whitelabel' ? '#0284c7' : '#64748b',
            fontWeight: activeTab === 'whitelabel' ? 700 : 500,
            fontSize: '0.9rem',
            cursor: 'pointer',
            marginBottom: '-1px',
          }}
        >
          <Palette size={16} />
          White Label
        </button>
      </div>

      {activeTab === 'mcp' && canSeeMcp ? (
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
      ) : (
        <WhiteLabelTab showToast={showToast} />
      )}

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
