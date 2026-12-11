import React from 'react'
import { AlertTriangle } from 'lucide-react'
import type { McpToken } from '../../types/mcp'
import { ghostButtonStyle, modalBackdropStyle, modalPanelStyle, primaryButtonStyle } from './settingsStyles'

interface RevokeMcpTokenModalProps {
  token: McpToken
  revoking: boolean
  onCancel: () => void
  onConfirm: () => void
}

export const RevokeMcpTokenModal: React.FC<RevokeMcpTokenModalProps> = ({ token, revoking, onCancel, onConfirm }) => (
  <div style={modalBackdropStyle} data-testid="mcp-revoke-modal">
    <div style={{ ...modalPanelStyle, maxWidth: '440px' }} role="dialog" aria-modal="true" aria-labelledby="mcp-revoke-title">
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.75rem' }}>
        <AlertTriangle size={22} color="#dc2626" />
        <h3 id="mcp-revoke-title" style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>
          Revogar token
        </h3>
      </div>
      <p style={{ margin: '0 0 1.5rem', fontSize: '0.9rem', color: '#475569', lineHeight: 1.55 }}>
        O token <strong>{token.name}</strong> ({token.token_prefix}…) deixará de funcionar imediatamente. Qualquer
        cliente MCP que esteja usando esse token perderá o acesso. Essa ação não pode ser desfeita.
      </p>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
        <button type="button" onClick={onCancel} disabled={revoking} style={{ ...ghostButtonStyle, padding: '0.7rem 1.1rem', fontSize: '0.9rem' }}>
          Cancelar
        </button>
        <button
          type="button"
          data-testid="mcp-revoke-confirm"
          onClick={onConfirm}
          disabled={revoking}
          style={{ ...primaryButtonStyle, backgroundColor: '#dc2626', boxShadow: 'none', opacity: revoking ? 0.7 : 1 }}
        >
          {revoking ? 'Revogando...' : 'Revogar token'}
        </button>
      </div>
    </div>
  </div>
)
