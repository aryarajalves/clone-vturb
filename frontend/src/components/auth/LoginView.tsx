import React, { useState } from 'react'
import { Play, Mail, Lock, Eye, EyeOff, LogIn, ShieldCheck, Zap, BarChart3 } from 'lucide-react'
import { loginApi } from '../../services/api'
import type { User } from '../../types/auth'
import { useWhiteLabel } from '../../contexts/WhiteLabelContext'
import { resolveWhiteLabelAssetUrl } from '../../services/whiteLabelApi'

interface LoginViewProps {
  onLoginSuccess: (user: User) => void
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const { settings: whiteLabel } = useWhiteLabel()
  const brandName = whiteLabel.brand_name || 'Smart VSL'
  const customLogoUrl = resolveWhiteLabelAssetUrl(whiteLabel.logo_icon_url)
  const loginHeroUrl = resolveWhiteLabelAssetUrl(whiteLabel.login_image_url, '/login-hero-3d.jpg') || '/login-hero-3d.jpg'

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password.trim()) {
      setErrorMessage('Por favor, preencha o e-mail e a senha.')
      return
    }

    setIsLoading(true)
    setErrorMessage(null)

    try {
      const response = await loginApi({
        email: email.trim(),
        password: password.trim(),
      })
      onLoginSuccess(response.user)
    } catch (err: unknown) {
      if (err instanceof Error) {
        setErrorMessage(err.message)
      } else {
        setErrorMessage('Erro ao realizar login. Verifique suas credenciais.')
      }
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div
      data-testid="login-view-container"
      style={{
        display: 'flex',
        width: '100vw',
        height: '100vh',
        overflow: 'hidden',
        backgroundColor: '#f8fafc',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      {/* Coluna Esquerda: Formulário de Login */}
      <div
        data-testid="login-form-column"
        style={{
          flex: '1',
          maxWidth: '520px',
          minWidth: '380px',
          backgroundColor: '#ffffff',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: '3rem 3.5rem',
          boxShadow: '4px 0 24px rgba(0, 0, 0, 0.04)',
          zIndex: 10,
        }}
      >
        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '2.5rem' }}>
          {customLogoUrl ? (
            <img
              src={customLogoUrl}
              alt={brandName}
              data-testid="login-custom-logo"
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                objectFit: 'cover',
                boxShadow: '0 4px 12px rgba(15, 23, 42, 0.14)',
              }}
            />
          ) : (
            <div
              data-testid="login-default-logo"
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #ef4444, #dc2626)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 12px rgba(239, 68, 68, 0.35)',
              }}
            >
              <Play size={20} color="#ffffff" fill="#ffffff" style={{ marginLeft: '2px' }} />
            </div>
          )}
          <span
            data-testid="login-brand-name"
            style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.5px' }}
          >
            {brandName}
          </span>
        </div>

        {/* Título e Subtítulo */}
        <div style={{ marginBottom: '2rem' }}>
          <h1
            data-testid="login-heading"
            style={{ fontSize: '1.75rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.5rem', letterSpacing: '-0.5px' }}
          >
            Bem-vindo de volta
          </h1>
          <p style={{ fontSize: '0.925rem', color: '#64748b', lineHeight: '1.5' }}>
            Acesse o painel para gerenciar seus vídeos, métricas e automações de alta conversão.
          </p>
        </div>

        {/* Mensagem de Erro */}
        {errorMessage && (
          <div
            data-testid="login-error-message"
            style={{
              padding: '0.85rem 1rem',
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: '8px',
              color: '#dc2626',
              fontSize: '0.875rem',
              marginBottom: '1.5rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Formulário */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div>
            <label
              htmlFor="login-email"
              style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: '#334155', marginBottom: '0.4rem' }}
            >
              E-mail
            </label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Mail
                size={18}
                color="#94a3b8"
                style={{ position: 'absolute', left: '12px', pointerEvents: 'none' }}
              />
              <input
                id="login-email"
                data-testid="login-email-input"
                type="email"
                placeholder="seu-email@exemplo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isLoading}
                style={{
                  width: '100%',
                  padding: '0.75rem 0.75rem 0.75rem 2.5rem',
                  fontSize: '0.95rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#0f172a',
                  outline: 'none',
                  transition: 'border-color 0.2s',
                  boxSizing: 'border-box',
                }}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, color: '#334155', marginBottom: '0.4rem' }}
            >
              Senha
            </label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Lock
                size={18}
                color="#94a3b8"
                style={{ position: 'absolute', left: '12px', pointerEvents: 'none' }}
              />
              <input
                id="login-password"
                data-testid="login-password-input"
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isLoading}
                style={{
                  width: '100%',
                  padding: '0.75rem 2.75rem 0.75rem 2.5rem',
                  fontSize: '0.95rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#0f172a',
                  outline: 'none',
                  transition: 'border-color 0.2s',
                  boxSizing: 'border-box',
                }}
              />
              <button
                type="button"
                data-testid="toggle-password-visibility"
                onClick={() => setShowPassword(!showPassword)}
                style={{
                  position: 'absolute',
                  right: '12px',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: 0,
                  display: 'flex',
                  alignItems: 'center',
                  color: '#94a3b8',
                }}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            data-testid="login-submit-btn"
            disabled={isLoading}
            style={{
              marginTop: '0.5rem',
              padding: '0.85rem 1.25rem',
              backgroundColor: isLoading ? '#f87171' : '#ef4444',
              color: '#ffffff',
              fontSize: '1rem',
              fontWeight: 600,
              borderRadius: '8px',
              border: 'none',
              cursor: isLoading ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              boxShadow: '0 4px 12px rgba(239, 68, 68, 0.3)',
              transition: 'background-color 0.2s, transform 0.1s',
            }}
          >
            {isLoading ? (
              <span>Autenticando...</span>
            ) : (
              <>
                <LogIn size={18} />
                <span>Entrar no Painel</span>
              </>
            )}
          </button>
        </form>
      </div>

      {/* Coluna Direita: Imagem e Showcase Visual */}
      <div
        data-testid="login-image-column"
        style={{
          flex: '1.4',
          position: 'relative',
          background: 'linear-gradient(145deg, #f8fafc 0%, #eef2f7 55%, #e8eef5 100%)',
          borderLeft: '1px solid #e2e8f0',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'flex-end',
          padding: '2.5rem',
          overflow: 'hidden',
        }}
      >
        {/* Arte 3D Editorial Clara ou Imagem White Label customizada */}
        <img
          src={loginHeroUrl}
          alt={`${brandName} — Player de VSL com alta retenção e conversão`}
          data-testid="login-hero-artwork"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'center',
            pointerEvents: 'none',
            userSelect: 'none',
          }}
        />

        {/* Gradiente sutil na base para leitura dos badges */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(180deg, rgba(248, 250, 252, 0) 62%, rgba(241, 245, 249, 0.88) 100%)',
            pointerEvents: 'none',
          }}
        />

        {/* Barra discreta em vidro fosco com recursos-chave */}
        <div
          style={{
            position: 'relative',
            zIndex: 5,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.65rem',
            padding: '0.75rem 1.25rem',
            borderRadius: '999px',
            backgroundColor: 'rgba(255, 255, 255, 0.78)',
            backdropFilter: 'blur(12px)',
            border: '1px solid rgba(226, 232, 240, 0.95)',
            boxShadow: '0 10px 30px rgba(15, 23, 42, 0.08)',
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.8rem',
              fontWeight: 600,
              color: '#0f172a',
            }}
          >
            <Zap size={15} color="#ef4444" />
            Smart Autoplay
          </span>
          <span style={{ color: '#cbd5e1' }}>•</span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.8rem',
              fontWeight: 600,
              color: '#0f172a',
            }}
          >
            <BarChart3 size={15} color="#0284c7" />
            Retenção Real
          </span>
          <span style={{ color: '#cbd5e1' }}>•</span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.8rem',
              fontWeight: 600,
              color: '#0f172a',
            }}
          >
            <ShieldCheck size={15} color="#10b981" />
            Anti-Download
          </span>
        </div>
      </div>
    </div>
  )
}
