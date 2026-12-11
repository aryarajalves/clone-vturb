import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { CreateUserModal } from '../components/users/CreateUserModal'
import * as api from '../services/api'

vi.mock('../services/api', () => ({
  createUser: vi.fn(),
}))

describe('CreateUserModal - Criação manual de usuário', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('não fecha ao clicar no backdrop e fecha apenas pelo botão Cancelar', () => {
    const onClose = vi.fn()
    render(
      <CreateUserModal
        isOpen={true}
        onClose={onClose}
        onUserCreated={vi.fn()}
        showToast={vi.fn()}
      />
    )

    fireEvent.click(screen.getByTestId('create-user-modal-backdrop'))
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.click(screen.getByTestId('btn-cancel-create-user'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('valida requisitos de senha forte antes de habilitar o botão de envio', () => {
    render(
      <CreateUserModal
        isOpen={true}
        onClose={vi.fn()}
        onUserCreated={vi.fn()}
        showToast={vi.fn()}
      />
    )

    const submitBtn = screen.getByTestId('btn-submit-create-user')
    expect(submitBtn).toBeDisabled()

    fireEvent.change(screen.getByTestId('input-create-user-name'), {
      target: { value: 'Carlos Silva' },
    })
    fireEvent.change(screen.getByTestId('input-create-user-email'), {
      target: { value: 'carlos@ficticio.local' },
    })

    // Senha fraca mantém o botão desabilitado
    fireEvent.change(screen.getByTestId('input-create-user-password'), {
      target: { value: 'fraca123' },
    })
    expect(submitBtn).toBeDisabled()

    // Senha forte (12+ chars, maiúscula, minúscula, número, especial) habilita
    fireEvent.change(screen.getByTestId('input-create-user-password'), {
      target: { value: 'SenhaForte2026!' },
    })
    expect(submitBtn).not.toBeDisabled()
  })

  it('cria usuário com telefone opcional e função selecionada e chama callbacks', async () => {
    const createdUser = {
      id: 'new-user-1',
      name: 'Ana Paula',
      email: 'ana@inexistente.test',
      phone: '(11) 98888-0000',
      role: 'admin' as const,
      is_super_admin: false,
      created_at: '2026-12-11T12:00:00Z',
    }
    vi.mocked(api.createUser).mockResolvedValue(createdUser)

    const onClose = vi.fn()
    const onUserCreated = vi.fn()
    const showToast = vi.fn()

    render(
      <CreateUserModal
        isOpen={true}
        onClose={onClose}
        onUserCreated={onUserCreated}
        showToast={showToast}
      />
    )

    fireEvent.change(screen.getByTestId('input-create-user-name'), {
      target: { value: 'Ana Paula' },
    })
    fireEvent.change(screen.getByTestId('input-create-user-email'), {
      target: { value: 'ana@inexistente.test' },
    })
    fireEvent.change(screen.getByTestId('input-create-user-phone'), {
      target: { value: '(11) 98888-0000' },
    })
    fireEvent.change(screen.getByTestId('select-create-user-role'), {
      target: { value: 'admin' },
    })
    fireEvent.change(screen.getByTestId('input-create-user-password'), {
      target: { value: 'SenhaForte2026!' },
    })

    // Alterna visualização de senha
    const pwdInput = screen.getByTestId('input-create-user-password')
    expect(pwdInput).toHaveAttribute('type', 'password')
    fireEvent.click(screen.getByTestId('btn-toggle-create-user-password'))
    expect(pwdInput).toHaveAttribute('type', 'text')

    fireEvent.click(screen.getByTestId('btn-submit-create-user'))

    await waitFor(() => {
      expect(api.createUser).toHaveBeenCalledWith({
        name: 'Ana Paula',
        email: 'ana@inexistente.test',
        phone: '(11) 98888-0000',
        password: 'SenhaForte2026!',
        role: 'admin',
      })
      expect(onUserCreated).toHaveBeenCalledWith(createdUser)
      expect(showToast).toHaveBeenCalledWith('Usuário ana@inexistente.test criado com sucesso!')
      expect(onClose).toHaveBeenCalled()
    })
  })

  it('permite criar usuário sem informar telefone (campo opcional)', async () => {
    const createdUser = {
      id: 'new-user-2',
      name: 'Pedro Sem Fone',
      email: 'pedro@inexistente.test',
      phone: null,
      role: 'user' as const,
      is_super_admin: false,
      created_at: '2026-12-11T12:00:00Z',
    }
    vi.mocked(api.createUser).mockResolvedValue(createdUser)

    render(
      <CreateUserModal
        isOpen={true}
        onClose={vi.fn()}
        onUserCreated={vi.fn()}
        showToast={vi.fn()}
      />
    )

    fireEvent.change(screen.getByTestId('input-create-user-name'), {
      target: { value: 'Pedro Sem Fone' },
    })
    fireEvent.change(screen.getByTestId('input-create-user-email'), {
      target: { value: 'pedro@inexistente.test' },
    })
    fireEvent.change(screen.getByTestId('input-create-user-password'), {
      target: { value: 'SenhaForte2026!' },
    })

    fireEvent.click(screen.getByTestId('btn-submit-create-user'))

    await waitFor(() => {
      expect(api.createUser).toHaveBeenCalledWith({
        name: 'Pedro Sem Fone',
        email: 'pedro@inexistente.test',
        phone: undefined,
        password: 'SenhaForte2026!',
        role: 'user',
      })
    })
  })
})
