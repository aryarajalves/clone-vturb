import React, { useState, useMemo } from 'react'
import {
  UserPlus,
  User as UserIcon,
  Mail,
  Phone,
  Lock,
  Shield,
  Eye,
  EyeOff,
  Check,
  X,
  Loader2,
} from 'lucide-react'
import type { User } from '../../types/auth'
import { createUser } from '../../services/api'

interface CreateUserModalProps {
  isOpen: boolean
  onClose: () => void
  onUserCreated: (user: User) => void
  showToast: (msg: string) => void
}

const SPECIAL_CHAR_REGEX = /[!@#$%^&*()_+\-=[\]{}|;:,.<>?/~`]/

export const CreateUserModal: React.FC<CreateUserModalProps> = ({
  isOpen,
  onClose,
  onUserCreated,
  showToast,
}) => {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState<'user' | 'admin'>('user')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)

  const passwordChecks = useMemo(
    () => [
      { key: 'length', label: 'Mínimo 12 caracteres', ok: password.length >= 12 },
      { key: 'upper', label: '1 letra maiúscula', ok: /[A-Z]/.test(password) },
      { key: 'lower', label: '1 letra minúscula', ok: /[a-z]/.test(password) },
      { key: 'number', label: '1 número', ok: /[0-9]/.test(password) },
      { key: 'special', label: '1 caractere especial (!@#$%...)', ok: SPECIAL_CHAR_REGEX.test(password) },
    ],
    [password]
  )

  const isPasswordStrong = passwordChecks.every((c) => c.ok)

  if (!isOpen) return null

  const resetForm = () => {
    setName('')
    setEmail('')
    setPhone('')
    setRole('user')
    setPassword('')
    setShowPassword(false)
  }

  const handleClose = () => {
    if (loading) return
    resetForm()
    onClose()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      showToast('O nome do usuário é obrigatório.')
      return
    }
    if (!email.trim()) {
      showToast('O e-mail do usuário é obrigatório.')
      return
    }
    if (!isPasswordStrong) {
      showToast('A senha não atende a todos os requisitos de segurança.')
      return
    }

    try {
      setLoading(true)
      const created = await createUser({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        password,
        role,
      })
      showToast(`Usuário ${created.email} criado com sucesso!`)
      resetForm()
      onUserCreated(created)
      onClose()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao criar usuário.'
      showToast(msg)
    } finally {
      setLoading(false)
    }
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    boxSizing: 'border-box',
    padding: '0.65rem 0.85rem',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    fontSize: '0.9rem',
    color: '#0f172a',
    outline: 'none',
  }

  const labelStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: '0.4rem',
    fontSize: '0.825rem',
    fontWeight: 600,
    color: '#334155',
    marginBottom: '0.4rem',
  }

  return (
    <div
      data-testid="create-user-modal-backdrop"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.65)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '1.5rem',
      }}
    >
      <div
        data-testid="create-user-modal"
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '480px',
          maxHeight: '92vh',
          overflowY: 'auto',
          boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)',
          border: '1px solid #e2e8f0',
        }}
      >
        {/* Cabeçalho */}
        <div
          style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid #f1f5f9',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            backgroundColor: '#f8fafc',
          }}
        >
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              backgroundColor: '#e0f2fe',
              color: '#0284c7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <UserPlus size={20} />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
              Criar Usuário
            </h3>
            <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
              Cadastre uma conta ativa diretamente, sem envio de convite ou verificação por e-mail.
            </span>
          </div>
        </div>

        {/* Formulário */}
        <form onSubmit={handleSubmit} style={{ padding: '1.5rem' }}>
          {/* Nome */}
          <div style={{ marginBottom: '1rem' }}>
            <label style={labelStyle}>
              <UserIcon size={14} color="#64748b" />
              <span>Nome Completo *</span>
            </label>
            <input
              type="text"
              required
              data-testid="input-create-user-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: João da Silva"
              style={inputStyle}
            />
          </div>

          {/* E-mail */}
          <div style={{ marginBottom: '1rem' }}>
            <label style={labelStyle}>
              <Mail size={14} color="#64748b" />
              <span>Endereço de E-mail *</span>
            </label>
            <input
              type="email"
              required
              data-testid="input-create-user-email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="usuario@exemplo.com"
              style={inputStyle}
            />
          </div>

          {/* Telefone (Opcional) */}
          <div style={{ marginBottom: '1rem' }}>
            <label style={labelStyle}>
              <Phone size={14} color="#64748b" />
              <span>Telefone (opcional)</span>
            </label>
            <input
              type="tel"
              data-testid="input-create-user-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Ex: (11) 99999-9999"
              maxLength={50}
              style={inputStyle}
            />
          </div>

          {/* Função */}
          <div style={{ marginBottom: '1rem' }}>
            <label style={labelStyle}>
              <Shield size={14} color="#64748b" />
              <span>Função no Sistema *</span>
            </label>
            <select
              data-testid="select-create-user-role"
              value={role}
              onChange={(e) => setRole(e.target.value as 'admin' | 'user')}
              style={{ ...inputStyle, backgroundColor: '#ffffff', cursor: 'pointer' }}
            >
              <option value="user">Usuário (Padrão)</option>
              <option value="admin">Administrador (Admin)</option>
            </select>
          </div>

          {/* Senha */}
          <div style={{ marginBottom: '1.15rem' }}>
            <label style={labelStyle}>
              <Lock size={14} color="#64748b" />
              <span>Senha *</span>
            </label>
            <div style={{ position: 'relative' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                data-testid="input-create-user-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Crie uma senha forte (mín. 12 caracteres)"
                style={{ ...inputStyle, paddingRight: '2.5rem' }}
              />
              <button
                type="button"
                data-testid="btn-toggle-create-user-password"
                onClick={() => setShowPassword((prev) => !prev)}
                title={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                style={{
                  position: 'absolute',
                  right: '0.6rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: '#64748b',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  padding: '0.2rem',
                }}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            {/* Checklist de requisitos da senha */}
            <div
              data-testid="password-requirements-list"
              style={{
                marginTop: '0.6rem',
                padding: '0.65rem 0.75rem',
                borderRadius: '8px',
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '0.35rem 0.75rem',
              }}
            >
              {passwordChecks.map((rule) => (
                <div
                  key={rule.key}
                  data-testid={`password-rule-${rule.key}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.75rem',
                    fontWeight: 500,
                    color: rule.ok ? '#15803d' : '#64748b',
                  }}
                >
                  {rule.ok ? (
                    <Check size={13} color="#16a34a" />
                  ) : (
                    <X size={13} color="#94a3b8" />
                  )}
                  <span>{rule.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Botões de Ação (apenas 1 botão Cancelar + ação principal) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '0.75rem',
              paddingTop: '0.85rem',
              borderTop: '1px solid #f1f5f9',
            }}
          >
            <button
              type="button"
              data-testid="btn-cancel-create-user"
              onClick={handleClose}
              disabled={loading}
              style={{
                padding: '0.65rem 1.15rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#475569',
                fontSize: '0.875rem',
                fontWeight: 600,
                cursor: loading ? 'not-allowed' : 'pointer',
              }}
            >
              Cancelar
            </button>

            <button
              type="submit"
              data-testid="btn-submit-create-user"
              disabled={loading || !isPasswordStrong || !name.trim() || !email.trim()}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.65rem 1.35rem',
                borderRadius: '8px',
                border: 'none',
                backgroundColor:
                  loading || !isPasswordStrong || !name.trim() || !email.trim()
                    ? '#94a3b8'
                    : '#0284c7',
                color: '#ffffff',
                fontSize: '0.875rem',
                fontWeight: 600,
                cursor:
                  loading || !isPasswordStrong || !name.trim() || !email.trim()
                    ? 'not-allowed'
                    : 'pointer',
                boxShadow: '0 2px 4px rgba(2, 132, 199, 0.2)',
              }}
            >
              {loading ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Criando...</span>
                </>
              ) : (
                <span>Criar Usuário</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
