export type McpScopeKey =
  | 'videos:read'
  | 'videos:write'
  | 'videos:delete'
  | 'metrics:read'
  | 'leads:read'
  | 'users:read'
  | 'users:invite'

export interface McpScopeItem {
  key: McpScopeKey
  label: string
  description: string
}

export interface McpConnectionInfo {
  mcp_path: string
  transport: string
  auth_header: string
  auth_scheme: string
  public_app_url_configured: boolean
  scopes: McpScopeItem[]
}

export type McpTokenStatus = 'active' | 'expired' | 'revoked'

export interface McpToken {
  id: string
  name: string
  token_prefix: string
  scopes: McpScopeKey[]
  status: McpTokenStatus
  expires_at: string | null
  last_used_at: string | null
  revoked_at: string | null
  created_at: string | null
}

export interface McpTokenCreated extends McpToken {
  token: string
}

export interface CreateMcpTokenPayload {
  name: string
  scopes: McpScopeKey[]
  expires_in_days: number | null
}
