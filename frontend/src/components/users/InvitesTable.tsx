import React, { useState, useEffect } from 'react'
import type { BulkSelectionPayload, UserInvite } from '../../types/auth'
import { InviteTableRow } from './InviteTableRow'
import { InvitesBulkActionsBar } from './InvitesBulkActionsBar'
import { TablePagination } from './TablePagination'

interface InvitesTableProps {
  invites: UserInvite[]
  total: number
  selectionResetKey?: number
  page: number
  limit: number
  totalPages: number
  onPageChange: (page: number) => void
  onLimitChange: (limit: number) => void
  onDeleteInvite: (invite: UserInvite) => void
  onBulkDeleteInvites: (selection: BulkSelectionPayload) => void
  showToast: (msg: string) => void
}

export const InvitesTable: React.FC<InvitesTableProps> = ({
  invites,
  total,
  selectionResetKey = 0,
  page,
  limit,
  totalPages,
  onPageChange,
  onLimitChange,
  onDeleteInvite,
  onBulkDeleteInvites,
  showToast,
}) => {
  const [selectAllAcrossPages, setSelectAllAcrossPages] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [excludedIds, setExcludedIds] = useState<string[]>([])
  const [copiedToken, setCopiedToken] = useState<string | null>(null)

  const effectiveTotal = Math.max(total, invites.length)
  const selectedCount = selectAllAcrossPages
    ? Math.max(0, effectiveTotal - excludedIds.length)
    : selectedIds.length

  const allSelected =
    effectiveTotal > 0 &&
    ((selectAllAcrossPages && excludedIds.length === 0) ||
      (!selectAllAcrossPages && selectedIds.length >= effectiveTotal))

  const isInviteSelected = (inviteId: string) =>
    selectAllAcrossPages ? !excludedIds.includes(inviteId) : selectedIds.includes(inviteId)

  const handleToggleSelectAll = () => {
    if (allSelected) {
      setSelectAllAcrossPages(false)
      setSelectedIds([])
      setExcludedIds([])
    } else if (effectiveTotal > 0) {
      setSelectAllAcrossPages(true)
      setSelectedIds([])
      setExcludedIds([])
    }
  }

  useEffect(() => {
    setSelectAllAcrossPages(false)
    setSelectedIds([])
    setExcludedIds([])
  }, [selectionResetKey])

  useEffect(() => {
    if (total === 0) {
      setSelectAllAcrossPages(false)
      setSelectedIds([])
      setExcludedIds([])
    }
  }, [total])

  const handleToggleSelectInvite = (inviteId: string) => {
    if (selectAllAcrossPages) {
      setExcludedIds((prev) =>
        prev.includes(inviteId) ? prev.filter((id) => id !== inviteId) : [...prev, inviteId]
      )
    } else {
      setSelectedIds((prev) =>
        prev.includes(inviteId) ? prev.filter((id) => id !== inviteId) : [...prev, inviteId]
      )
    }
  }

  const handleCopyInviteUrl = async (e: React.MouseEvent, token: string) => {
    e.preventDefault()
    e.stopPropagation()
    const origin = typeof window !== 'undefined' ? window.location.origin : ''
    const url = `${origin}/invite/${token}`

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(url)
      } else {
        const textArea = document.createElement('textarea')
        textArea.value = url
        textArea.style.position = 'fixed'
        textArea.style.left = '-999999px'
        textArea.style.top = '-999999px'
        document.body.appendChild(textArea)
        textArea.focus()
        textArea.select()
        document.execCommand('copy')
        textArea.remove()
      }
      setCopiedToken(token)
      showToast('Link do convite copiado para a área de transferência!')
      setTimeout(() => setCopiedToken(null), 3000)
    } catch {
      showToast('Erro ao copiar link do convite.')
    }
  }

  return (
    <div data-testid="invites-section">
      {/* Barra de Ações em Lote e Contagem */}
      <InvitesBulkActionsBar
        allSelected={allSelected}
        onToggleSelectAll={handleToggleSelectAll}
        selectedCount={selectedCount}
        onBulkDelete={() =>
          onBulkDeleteInvites({
            ids: selectAllAcrossPages ? [] : selectedIds,
            selectAll: selectAllAcrossPages,
            excludedIds: selectAllAcrossPages ? excludedIds : [],
            count: selectedCount,
          })
        }
        totalCount={total}
      />

      {/* Card da Tabela */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          overflow: 'hidden',
        }}
      >
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                <th style={{ padding: '0.9rem 1.25rem', width: '40px' }}></th>
                <th style={{ padding: '0.9rem 1.25rem', fontSize: '0.8rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                  Link do Convite
                </th>
                <th style={{ padding: '0.9rem 1.25rem', fontSize: '0.8rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                  Função
                </th>
                <th style={{ padding: '0.9rem 1.25rem', fontSize: '0.8rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                  Expiração
                </th>
                <th style={{ padding: '0.9rem 1.25rem', fontSize: '0.8rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                  Status
                </th>
                <th style={{ padding: '0.9rem 1.25rem', fontSize: '0.8rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', textAlign: 'right' }}>
                  Ações
                </th>
              </tr>
            </thead>
            <tbody>
              {invites.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
                    Nenhum convite gerado. Clique em "Criar Convite" para gerar o primeiro.
                  </td>
                </tr>
              ) : (
                invites.map((invite) => (
                  <InviteTableRow
                    key={invite.id}
                    invite={invite}
                    isChecked={isInviteSelected(invite.id)}
                    isCopied={copiedToken === invite.token}
                    onToggleSelect={handleToggleSelectInvite}
                    onCopyUrl={handleCopyInviteUrl}
                    onDelete={onDeleteInvite}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Paginação real sempre visível */}
        <TablePagination
          prefix="invites"
          page={page}
          limit={limit}
          total={total}
          totalPages={totalPages}
          onPageChange={onPageChange}
          onLimitChange={onLimitChange}
        />
      </div>
    </div>
  )
}
