import React from 'react'
import type { User, UserInvite } from '../../types/auth'
import { CreateInviteModal } from './CreateInviteModal'
import { CreateUserModal } from './CreateUserModal'
import { DeleteConfirmModal } from '../DeleteConfirmModal'
import { ResetPasswordConfirmModal } from './ResetPasswordConfirmModal'

interface UserManagementModalsProps {
  isCreateUserModalOpen: boolean
  onCloseCreateUserModal: () => void
  onUserCreated: () => void
  isInviteModalOpen: boolean
  onCloseInviteModal: () => void
  onInviteCreated: () => void
  userToResetPassword: User | null
  onCloseResetPassword: () => void
  userToDelete: User | null
  deleteLoading: boolean
  onConfirmDeleteUser: () => void
  onCancelDeleteUser: () => void
  inviteToDelete: UserInvite | null
  deleteInviteLoading: boolean
  onConfirmDeleteInvite: () => void
  onCancelDeleteInvite: () => void
  bulkUsersToDelete: string[]
  bulkDeleteUsersLoading: boolean
  onConfirmBulkDeleteUsers: () => void
  onCancelBulkDeleteUsers: () => void
  bulkInvitesToDelete: string[]
  bulkDeleteInvitesLoading: boolean
  onConfirmBulkDeleteInvites: () => void
  onCancelBulkDeleteInvites: () => void
  showToast: (msg: string) => void
}

export const UserManagementModals: React.FC<UserManagementModalsProps> = ({
  isCreateUserModalOpen,
  onCloseCreateUserModal,
  onUserCreated,
  isInviteModalOpen,
  onCloseInviteModal,
  onInviteCreated,
  userToResetPassword,
  onCloseResetPassword,
  userToDelete,
  deleteLoading,
  onConfirmDeleteUser,
  onCancelDeleteUser,
  inviteToDelete,
  deleteInviteLoading,
  onConfirmDeleteInvite,
  onCancelDeleteInvite,
  bulkUsersToDelete,
  bulkDeleteUsersLoading,
  onConfirmBulkDeleteUsers,
  onCancelBulkDeleteUsers,
  bulkInvitesToDelete,
  bulkDeleteInvitesLoading,
  onConfirmBulkDeleteInvites,
  onCancelBulkDeleteInvites,
  showToast,
}) => (
  <>
    <CreateUserModal
      isOpen={isCreateUserModalOpen}
      onClose={onCloseCreateUserModal}
      onUserCreated={onUserCreated}
      showToast={showToast}
    />

    <CreateInviteModal
      isOpen={isInviteModalOpen}
      onClose={onCloseInviteModal}
      onInviteCreated={onInviteCreated}
      showToast={showToast}
    />

    <ResetPasswordConfirmModal
      isOpen={!!userToResetPassword}
      user={userToResetPassword}
      onClose={onCloseResetPassword}
      showToast={showToast}
    />

    <DeleteConfirmModal
      isOpen={!!userToDelete}
      title="Excluir Usuário"
      itemName={userToDelete?.email || ''}
      description={`Tem certeza que deseja excluir o usuário ${userToDelete?.email}? Esta ação removerá o acesso dele e não poderá ser desfeita.`}
      loading={deleteLoading}
      onConfirm={onConfirmDeleteUser}
      onCancel={onCancelDeleteUser}
    />

    <DeleteConfirmModal
      isOpen={!!inviteToDelete}
      title="Excluir Convite"
      description="Tem certeza que deseja excluir este link de convite? Ele deixará de funcionar imediatamente."
      loading={deleteInviteLoading}
      onConfirm={onConfirmDeleteInvite}
      onCancel={onCancelDeleteInvite}
    />

    <DeleteConfirmModal
      isOpen={bulkUsersToDelete.length > 0}
      title="Excluir Usuários Selecionados"
      itemCount={bulkUsersToDelete.length}
      description={`Tem certeza que deseja excluir os ${bulkUsersToDelete.length} usuários selecionados? Esta ação é irreversível e revogará o acesso de todas essas contas.`}
      loading={bulkDeleteUsersLoading}
      onConfirm={onConfirmBulkDeleteUsers}
      onCancel={onCancelBulkDeleteUsers}
    />

    <DeleteConfirmModal
      isOpen={bulkInvitesToDelete.length > 0}
      title="Excluir Convites Selecionados"
      itemCount={bulkInvitesToDelete.length}
      description={`Tem certeza que deseja excluir os ${bulkInvitesToDelete.length} convites selecionados? Todos os links selecionados perderão a validade.`}
      loading={bulkDeleteInvitesLoading}
      onConfirm={onConfirmBulkDeleteInvites}
      onCancel={onCancelBulkDeleteInvites}
    />
  </>
)
