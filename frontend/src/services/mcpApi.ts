import type { CreateMcpTokenPayload, McpConnectionInfo, McpToken, McpTokenCreated } from '../types/mcp'
import { authHeaders, handleAuthResponse } from './apiHelpers'
import { getApiBaseUrl } from './apiConfig'

async function parseOrThrow<T>(res: Response, fallbackMessage: string): Promise<T> {
  handleAuthResponse(res)
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}))
    throw new Error(errorData.detail || fallbackMessage)
  }
  return res.json()
}

/** URL completa do servidor MCP (mesmo domínio da API backend). */
export function getMcpServerUrl(): string {
  return `${getApiBaseUrl()}/mcp`
}

export async function fetchMcpInfo(): Promise<McpConnectionInfo> {
  const res = await fetch(`${getApiBaseUrl()}/settings/mcp/info`, { headers: { ...authHeaders() } })
  return parseOrThrow(res, 'Erro ao carregar as informações do MCP.')
}

export async function fetchMcpTokens(): Promise<McpToken[]> {
  const res = await fetch(`${getApiBaseUrl()}/settings/mcp/tokens`, { headers: { ...authHeaders() } })
  return parseOrThrow(res, 'Erro ao carregar os tokens de acesso.')
}

export async function createMcpToken(payload: CreateMcpTokenPayload): Promise<McpTokenCreated> {
  const res = await fetch(`${getApiBaseUrl()}/settings/mcp/tokens`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(payload),
  })
  return parseOrThrow(res, 'Erro ao gerar o token de acesso.')
}

export async function revokeMcpToken(tokenId: string): Promise<McpToken> {
  const res = await fetch(`${getApiBaseUrl()}/settings/mcp/tokens/${tokenId}/revoke`, {
    method: 'POST',
    headers: { ...authHeaders() },
  })
  return parseOrThrow(res, 'Erro ao revogar o token.')
}
