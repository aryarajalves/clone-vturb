import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { DeleteConfirmModal } from '../components/DeleteConfirmModal'

describe('DeleteConfirmModal - Padrão claro do SmartVSL', () => {
  it('renderiza com fundo branco do tema claro, não fecha ao clicar fora e fecha via Cancelar ou ESC', () => {
    const onCancel = vi.fn()
    const onConfirm = vi.fn()

    render(
      <DeleteConfirmModal
        isOpen={true}
        title="Excluir Usuário"
        description="Tem certeza que deseja excluir este usuário?"
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    )

    const content = screen.getByTestId('delete-modal-content')
    expect(content).toHaveStyle({ backgroundColor: '#ffffff' })

    // Não fecha ao clicar no backdrop
    fireEvent.click(screen.getByTestId('delete-modal-backdrop'))
    expect(onCancel).not.toHaveBeenCalled()

    // Fecha via ESC
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onCancel).toHaveBeenCalledTimes(1)

    // Fecha via botão Cancelar
    fireEvent.click(screen.getByTestId('delete-modal-cancel'))
    expect(onCancel).toHaveBeenCalledTimes(2)

    // Dispara confirmação
    fireEvent.click(screen.getByTestId('delete-modal-confirm'))
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })
})
