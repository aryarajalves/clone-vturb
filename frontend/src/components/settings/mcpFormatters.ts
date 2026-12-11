import type { McpTokenStatus } from '../../types/mcp'

export const EXPIRATION_OPTIONS: { value: string; label: string; days: number | null }[] = [
  { value: '7', label: '7 dias', days: 7 },
  { value: '30', label: '30 dias', days: 30 },
  { value: '90', label: '90 dias', days: 90 },
  { value: '365', label: '1 ano', days: 365 },
  { value: 'never', label: 'Sem expiração (até revogar)', days: null },
]

export function formatDateTimeBR(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  const formatted = date.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
  return formatted.replace(',', ' às')
}

export const STATUS_META: Record<McpTokenStatus, { label: string; color: string; background: string }> = {
  active: { label: 'Ativo', color: '#047857', background: '#d1fae5' },
  expired: { label: 'Expirado', color: '#b45309', background: '#fef3c7' },
  revoked: { label: 'Revogado', color: '#b91c1c', background: '#fee2e2' },
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
