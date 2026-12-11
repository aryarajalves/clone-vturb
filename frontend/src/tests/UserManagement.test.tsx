import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { UserManagementView } from '../components/users/UserManagementView'
import * as api from '../services/api'
import type { PaginatedResponse, User, UserInvite } from '../types/auth'

vi.mock('../services/api', () => ({
  fetchUsers: vi.fn(),
  createUser: vi.fn(),
  deleteUser: vi.fn(),
  fetchInvites: vi.fn(),
  deleteInvite: vi.fn(),
  createInvite: vi.fn(),
  bulkDeleteUsers: vi.fn(),
  bulkDeleteInvites: vi.fn(),
  updateUser: vi.fn(),
  triggerUserPasswordReset: vi.fn(),
}))

const mockSuperAdmin: User = {
  id: 'user-super-1',
  email: 'admin@vturb.com',
  name: 'Super Admin Oficial',
  phone: null,
  role: 'super_admin',
  is_super_admin: true,
  created_at: '2026-01-01T00:00:00Z',
}

const mockNormalAdmin: User = {
  id: 'user-admin-2',
  email: 'gerente@vturb.com',
  name: 'Gerente Admin',
  phone: '(11) 99999-1111',
  role: 'admin',
  is_super_admin: false,
  created_at: '2026-02-01T00:00:00Z',
}

const mockStandardUser: User = {
  id: 'user-std-3',
  email: 'cliente@vturb.com',
  name: 'Cliente Final',
  phone: null,
  role: 'user',
  is_super_admin: false,
  created_at: '2026-03-01T00:00:00Z',
}

const mockInvitesList: UserInvite[] = [
  {
    id: 'inv-1',
    token: 'token-convite-1',
    role: 'admin',
    expires_at: '2026-12-31T23:59:59Z',
    is_used: false,
    created_at: '2026-09-11T10:00:00Z',
  },
  {
    id: 'inv-2',
    token: 'token-convite-2',
    role: 'user',
    expires_at: '2026-12-31T23:59:59Z',
    is_used: false,
    created_at: '2026-09-11T11:00:00Z',
  },
]

const paginate = <T,>(
  items: T[],
  page = 1,
  limit = 10,
  total?: number,
  selectableTotal?: number
): PaginatedResponse<T> => {
  const realTotal = total ?? items.length
  return {
    items,
    total: realTotal,
    selectable_total: selectableTotal,
    page,
    limit,
    total_pages: Math.max(1, Math.ceil(realTotal / limit)),
  }
}

describe('UserManagementView - Gestão de Usuários e Convites', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    vi.mocked(api.fetchUsers).mockResolvedValue(
      paginate([mockSuperAdmin, mockNormalAdmin, mockStandardUser], 1, 10, 3, 2)
    )
    vi.mocked(api.fetchInvites).mockResolvedValue(paginate(mockInvitesList))
    vi.mocked(api.deleteUser).mockResolvedValue({ detail: 'Usuário removido com sucesso.' })
    vi.mocked(api.deleteInvite).mockResolvedValue({ detail: 'Convite excluído com sucesso.' })
    vi.mocked(api.bulkDeleteUsers).mockResolvedValue({
      deleted_count: 2,
      deleted_ids: ['user-admin-2', 'user-std-3'],
    })
    vi.mocked(api.bulkDeleteInvites).mockResolvedValue({
      deleted_count: 2,
      deleted_ids: ['inv-1', 'inv-2'],
    })
  })

  it('bloqueia acesso quando usuário for usuário comum (não admin nem super admin)', () => {
    const showToast = vi.fn()
    render(<UserManagementView currentUser={mockStandardUser} showToast={showToast} />)

    expect(screen.getByTestId('user-management-unauthorized')).toBeInTheDocument()
    expect(screen.getByText('Acesso Restrito')).toBeInTheDocument()
  })

  it('permite acesso para Administrador (Admin), mas OCULTA a conta do Super Admin', async () => {
    const showToast = vi.fn()
    render(<UserManagementView currentUser={mockNormalAdmin} showToast={showToast} />)

    await waitFor(() => {
      expect(screen.getByTestId('select-role-filter')).toBeInTheDocument()
      expect(screen.getByText('gerente@vturb.com')).toBeInTheDocument()
      expect(screen.getByText('cliente@vturb.com')).toBeInTheDocument()
    })

    expect(screen.queryByText('admin@vturb.com')).not.toBeInTheDocument()
    expect(screen.getByTestId('select-role-filter').textContent).not.toContain('Super Admin')
  })

  it('renderiza botão Criar Usuário à esquerda de Criar Convite, exibe telefone e paginação sempre visível', async () => {
    const showToast = vi.fn()
    render(<UserManagementView currentUser={mockSuperAdmin} showToast={showToast} />)

    await waitFor(() => {
      expect(screen.getByText('admin@vturb.com')).toBeInTheDocument()
      expect(screen.getByTestId(`user-phone-${mockNormalAdmin.id}`)).toHaveTextContent('(11) 99999-1111')
      expect(screen.getByTestId(`user-phone-${mockStandardUser.id}`)).toHaveTextContent('—')
    })

    const btnCreateUser = screen.getByTestId('btn-open-create-user')
    const btnCreateInvite = screen.getByTestId('btn-open-create-invite')
    expect(btnCreateUser).toBeInTheDocument()
    expect(btnCreateInvite).toBeInTheDocument()
    // Verifica que Criar Usuário vem antes (à esquerda) de Criar Convite no DOM
    expect(btnCreateUser.compareDocumentPosition(btnCreateInvite)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    )

    // Barra de paginação sempre visível mesmo com apenas 1 página
    expect(screen.getByTestId('users-pagination')).toBeInTheDocument()
    expect(screen.getByTestId('pagination-users-summary')).toHaveTextContent(
      'Mostrando 1–3 de 3 · Página 1 de 1'
    )
    expect(screen.getByTestId('pagination-users-limit')).toHaveValue('10')

    // Super Admin oficial está protegido contra exclusão
    expect(screen.getByTestId('protected-user-user-super-1')).toBeInTheDocument()
    expect(screen.queryByTestId('checkbox-user-user-super-1')).not.toBeInTheDocument()
    expect(screen.queryByTestId('btn-delete-user-user-super-1')).not.toBeInTheDocument()
  })

  it('permite seleção global multi-página e exclusão em lote de usuários', async () => {
    vi.mocked(api.fetchUsers).mockResolvedValue(
      paginate([mockSuperAdmin, mockNormalAdmin, mockStandardUser], 1, 10, 25, 24)
    )
    vi.mocked(api.bulkDeleteUsers).mockResolvedValue({
      deleted_count: 24,
      deleted_ids: ['user-admin-2', 'user-std-3'],
    })
    const showToast = vi.fn()
    render(<UserManagementView currentUser={mockSuperAdmin} showToast={showToast} />)

    await waitFor(() => {
      expect(screen.getByTestId('checkbox-user-user-admin-2')).toBeInTheDocument()
    })

    // Seleciona todos os usuários elegíveis de TODAS as páginas (24 de 25, descontando Super Admin)
    fireEvent.click(screen.getByTestId('btn-select-all-users'))
    expect(screen.getByTestId('bulk-actions-bar')).toBeInTheDocument()
    expect(screen.getByTestId('bulk-count-text')).toHaveTextContent('24 usuários selecionados')

    fireEvent.click(screen.getByTestId('btn-bulk-delete-users'))
    expect(screen.getByText('Excluir Usuários Selecionados')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Sim, Excluir'))

    await waitFor(() => {
      expect(api.bulkDeleteUsers).toHaveBeenCalledWith({
        select_all: true,
        excluded_ids: [],
        role: 'all',
      })
      expect(showToast).toHaveBeenCalledWith(expect.stringContaining('24 usuários excluídos com sucesso'))
    })
  })

  it('permite alternar para a aba Convites Gerados, usar paginação real e excluir em lote', async () => {
    const showToast = vi.fn()
    vi.mocked(api.fetchInvites).mockImplementation(async ({ page = 1, limit = 10 } = {}) => {
      if (page === 2) {
        return paginate([mockInvitesList[1]], 2, limit, 12)
      }
      return paginate(mockInvitesList, 1, limit, 12)
    })

    render(<UserManagementView currentUser={mockSuperAdmin} showToast={showToast} />)

    await waitFor(() => {
      expect(screen.getByTestId('tab-generated-invites')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('tab-generated-invites'))

    await waitFor(() => {
      expect(screen.getByTestId('invites-section')).toBeInTheDocument()
      expect(screen.getByTestId('invites-pagination')).toBeInTheDocument()
      expect(screen.getByTestId('pagination-invites-summary')).toHaveTextContent(
        'Mostrando 1–10 de 12 · Página 1 de 2'
      )
    })

    // Navega para página 2 e confirma chamada ao backend
    fireEvent.click(screen.getByTestId('pagination-invites-next'))
    await waitFor(() => {
      expect(api.fetchInvites).toHaveBeenCalledWith({ page: 2, limit: 10 })
    })

    // Altera limite para 20 e reseta para página 1
    fireEvent.change(screen.getByTestId('pagination-invites-limit'), { target: { value: '20' } })
    await waitFor(() => {
      expect(api.fetchInvites).toHaveBeenCalledWith({ page: 1, limit: 20 })
    })

    // Seleciona todos os 12 convites de todas as páginas e exclui em lote
    fireEvent.click(screen.getByTestId('btn-select-all-invites'))
    expect(screen.getByTestId('bulk-actions-invites-bar')).toHaveTextContent('12 convites selecionados')
    fireEvent.click(screen.getByTestId('btn-bulk-delete-invites'))
    fireEvent.click(screen.getByText('Sim, Excluir'))

    await waitFor(() => {
      expect(api.bulkDeleteInvites).toHaveBeenCalledWith({
        select_all: true,
        excluded_ids: [],
      })
      expect(showToast).toHaveBeenCalledWith(expect.stringContaining('2 convites excluídos com sucesso'))
    })
  })

  it('envia paginação real e filtro de função para o backend em Usuários Ativos', async () => {
    vi.mocked(api.fetchUsers).mockImplementation(async ({ page = 1, limit = 10, role = 'all' } = {}) => {
      if (role === 'admin') {
        return paginate([mockNormalAdmin], page, limit, 1)
      }
      return paginate([mockSuperAdmin, mockNormalAdmin, mockStandardUser], page, limit, 15)
    })
    const showToast = vi.fn()

    render(<UserManagementView currentUser={mockSuperAdmin} showToast={showToast} />)

    await waitFor(() => {
      expect(screen.getByTestId('pagination-users-summary')).toHaveTextContent(
        'Mostrando 1–10 de 15 · Página 1 de 2'
      )
    })

    // Avança para página 2
    fireEvent.click(screen.getByTestId('pagination-users-next'))
    await waitFor(() => {
      expect(api.fetchUsers).toHaveBeenCalledWith({ page: 2, limit: 10, role: 'all' })
    })

    // Filtra por Admin (reseta para página 1)
    fireEvent.change(screen.getByTestId('select-role-filter'), { target: { value: 'admin' } })
    await waitFor(() => {
      expect(api.fetchUsers).toHaveBeenCalledWith({ page: 1, limit: 10, role: 'admin' })
      expect(screen.getByTestId(`user-row-${mockNormalAdmin.id}`)).toBeInTheDocument()
      expect(screen.queryByTestId(`user-row-${mockSuperAdmin.id}`)).not.toBeInTheDocument()
    })

    // Altera limite para 50
    fireEvent.change(screen.getByTestId('pagination-users-limit'), { target: { value: '50' } })
    await waitFor(() => {
      expect(api.fetchUsers).toHaveBeenCalledWith({ page: 1, limit: 50, role: 'admin' })
    })
  })

  it('exibe botão de editar e permite salvar alterações incluindo telefone pelo modal', async () => {
    const updatedUser: User = {
      ...mockNormalAdmin,
      name: 'Gerente Geral Editado',
      email: 'gerente.editado@vturb.com',
      phone: '(11) 97777-2222',
      role: 'user',
    }
    vi.mocked(api.updateUser).mockResolvedValue(updatedUser)
    const showToast = vi.fn()

    render(<UserManagementView currentUser={mockSuperAdmin} showToast={showToast} />)

    await waitFor(() => {
      expect(screen.getByTestId(`user-row-${mockNormalAdmin.id}`)).toBeInTheDocument()
    })

    expect(screen.queryByTestId(`btn-edit-user-${mockSuperAdmin.id}`)).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId(`btn-edit-user-${mockNormalAdmin.id}`))

    expect(screen.getByTestId('edit-user-modal')).toBeInTheDocument()
    expect(screen.getByTestId('input-edit-user-phone')).toHaveValue('(11) 99999-1111')

    fireEvent.change(screen.getByTestId('input-edit-user-name'), {
      target: { value: 'Gerente Geral Editado' },
    })
    fireEvent.change(screen.getByTestId('input-edit-user-email'), {
      target: { value: 'gerente.editado@vturb.com' },
    })
    fireEvent.change(screen.getByTestId('input-edit-user-phone'), {
      target: { value: '(11) 97777-2222' },
    })
    fireEvent.change(screen.getByTestId('select-edit-user-role'), { target: { value: 'user' } })
    fireEvent.click(screen.getByTestId('btn-save-edit-user'))

    await waitFor(() => {
      expect(api.updateUser).toHaveBeenCalledWith(mockNormalAdmin.id, {
        name: 'Gerente Geral Editado',
        email: 'gerente.editado@vturb.com',
        phone: '(11) 97777-2222',
        role: 'user',
      })
      expect(showToast).toHaveBeenCalledWith('Usuário atualizado com sucesso!')
    })
  })

  it('exibe botão de redefinir senha ao lado do botão de editar e permite disparar a redefinição', async () => {
    vi.mocked(api.triggerUserPasswordReset).mockResolvedValue({
      success: true,
      message: 'Instruções de redefinição de senha geradas.',
      token: 'mock-reset-token-123',
      reset_url: '/reset-password?token=mock-reset-token-123',
    })
    const showToast = vi.fn()

    render(<UserManagementView currentUser={mockSuperAdmin} showToast={showToast} />)

    await waitFor(() => {
      expect(screen.getByTestId(`btn-reset-password-${mockNormalAdmin.id}`)).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId(`btn-reset-password-${mockNormalAdmin.id}`))
    expect(screen.getByTestId('reset-password-modal-content')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('btn-confirm-reset-password'))

    await waitFor(() => {
      expect(api.triggerUserPasswordReset).toHaveBeenCalledWith(mockNormalAdmin.id)
      expect(screen.getByTestId('input-generated-reset-url')).toBeInTheDocument()
    })
  })
})
