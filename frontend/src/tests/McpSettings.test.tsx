import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { SettingsView } from '../components/settings'
import { Sidebar } from '../components/Sidebar'
import * as mcpApi from '../services/mcpApi'
import type { McpConnectionInfo, McpToken } from '../types/mcp'
import type { User } from '../types/auth'

vi.mock('../services/mcpApi', () => ({
  getMcpServerUrl: vi.fn(() => 'https://api.exemplo.com/mcp'),
  fetchMcpInfo: vi.fn(),
  fetchMcpTokens: vi.fn(),
  createMcpToken: vi.fn(),
  revokeMcpToken: vi.fn(),
}))

const info: McpConnectionInfo = {
  mcp_path: '/mcp',
  transport: 'streamable-http',
  auth_header: 'Authorization',
  auth_scheme: 'Bearer',
  public_app_url_configured: false,
  scopes: [
    { key: 'videos:read', label: 'Ler vídeos', description: 'Listar e ver vídeos.' },
    { key: 'metrics:read', label: 'Ler métricas', description: 'Ver métricas.' },
    { key: 'users:invite', label: 'Convidar usuários', description: 'Criar convites.' },
  ],
}

const activeToken: McpToken = {
  id: 'tok-1',
  name: 'OpenBot',
  token_prefix: 'svsl_abc123',
  scopes: ['videos:read'],
  status: 'active',
  expires_at: null,
  last_used_at: null,
  revoked_at: null,
  created_at: '2026-12-05T12:00:00Z',
}

const baseUser = { id: 'u1', email: 'a@b.com', created_at: '2026-01-01T00:00:00Z' }
const superAdmin: User = { ...baseUser, role: 'super_admin', is_super_admin: true }
const admin: User = { ...baseUser, role: 'admin', is_super_admin: false }

describe('Sidebar - botão Configuração', () => {
  it('aparece para o Super Admin logo abaixo da Central de Ajuda', () => {
    const onSelect = vi.fn()
    render(<Sidebar user={superAdmin} onSelectTab={onSelect} />)
    const help = screen.getByTestId('nav-central-ajuda')
    const settings = screen.getByTestId('nav-configuracao')
    expect(help.nextElementSibling).toBe(settings)
    fireEvent.click(settings)
    expect(onSelect).toHaveBeenCalledWith('settings')
  })

  it('aparece para admin comum (acesso à aba White Label) e não aparece para usuário comum', () => {
    const normalUser: User = { ...baseUser, role: 'user', is_super_admin: false }
    const { rerender } = render(<Sidebar user={admin} />)
    expect(screen.getByTestId('nav-configuracao')).toBeInTheDocument()

    rerender(<Sidebar user={normalUser} />)
    expect(screen.queryByTestId('nav-configuracao')).toBeNull()
  })
})

describe('SettingsView (MCP)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(mcpApi.fetchMcpInfo).mockResolvedValue(info)
    vi.mocked(mcpApi.fetchMcpTokens).mockResolvedValue([activeToken])
  })

  it('mostra os dados de conexão e a lista de tokens', async () => {
    render(<SettingsView showToast={vi.fn()} />)
    expect(screen.queryByTestId('mcp-field-name')).toBeNull()
    expect(screen.getByTestId('mcp-field-url').textContent).toBe('https://api.exemplo.com/mcp')
    expect(screen.getByTestId('mcp-field-header-key').textContent).toBe('Authorization')
    expect(await screen.findByTestId('mcp-token-row-tok-1')).toBeTruthy()
    expect(screen.getByTestId('mcp-token-status-tok-1').textContent).toBe('Ativo')
    expect(screen.getByTestId('mcp-public-url-warning')).toBeTruthy()
  })

  it('gera um token e mostra o valor uma única vez', async () => {
    const showToast = vi.fn()
    vi.mocked(mcpApi.createMcpToken).mockResolvedValue({
      ...activeToken,
      id: 'tok-2',
      name: 'Bot novo',
      scopes: ['videos:read', 'users:invite'],
      token: 'svsl_SEGREDO',
    })
    render(<SettingsView showToast={showToast} />)
    await screen.findByTestId('mcp-token-row-tok-1')

    fireEvent.click(screen.getByTestId('mcp-open-create'))
    fireEvent.change(screen.getByTestId('mcp-token-name'), { target: { value: 'Bot novo' } })
    fireEvent.change(screen.getByTestId('mcp-token-expiration'), { target: { value: 'never' } })
    fireEvent.click(screen.getByTestId('mcp-scope-users:invite').querySelector('input')!)
    fireEvent.click(screen.getByTestId('mcp-create-submit'))

    await waitFor(() =>
      expect(mcpApi.createMcpToken).toHaveBeenCalledWith({
        name: 'Bot novo',
        scopes: ['videos:read', 'metrics:read', 'users:invite'],
        expires_in_days: null,
      }),
    )
    expect((await screen.findByTestId('mcp-created-token-value')).textContent).toContain('Bearer svsl_SEGREDO')
    expect(screen.getByTestId('mcp-token-row-tok-2')).toBeTruthy()
    expect(showToast).toHaveBeenCalledWith('Token "Bot novo" gerado com sucesso.')

    fireEvent.click(screen.getByTestId('mcp-created-done'))
    expect(screen.queryByText(/svsl_SEGREDO/)).toBeNull()
  })

  it('não envia o formulário sem escopos', async () => {
    render(<SettingsView showToast={vi.fn()} />)
    await screen.findByTestId('mcp-token-row-tok-1')
    fireEvent.click(screen.getByTestId('mcp-open-create'))
    fireEvent.click(screen.getByTestId('mcp-scope-videos:read').querySelector('input')!)
    fireEvent.click(screen.getByTestId('mcp-scope-metrics:read').querySelector('input')!)
    fireEvent.click(screen.getByTestId('mcp-create-submit'))
    expect((await screen.findByTestId('mcp-create-error')).textContent).toContain('pelo menos um escopo')
    expect(mcpApi.createMcpToken).not.toHaveBeenCalled()
  })

  it('revoga um token após confirmação', async () => {
    vi.mocked(mcpApi.revokeMcpToken).mockResolvedValue({ ...activeToken, status: 'revoked', revoked_at: '2026-12-05T13:00:00Z' })
    render(<SettingsView showToast={vi.fn()} />)
    fireEvent.click(await screen.findByTestId('mcp-token-revoke-tok-1'))
    fireEvent.click(screen.getByTestId('mcp-revoke-confirm'))
    await waitFor(() => expect(screen.getByTestId('mcp-token-status-tok-1').textContent).toBe('Revogado'))
    expect(mcpApi.revokeMcpToken).toHaveBeenCalledWith('tok-1')
    expect(screen.queryByTestId('mcp-token-revoke-tok-1')).toBeNull()
  })

  it('mostra estado vazio sem tokens', async () => {
    vi.mocked(mcpApi.fetchMcpTokens).mockResolvedValue([])
    render(<SettingsView showToast={vi.fn()} />)
    expect(await screen.findByTestId('mcp-tokens-empty')).toBeTruthy()
  })
})
