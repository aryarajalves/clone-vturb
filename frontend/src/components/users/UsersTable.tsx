import React, { useState, useMemo, useEffect } from 'react'
import {
  Trash2,
  CheckSquare,
  Square,
  Filter,
} from 'lucide-react'
import type { BulkSelectionPayload, User } from '../../types/auth'
import { UserTableRow } from './UserTableRow'
import { EditUserModal } from './EditUserModal'
import { TablePagination } from './TablePagination'

export type UserRoleFilter = 'all' | 'super_admin' | 'admin' | 'user'

interface UsersTableProps {
  users: User[]
  total: number
  selectableTotal: number
  selectionResetKey?: number
  page: number
  limit: number
  totalPages: number
  roleFilter: UserRoleFilter
  onPageChange: (page: number) => void
  onLimitChange: (limit: number) => void
  onRoleFilterChange: (role: UserRoleFilter) => void
  currentUser: User | null
  onDeleteUser: (user: User) => void
  onBulkDeleteUsers: (selection: BulkSelectionPayload) => void
  onUserUpdated?: (user: User) => void
  onResetPasswordUser?: (user: User) => void
  showToast?: (msg: string) => void
}

export const UsersTable: React.FC<UsersTableProps> = ({
  users,
  total,
  selectableTotal,
  selectionResetKey = 0,
  page,
  limit,
  totalPages,
  roleFilter,
  onPageChange,
  onLimitChange,
  onRoleFilterChange,
  currentUser,
  onDeleteUser,
  onBulkDeleteUsers,
  onUserUpdated,
  onResetPasswordUser,
  showToast,
}) => {
  const [selectAllAcrossPages, setSelectAllAcrossPages] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [excludedIds, setExcludedIds] = useState<string[]>([])
  const [userToEdit, setUserToEdit] = useState<User | null>(null)

  const isSelectable = (user: User) => {
    if (user.is_super_admin || user.role === 'super_admin') return false
    if (currentUser && user.id === currentUser.id) return false
    return true
  }

  const isSuper = Boolean(currentUser?.is_super_admin || currentUser?.role === 'super_admin')

  // Blindagem extra no frontend: se o usuário logado não for Super Admin, oculta qualquer conta Super Admin
  const visibleUsers = useMemo(() => {
    if (isSuper) return users
    return users.filter((u) => !u.is_super_admin && u.role !== 'super_admin')
  }, [users, isSuper])

  const pageSelectableCount = useMemo(
    () => visibleUsers.filter(isSelectable).length,
    [visibleUsers, currentUser]
  )
  const effectiveSelectableTotal = Math.max(selectableTotal, pageSelectableCount)

  const selectedCount = selectAllAcrossPages
    ? Math.max(0, effectiveSelectableTotal - excludedIds.length)
    : selectedIds.length

  const allSelected =
    effectiveSelectableTotal > 0 &&
    ((selectAllAcrossPages && excludedIds.length === 0) ||
      (!selectAllAcrossPages && selectedIds.length >= effectiveSelectableTotal))

  const isUserSelected = (user: User) => {
    if (!isSelectable(user)) return false
    return selectAllAcrossPages
      ? !excludedIds.includes(user.id)
      : selectedIds.includes(user.id)
  }

  const handleToggleSelectAll = () => {
    if (allSelected) {
      setSelectAllAcrossPages(false)
      setSelectedIds([])
      setExcludedIds([])
    } else if (effectiveSelectableTotal > 0) {
      setSelectAllAcrossPages(true)
      setSelectedIds([])
      setExcludedIds([])
    }
  }

  const handleToggleSelectUser = (userId: string) => {
    if (selectAllAcrossPages) {
      setExcludedIds((prev) =>
        prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
      )
    } else {
      setSelectedIds((prev) =>
        prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
      )
    }
  }

  // Limpa seleção quando o filtro de função muda ou após exclusão em lote concluída
  useEffect(() => {
    setSelectAllAcrossPages(false)
    setSelectedIds([])
    setExcludedIds([])
  }, [roleFilter, selectionResetKey])

  const handleUserUpdatedSuccess = (updated: User) => {
    if (onUserUpdated) {
      onUserUpdated(updated)
    }
    setUserToEdit(null)
  }

  return (
    <div data-testid="users-section">
      {/* Barra de Ações em Lote, Filtros e Contagem */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '1rem',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            data-testid="btn-select-all-users"
            onClick={handleToggleSelectAll}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.5rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#334155',
              fontSize: '0.85rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {allSelected ? (
              <CheckSquare size={16} color="#0284c7" />
            ) : (
              <Square size={16} color="#64748b" />
            )}
            <span>{allSelected ? 'Desmarcar Todos' : 'Selecionar Todos'}</span>
          </button>

          {selectedCount > 0 && (
            <div
              data-testid="bulk-actions-bar"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.35rem 0.75rem',
                borderRadius: '8px',
                backgroundColor: '#fef2f2',
                border: '1px solid #fee2e2',
              }}
            >
              <span
                data-testid="bulk-count-text"
                style={{ fontSize: '0.85rem', fontWeight: 600, color: '#dc2626' }}
              >
                {selectedCount} {selectedCount === 1 ? 'usuário selecionado' : 'usuários selecionados'}
              </span>
              <button
                type="button"
                data-testid="btn-bulk-delete-users"
                onClick={() =>
                  onBulkDeleteUsers({
                    ids: selectAllAcrossPages ? [] : selectedIds,
                    selectAll: selectAllAcrossPages,
                    excludedIds: selectAllAcrossPages ? excludedIds : [],
                    role: roleFilter,
                    count: selectedCount,
                  })
                }
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.45rem 0.85rem',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: '#ef4444',
                  color: '#ffffff',
                  fontSize: '0.825rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  boxShadow: '0 2px 4px rgba(239, 68, 68, 0.2)',
                }}
              >
                <Trash2 size={15} />
                <span>Excluir</span>
              </button>
            </div>
          )}
        </div>

        {/* Lado Direito: Dropdown de Filtro por Função + Contador */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Filter size={15} color="#64748b" />
            <select
              data-testid="select-role-filter"
              value={roleFilter}
              onChange={(e) => onRoleFilterChange(e.target.value as UserRoleFilter)}
              style={{
                padding: '0.45rem 0.75rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#334155',
                fontSize: '0.85rem',
                fontWeight: 600,
                outline: 'none',
                cursor: 'pointer',
              }}
            >
              <option value="all">Todas as Funções</option>
              {isSuper && <option value="super_admin">Super Admin</option>}
              <option value="admin">Administrador (Admin)</option>
              <option value="user">Usuário</option>
            </select>
          </div>

          <span style={{ fontSize: '0.875rem', color: '#64748b' }}>
            {total} {total === 1 ? 'usuário registrado' : 'usuários registrados'}
          </span>
        </div>
      </div>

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
                  Usuário
                </th>
                <th style={{ padding: '0.9rem 1.25rem', fontSize: '0.8rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                  Telefone
                </th>
                <th style={{ padding: '0.9rem 1.25rem', fontSize: '0.8rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                  Função
                </th>
                <th style={{ padding: '0.9rem 1.25rem', fontSize: '0.8rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                  Data de Criação
                </th>
                <th style={{ padding: '0.9rem 1.25rem', fontSize: '0.8rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase', textAlign: 'right' }}>
                  Ações
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
                    Nenhum usuário encontrado para o filtro selecionado.
                  </td>
                </tr>
              ) : (
                visibleUsers.map((user) => (
                  <UserTableRow
                    key={user.id}
                    user={user}
                    currentUser={currentUser}
                    isSelected={isUserSelected(user)}
                    isSelectable={isSelectable(user)}
                    onToggleSelect={handleToggleSelectUser}
                    onEdit={(u) => setUserToEdit(u)}
                    onResetPassword={(u) => onResetPasswordUser && onResetPasswordUser(u)}
                    onDelete={onDeleteUser}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Paginação real sempre visível */}
        <TablePagination
          prefix="users"
          page={page}
          limit={limit}
          total={total}
          totalPages={totalPages}
          onPageChange={onPageChange}
          onLimitChange={onLimitChange}
        />
      </div>

      {/* Modal de Edição de Usuário */}
      <EditUserModal
        isOpen={!!userToEdit}
        user={userToEdit}
        onClose={() => setUserToEdit(null)}
        onUserUpdated={handleUserUpdatedSuccess}
        onOpenResetPassword={onResetPasswordUser}
        showToast={showToast || (() => {})}
      />
    </div>
  )
}
