import React, { useEffect } from 'react'
import { AlertTriangle } from 'lucide-react'
import { useLockBodyScroll } from '../hooks/useLockBodyScroll'

interface DeleteConfirmModalProps {
  isOpen: boolean
  title: string
  itemName?: string
  itemCount?: number
  description?: string
  loading?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export const DeleteConfirmModal: React.FC<DeleteConfirmModalProps> = ({
  isOpen,
  title,
  itemName = '',
  itemCount,
  description,
  loading = false,
  onConfirm,
  onCancel,
}) => {
  useLockBodyScroll(isOpen)

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onCancel()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, loading, onCancel])

  if (!isOpen) return null

  return (
    <div
      data-testid="delete-modal-backdrop"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(0, 0, 0, 0.65)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '1.5rem',
        boxSizing: 'border-box',
      }}
      onClick={(e) => e.stopPropagation()} // NÃO fecha ao clicar fora
    >
      <div
        data-testid="delete-modal-content"
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '16px',
          padding: '2rem',
          maxWidth: '440px',
          width: '100%',
          boxShadow: '0 20px 40px rgba(0, 0, 0, 0.2)',
          color: '#0f172a',
          textAlign: 'center',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            width: '56px',
            height: '56px',
            borderRadius: '50%',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 1.25rem',
            color: '#ef4444',
          }}
        >
          <AlertTriangle size={26} />
        </div>

        <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: '#0f172a', margin: '0 0 0.65rem' }}>
          {title}
        </h3>

        <p style={{ color: '#64748b', fontSize: '0.92rem', margin: '0 0 1.75rem', lineHeight: '1.55' }}>
          {description ? (
            description
          ) : itemCount && itemCount > 1 ? (
            <>
              Tem certeza de que deseja excluir os <strong style={{ color: '#dc2626' }}>{itemCount} vídeos selecionados</strong>? Todas as métricas de analytics vinculadas serão apagadas permanentemente.
            </>
          ) : (
            <>
              Tem certeza de que deseja excluir o vídeo <strong style={{ color: '#0f172a' }}>"{itemName}"</strong>? Todas as métricas de analytics vinculadas serão apagadas permanentemente.
            </>
          )}
        </p>

        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
          <button
            type="button"
            data-testid="delete-modal-cancel"
            onClick={onCancel}
            disabled={loading}
            style={{
              padding: '0.68rem 1.35rem',
              borderRadius: '10px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#475569',
              fontSize: '0.9rem',
              fontWeight: 600,
              cursor: loading ? 'not-allowed' : 'pointer',
              transition: 'all 0.2s',
            }}
          >
            Cancelar
          </button>

          <button
            type="button"
            data-testid="delete-modal-confirm"
            onClick={onConfirm}
            disabled={loading}
            style={{
              padding: '0.68rem 1.35rem',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: '#ef4444',
              color: '#ffffff',
              fontSize: '0.9rem',
              fontWeight: 600,
              cursor: loading ? 'not-allowed' : 'pointer',
              boxShadow: '0 2px 6px rgba(239, 68, 68, 0.28)',
              transition: 'all 0.2s',
            }}
          >
            {loading ? 'Excluindo...' : 'Sim, Excluir'}
          </button>
        </div>
      </div>
    </div>
  )
}
