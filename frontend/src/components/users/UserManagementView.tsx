import React, { useEffect, useState, useCallback } from 'react'
import { Users, UserPlus, UserRoundPlus, Lock } from 'lucide-react'
import type { BulkSelectionPayload, User, UserInvite } from '../../types/auth'
import {
  fetchUsers,
  deleteUser,
  fetchInvites,
  deleteInvite,
  bulkDeleteUsers,
  bulkDeleteInvites,
} from '../../services/api'
import { UsersTable, type UserRoleFilter } from './UsersTable'
import { InvitesTable } from './InvitesTable'
import { UserManagementModals } from './UserManagementModals'

interface UserManagementViewProps {
  currentUser: User | null
  showToast: (msg: string) => void
}

const USER_TAB_KEY = 'vturb_user_active_subtab'
const DEFAULT_PAGE_LIMIT = 10

export const UserManagementView: React.FC<UserManagementViewProps> = ({
  currentUser,
  showToast,
}) => {
  const [activeTab, setActiveTab] = useState<'users' | 'invites'>(() => {
    const saved = localStorage.getItem(USER_TAB_KEY)
    if (saved === 'users' || saved === 'invites') return saved
    return 'users'
  })

  // Estado paginado de Usuários Ativos
  const [users, setUsers] = useState<User[]>([])
  const [usersPage, setUsersPage] = useState(1)
  const [usersLimit, setUsersLimit] = useState(DEFAULT_PAGE_LIMIT)
  const [usersRoleFilter, setUsersRoleFilter] = useState<UserRoleFilter>('all')
  const [usersTotal, setUsersTotal] = useState(0)
  const [usersSelectableTotal, setUsersSelectableTotal] = useState(0)
  const [usersTotalAll, setUsersTotalAll] = useState(0)
  const [usersTotalPages, setUsersTotalPages] = useState(1)
  const [usersSelectionResetKey, setUsersSelectionResetKey] = useState(0)

  // Estado paginado de Convites Gerados
  const [invites, setInvites] = useState<UserInvite[]>([])
  const [invitesPage, setInvitesPage] = useState(1)
  const [invitesLimit, setInvitesLimit] = useState(DEFAULT_PAGE_LIMIT)
  const [invitesTotal, setInvitesTotal] = useState(0)
  const [invitesTotalPages, setInvitesTotalPages] = useState(1)
  const [invitesSelectionResetKey, setInvitesSelectionResetKey] = useState(0)

  const [initialLoading, setInitialLoading] = useState(true)
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false)
  const [isCreateUserModalOpen, setIsCreateUserModalOpen] = useState(false)

  // Exclusão individual
  const [userToDelete, setUserToDelete] = useState<User | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [userToResetPassword, setUserToResetPassword] = useState<User | null>(null)
  const [inviteToDelete, setInviteToDelete] = useState<UserInvite | null>(null)
  const [deleteInviteLoading, setDeleteInviteLoading] = useState(false)

  // Exclusão em lote
  const [bulkUsersSelection, setBulkUsersSelection] = useState<BulkSelectionPayload | null>(null)
  const [bulkDeleteUsersLoading, setBulkDeleteUsersLoading] = useState(false)
  const [bulkInvitesSelection, setBulkInvitesSelection] = useState<BulkSelectionPayload | null>(null)
  const [bulkDeleteInvitesLoading, setBulkDeleteInvitesLoading] = useState(false)

  const handleSelectTab = (tab: 'users' | 'invites') => {
    setActiveTab(tab)
    localStorage.setItem(USER_TAB_KEY, tab)
  }

  const loadUsers = useCallback(
    async (page: number, limit: number, role: UserRoleFilter) => {
      const data = await fetchUsers({ page, limit, role })
      setUsers(data.items)
      setUsersTotal(data.total)
      setUsersSelectableTotal(data.selectable_total ?? data.total)
      if (role === 'all') {
        setUsersTotalAll(data.total)
      }
      setUsersTotalPages(Math.max(1, data.total_pages))
      if (page > data.total_pages && data.total_pages >= 1) {
        setUsersPage(data.total_pages)
      }
    },
    []
  )

  const loadInvites = useCallback(async (page: number, limit: number) => {
    const data = await fetchInvites({ page, limit })
    setInvites(data.items)
    setInvitesTotal(data.total)
    setInvitesTotalPages(Math.max(1, data.total_pages))
    if (page > data.total_pages && data.total_pages >= 1) {
      setInvitesPage(data.total_pages)
    }
  }, [])

  useEffect(() => {
    let active = true
    const run = async () => {
      try {
        await Promise.all([
          loadUsers(usersPage, usersLimit, usersRoleFilter),
          loadInvites(invitesPage, invitesLimit).catch(() => undefined),
        ])
      } catch (err: unknown) {
        if (!active) return
        const msg = err instanceof Error ? err.message : 'Erro ao carregar dados de usuários.'
        showToast(msg)
      } finally {
        if (active) setInitialLoading(false)
      }
    }
    run()
    return () => {
      active = false
    }
  }, [
    loadUsers,
    loadInvites,
    usersPage,
    usersLimit,
    usersRoleFilter,
    invitesPage,
    invitesLimit,
    showToast,
  ])

  // Exclusão individual de usuário
  const handleDeleteConfirm = async () => {
    if (!userToDelete) return
    try {
      setDeleteLoading(true)
      await deleteUser(userToDelete.id)
      showToast(`Usuário ${userToDelete.email} removido com sucesso.`)
      setUserToDelete(null)
      await loadUsers(usersPage, usersLimit, usersRoleFilter)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao excluir usuário.'
      showToast(msg)
    } finally {
      setDeleteLoading(false)
    }
  }

  // Exclusão individual de convite
  const handleDeleteInviteConfirm = async () => {
    if (!inviteToDelete) return
    try {
      setDeleteInviteLoading(true)
      await deleteInvite(inviteToDelete.id)
      showToast('Convite excluído com sucesso.')
      setInviteToDelete(null)
      await loadInvites(invitesPage, invitesLimit)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao excluir convite.'
      showToast(msg)
    } finally {
      setDeleteInviteLoading(false)
    }
  }

  // Exclusão em lote de usuários (suporta seleção global multi-página)
  const handleBulkDeleteUsersConfirm = async () => {
    if (!bulkUsersSelection || bulkUsersSelection.count === 0) return
    try {
      setBulkDeleteUsersLoading(true)
      const res = bulkUsersSelection.selectAll
        ? await bulkDeleteUsers({
            select_all: true,
            excluded_ids: bulkUsersSelection.excludedIds,
            role: bulkUsersSelection.role,
          })
        : await bulkDeleteUsers(bulkUsersSelection.ids)
      showToast(
        `${res.deleted_count} ${res.deleted_count === 1 ? 'usuário excluído' : 'usuários excluídos'} com sucesso.`
      )
      setBulkUsersSelection(null)
      setUsersSelectionResetKey((k) => k + 1)
      await loadUsers(usersPage, usersLimit, usersRoleFilter)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao excluir usuários em lote.'
      showToast(msg)
    } finally {
      setBulkDeleteUsersLoading(false)
    }
  }

  // Exclusão em lote de convites (suporta seleção global multi-página)
  const handleBulkDeleteInvitesConfirm = async () => {
    if (!bulkInvitesSelection || bulkInvitesSelection.count === 0) return
    try {
      setBulkDeleteInvitesLoading(true)
      const res = bulkInvitesSelection.selectAll
        ? await bulkDeleteInvites({
            select_all: true,
            excluded_ids: bulkInvitesSelection.excludedIds,
          })
        : await bulkDeleteInvites(bulkInvitesSelection.ids)
      showToast(
        `${res.deleted_count} ${res.deleted_count === 1 ? 'convite excluído' : 'convites excluídos'} com sucesso.`
      )
      setBulkInvitesSelection(null)
      setInvitesSelectionResetKey((k) => k + 1)
      await loadInvites(invitesPage, invitesLimit)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao excluir convites em lote.'
      showToast(msg)
    } finally {
      setBulkDeleteInvitesLoading(false)
    }
  }

  const isPrivilegedUser =
    Boolean(currentUser?.is_super_admin) ||
    currentUser?.role === 'super_admin' ||
    currentUser?.role === 'admin'

  if (currentUser && !isPrivilegedUser) {
    return (
      <div
        data-testid="user-management-unauthorized"
        style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', padding: '2rem', textAlign: 'center' }}
      >
        <div style={{ width: '64px', height: '64px', borderRadius: '16px', backgroundColor: '#fee2e2', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem', color: '#ef4444' }}>
          <Lock size={32} />
        </div>
        <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#1e293b', marginBottom: '0.5rem' }}>
          Acesso Restrito
        </h2>
        <p style={{ color: '#64748b', maxWidth: '420px', fontSize: '0.9rem', lineHeight: '1.5' }}>
          Apenas Administradores têm permissão para visualizar e gerenciar as contas de usuários.
        </p>
      </div>
    )
  }

  return (
    <main
      data-testid="user-management-view"
      style={{
        flex: 1,
        padding: '2rem 3rem',
        width: '100%',
        minWidth: 0,
        boxSizing: 'border-box',
        height: '100%',
        overflowY: 'auto',
      }}
    >
      {/* Cabeçalho da Gestão de Usuários */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ fontSize: '1.65rem', fontWeight: 700, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Users size={28} color="#0284c7" />
            <span>Gestão de Usuários</span>
          </h2>
          <span style={{ fontSize: '0.9rem', color: '#64748b' }}>
            Gerencie os usuários ativos e controle os convites de acesso à plataforma.
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            data-testid="btn-open-create-user"
            onClick={() => setIsCreateUserModalOpen(true)}
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.65rem 1.25rem', borderRadius: '10px', border: '1px solid #0284c7', backgroundColor: '#ffffff', color: '#0284c7', fontWeight: 600, fontSize: '0.9rem', cursor: 'pointer', transition: 'all 0.2s' }}
          >
            <UserRoundPlus size={18} />
            <span>Criar Usuário</span>
          </button>

          <button
            type="button"
            data-testid="btn-open-create-invite"
            onClick={() => setIsInviteModalOpen(true)}
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.65rem 1.35rem', borderRadius: '10px', border: 'none', backgroundColor: '#0284c7', color: '#ffffff', fontWeight: 600, fontSize: '0.9rem', cursor: 'pointer', boxShadow: '0 2px 6px rgba(2, 132, 199, 0.25)', transition: 'all 0.2s' }}
          >
            <UserPlus size={18} />
            <span>Criar Convite</span>
          </button>
        </div>
      </div>

      {/* Navegação por Abas */}
      <div
        style={{
          display: 'flex',
          gap: '0.5rem',
          borderBottom: '1px solid #e2e8f0',
          marginBottom: '1.75rem',
        }}
      >
        <button
          type="button"
          data-testid="tab-active-users"
          onClick={() => handleSelectTab('users')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            padding: '0.85rem 1.5rem',
            border: 'none',
            borderBottom: activeTab === 'users' ? '2px solid #0284c7' : '2px solid transparent',
            backgroundColor: 'transparent',
            color: activeTab === 'users' ? '#0284c7' : '#64748b',
            fontWeight: activeTab === 'users' ? 600 : 500,
            fontSize: '0.95rem',
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
        >
          <Users size={18} />
          <span>Usuários Ativos</span>
          <span
            data-testid="tab-active-users-count"
            style={{
              padding: '0.15rem 0.55rem',
              fontSize: '0.75rem',
              fontWeight: 700,
              borderRadius: '20px',
              backgroundColor: activeTab === 'users' ? '#e0f2fe' : '#f1f5f9',
              color: activeTab === 'users' ? '#0284c7' : '#64748b',
            }}
          >
            {usersRoleFilter === 'all' ? usersTotal : usersTotalAll || usersTotal}
          </span>
        </button>

        <button
          type="button"
          data-testid="tab-generated-invites"
          onClick={() => handleSelectTab('invites')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            padding: '0.85rem 1.5rem',
            border: 'none',
            borderBottom: activeTab === 'invites' ? '2px solid #0284c7' : '2px solid transparent',
            backgroundColor: 'transparent',
            color: activeTab === 'invites' ? '#0284c7' : '#64748b',
            fontWeight: activeTab === 'invites' ? 600 : 500,
            fontSize: '0.95rem',
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
        >
          <UserPlus size={18} />
          <span>Convites Gerados</span>
          <span
            data-testid="tab-generated-invites-count"
            style={{
              padding: '0.15rem 0.55rem',
              fontSize: '0.75rem',
              fontWeight: 700,
              borderRadius: '20px',
              backgroundColor: activeTab === 'invites' ? '#e0f2fe' : '#f1f5f9',
              color: activeTab === 'invites' ? '#0284c7' : '#64748b',
            }}
          >
            {invitesTotal}
          </span>
        </button>
      </div>

      {/* Conteúdo da Aba */}
      {initialLoading ? (
        <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
          <div>Carregando dados de usuários...</div>
        </div>
      ) : activeTab === 'users' ? (
        <UsersTable
          users={users}
          total={usersTotal}
          selectableTotal={usersSelectableTotal}
          selectionResetKey={usersSelectionResetKey}
          page={usersPage}
          limit={usersLimit}
          totalPages={usersTotalPages}
          roleFilter={usersRoleFilter}
          onPageChange={setUsersPage}
          onLimitChange={(newLimit) => {
            setUsersLimit(newLimit)
            setUsersPage(1)
          }}
          onRoleFilterChange={(newRole) => {
            setUsersRoleFilter(newRole)
            setUsersPage(1)
          }}
          currentUser={currentUser}
          onDeleteUser={(u) => setUserToDelete(u)}
          onBulkDeleteUsers={(sel) => setBulkUsersSelection(sel)}
          onUserUpdated={(updated) =>
            setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)))
          }
          onResetPasswordUser={(u) => setUserToResetPassword(u)}
          showToast={showToast}
        />
      ) : (
        <InvitesTable
          invites={invites}
          total={invitesTotal}
          selectionResetKey={invitesSelectionResetKey}
          page={invitesPage}
          limit={invitesLimit}
          totalPages={invitesTotalPages}
          onPageChange={setInvitesPage}
          onLimitChange={(newLimit) => {
            setInvitesLimit(newLimit)
            setInvitesPage(1)
          }}
          onDeleteInvite={(i) => setInviteToDelete(i)}
          onBulkDeleteInvites={(sel) => setBulkInvitesSelection(sel)}
          showToast={showToast}
        />
      )}

      <UserManagementModals
        isCreateUserModalOpen={isCreateUserModalOpen}
        onCloseCreateUserModal={() => setIsCreateUserModalOpen(false)}
        onUserCreated={() => {
          handleSelectTab('users')
          if (usersPage === 1) {
            loadUsers(1, usersLimit, usersRoleFilter).catch(() => undefined)
          } else {
            setUsersPage(1)
          }
        }}
        isInviteModalOpen={isInviteModalOpen}
        onCloseInviteModal={() => setIsInviteModalOpen(false)}
        onInviteCreated={() => {
          handleSelectTab('invites')
          if (invitesPage === 1) {
            loadInvites(1, invitesLimit).catch(() => undefined)
          } else {
            setInvitesPage(1)
          }
        }}
        userToResetPassword={userToResetPassword}
        onCloseResetPassword={() => setUserToResetPassword(null)}
        userToDelete={userToDelete}
        deleteLoading={deleteLoading}
        onConfirmDeleteUser={handleDeleteConfirm}
        onCancelDeleteUser={() => setUserToDelete(null)}
        inviteToDelete={inviteToDelete}
        deleteInviteLoading={deleteInviteLoading}
        onConfirmDeleteInvite={handleDeleteInviteConfirm}
        onCancelDeleteInvite={() => setInviteToDelete(null)}
        bulkUsersCount={bulkUsersSelection?.count ?? 0}
        bulkDeleteUsersLoading={bulkDeleteUsersLoading}
        onConfirmBulkDeleteUsers={handleBulkDeleteUsersConfirm}
        onCancelBulkDeleteUsers={() => setBulkUsersSelection(null)}
        bulkInvitesCount={bulkInvitesSelection?.count ?? 0}
        bulkDeleteInvitesLoading={bulkDeleteInvitesLoading}
        onConfirmBulkDeleteInvites={handleBulkDeleteInvitesConfirm}
        onCancelBulkDeleteInvites={() => setBulkInvitesSelection(null)}
        showToast={showToast}
      />
    </main>
  )
}
