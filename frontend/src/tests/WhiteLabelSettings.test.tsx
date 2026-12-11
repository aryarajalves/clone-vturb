import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { WhiteLabelProvider } from '../contexts/WhiteLabelContext'
import { SettingsView } from '../components/settings/SettingsView'
import { Topbar } from '../components/Topbar'
import { LoginView } from '../components/auth/LoginView'
import type { User } from '../types/auth'

const mockSuperAdmin: User = {
  id: 'sa-1',
  email: 'super@empresa.com',
  name: 'Super Admin',
  role: 'super_admin',
  is_super_admin: true,
  created_at: '2026-01-01T00:00:00Z',
}

const mockAdmin: User = {
  id: 'adm-1',
  email: 'admin@empresa.com',
  name: 'Admin',
  role: 'admin',
  is_super_admin: false,
  created_at: '2026-01-01T00:00:00Z',
}

describe('White Label - Configuração, Abas e Aplicação na Marca', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('Super Admin vê abas MCP & Tokens e White Label; Admin comum vê apenas White Label', async () => {
    global.fetch = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/settings/white-label')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ brand_name: 'Smart VSL', logo_icon_url: null, login_image_url: null }),
        })
      }
      if (url.includes('/settings/mcp/info')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ mcp_path: '/mcp', transport: 'Streamable HTTP', scopes: [], public_app_url_configured: true }),
        })
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) })
    })

    const { rerender } = render(
      <WhiteLabelProvider>
        <SettingsView showToast={vi.fn()} user={mockSuperAdmin} />
      </WhiteLabelProvider>
    )

    expect(screen.getByTestId('settings-tab-mcp')).toBeInTheDocument()
    expect(screen.getByTestId('settings-tab-whitelabel')).toBeInTheDocument()

    // Alterna para aba White Label
    fireEvent.click(screen.getByTestId('settings-tab-whitelabel'))
    expect(screen.getByTestId('white-label-tab')).toBeInTheDocument()

    // Re-renderiza como Admin comum -> não vê aba MCP, cai direto no White Label
    rerender(
      <WhiteLabelProvider>
        <SettingsView showToast={vi.fn()} user={mockAdmin} />
      </WhiteLabelProvider>
    )
    expect(screen.queryByTestId('settings-tab-mcp')).not.toBeInTheDocument()
    expect(screen.getByTestId('settings-tab-whitelabel')).toBeInTheDocument()
    expect(screen.getByTestId('white-label-tab')).toBeInTheDocument()
  })

  it('salva novo nome, ícone e imagem de login no White Label e reflete no Topbar e LoginView', async () => {
    const showToast = vi.fn()
    global.fetch = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/settings/white-label') && (!init || init.method === 'GET')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              brand_name: 'Player Cliente X',
              logo_icon_url: 'https://cdn.cliente.com/icon.png',
              login_image_url: 'https://cdn.cliente.com/login.jpg',
            }),
        })
      }
      if (url.includes('/settings/white-label') && init?.method === 'PUT') {
        const body = JSON.parse(String(init.body))
        return Promise.resolve({ ok: true, json: () => Promise.resolve(body) })
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) })
    })

    render(
      <WhiteLabelProvider>
        <Topbar user={mockAdmin} onOpenImport={vi.fn()} />
        <LoginView onLoginSuccess={vi.fn()} />
        <SettingsView showToast={showToast} user={mockAdmin} />
      </WhiteLabelProvider>
    )

    await waitFor(() => {
      expect(screen.getByTestId('vturb-logo-text')).toHaveTextContent('Player Cliente X')
      expect(screen.getByTestId('topbar-custom-logo')).toHaveAttribute('src', 'https://cdn.cliente.com/icon.png')
      expect(screen.getByTestId('login-hero-artwork')).toHaveAttribute('src', 'https://cdn.cliente.com/login.jpg')
      expect(screen.getByTestId('wl-brand-name-input')).toHaveValue('Player Cliente X')
    })

    // Altera nome e salva
    fireEvent.change(screen.getByTestId('wl-brand-name-input'), { target: { value: 'Nova Marca VSL' } })
    fireEvent.click(screen.getByTestId('wl-save-btn'))

    await waitFor(() => {
      expect(showToast).toHaveBeenCalledWith('Configurações de White Label salvas com sucesso!')
      expect(screen.getByTestId('vturb-logo-text')).toHaveTextContent('Nova Marca VSL')
    })
  })
})
