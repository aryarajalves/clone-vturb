import React, { useState, useEffect, useCallback } from 'react'
import {
  AlertOctagon,
  RefreshCw,
  Trash2,
  Copy,
  Check,
  Search,
  ChevronLeft,
  ChevronRight,
  CheckSquare,
  Square,
} from 'lucide-react'
import type {
  HttpErrorItem,
  HttpErrorsSummary,
  HttpErrorStatusGroup,
} from '../../types/httpErrors'
import {
  fetchHttpErrorsApi,
  deleteHttpErrorApi,
  bulkDeleteHttpErrorsApi,
  clearAllHttpErrorsApi,
} from '../../services/httpErrorsApi'
import { DeleteConfirmModal } from '../DeleteConfirmModal'

interface HttpErrorsTabProps {
  showToast: (msg: string) => void
}

const getStatusBadge = (code: number) => {
  if (code >= 500) return { bg: '#fee2e2', color: '#dc2626', border: '#fecaca' }
  if (code === 429) return { bg: '#ffedd5', color: '#ea580c', border: '#fed7aa' }
  return { bg: '#fef3c7', color: '#b45309', border: '#fde68a' }
}

export const HttpErrorsTab: React.FC<HttpErrorsTabProps> = ({ showToast }) => {
  const [items, setItems] = useState<HttpErrorItem[]>([])
  const [summary, setSummary] = useState<HttpErrorsSummary>({
    total_all: 0,
    count_5xx: 0,
    count_429: 0,
    count_4xx: 0,
  })
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(20)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [statusGroup, setStatusGroup] = useState<HttpErrorStatusGroup>('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)

  // Seleção individual e global multi-página
  const [selectAllAcrossPages, setSelectAllAcrossPages] = useState(false)
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [excludedIds, setExcludedIds] = useState<number[]>([])

  const [errorToDelete, setErrorToDelete] = useState<HttpErrorItem | null>(null)
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)
  const [clearModalOpen, setClearModalOpen] = useState(false)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const clearSelection = () => {
    setSelectAllAcrossPages(false)
    setSelectedIds([])
    setExcludedIds([])
  }

  const loadErrors = useCallback(async () => {
    try {
      setLoading(true)
      const data = await fetchHttpErrorsApi({ page, limit, status_group: statusGroup, search })
      setItems(data.items)
      setTotal(data.total)
      setTotalPages(Math.max(1, data.total_pages))
      setSummary(data.summary)
      if (page > data.total_pages && data.total_pages >= 1) {
        setPage(data.total_pages)
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Erro ao carregar histórico de erros HTTP.')
    } finally {
      setLoading(false)
    }
  }, [page, limit, statusGroup, search, showToast])

  useEffect(() => {
    loadErrors()
  }, [loadErrors])

  useEffect(() => {
    clearSelection()
  }, [statusGroup, search])

  const effectiveTotal = Math.max(total, items.length)
  const selectedCount = selectAllAcrossPages
    ? Math.max(0, effectiveTotal - excludedIds.length)
    : selectedIds.length

  const allSelected =
    effectiveTotal > 0 &&
    ((selectAllAcrossPages && excludedIds.length === 0) ||
      (!selectAllAcrossPages && selectedIds.length >= effectiveTotal))

  const isRowSelected = (id: number) =>
    selectAllAcrossPages ? !excludedIds.includes(id) : selectedIds.includes(id)

  const handleToggleSelectAll = () => {
    if (allSelected) {
      clearSelection()
    } else if (effectiveTotal > 0) {
      setSelectAllAcrossPages(true)
      setSelectedIds([])
      setExcludedIds([])
    }
  }

  const handleToggleRow = (id: number) => {
    if (selectAllAcrossPages) {
      setExcludedIds((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      )
    } else {
      setSelectedIds((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      )
    }
  }

  const handleCopyErrors = async () => {
    if (items.length === 0) return
    const lines = [
      `=== ERROS HTTP CAPTURADOS (SmartVSL) ===`,
      `Total: ${summary.total_all} | 5xx: ${summary.count_5xx} | 429: ${summary.count_429} | 4xx: ${summary.count_4xx}`,
      '',
      ...items.map(
        (e, i) =>
          `${i + 1}. [${e.created_at_brt || '—'} BRT] HTTP ${e.status_code} · ${e.method} ${e.path}${e.query_string ? `?${e.query_string}` : ''} | IP: ${e.client_ip || '—'} | ${e.duration_ms}ms\n   Detalhe: ${e.detail || '—'}`
      ),
    ]
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setCopied(true)
      showToast('Erros HTTP copiados para a área de transferência!')
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      showToast('Não foi possível copiar os erros HTTP.')
    }
  }

  const handleConfirmDeleteSingle = async () => {
    if (!errorToDelete) return
    try {
      setDeleteLoading(true)
      await deleteHttpErrorApi(errorToDelete.id)
      showToast(`Erro HTTP #${errorToDelete.id} removido.`)
      setErrorToDelete(null)
      await loadErrors()
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Erro ao remover registro.')
    } finally {
      setDeleteLoading(false)
    }
  }

  const handleConfirmBulkDelete = async () => {
    if (selectedCount === 0) return
    try {
      setDeleteLoading(true)
      const res = selectAllAcrossPages
        ? await bulkDeleteHttpErrorsApi({ select_all: true, excluded_ids: excludedIds, status_group: statusGroup, search: search.trim() || undefined })
        : await bulkDeleteHttpErrorsApi({ ids: selectedIds })
      showToast(res.detail)
      setBulkDeleteOpen(false)
      clearSelection()
      await loadErrors()
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Erro ao excluir registros em massa.')
    } finally {
      setDeleteLoading(false)
    }
  }

  const handleConfirmClearAll = async () => {
    try {
      setDeleteLoading(true)
      const res = await clearAllHttpErrorsApi()
      showToast(res.detail)
      setClearModalOpen(false)
      clearSelection()
      setPage(1)
      await loadErrors()
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Erro ao limpar registros.')
    } finally {
      setDeleteLoading(false)
    }
  }

  const startItem = total === 0 ? 0 : (page - 1) * limit + 1
  const endItem = total === 0 ? 0 : Math.min(page * limit, total)
  const summaryCardStyle: React.CSSProperties = { backgroundColor: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0', padding: '1.1rem 1.3rem', boxShadow: '0 1px 2px rgba(0,0,0,0.03)' }

  return (
    <div data-testid="http-errors-tab" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Cards de Resumo */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1rem' }}>
        <div style={summaryCardStyle}>
          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Total de Erros Capturados</span>
          <div data-testid="http-errors-total" style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a', marginTop: '0.3rem' }}>
            {summary.total_all}
          </div>
        </div>
        <div style={summaryCardStyle}>
          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Erros 5xx (Servidor)</span>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#dc2626', marginTop: '0.3rem' }}>{summary.count_5xx}</div>
        </div>
        <div style={summaryCardStyle}>
          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Rate Limit (HTTP 429)</span>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#ea580c', marginTop: '0.3rem' }}>{summary.count_429}</div>
        </div>
        <div style={summaryCardStyle}>
          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Erros 4xx (Cliente)</span>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#b45309', marginTop: '0.3rem' }}>{summary.count_4xx}</div>
        </div>
      </div>

      {/* Barra de Seleção em Massa (Multi-Página) */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            data-testid="btn-select-all-http-errors"
            data-audit-ignore="true"
            onClick={handleToggleSelectAll}
            disabled={effectiveTotal === 0}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', padding: '0.48rem 0.85rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#334155', fontSize: '0.84rem', fontWeight: 600, cursor: effectiveTotal === 0 ? 'not-allowed' : 'pointer' }}
          >
            {allSelected ? <CheckSquare size={16} color="#0284c7" /> : <Square size={16} color="#64748b" />}
            <span>{allSelected ? 'Desmarcar Todos' : 'Selecionar Todos'}</span>
          </button>

          {selectedCount > 0 && (
            <div
              data-testid="bulk-actions-http-errors-bar"
              style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', padding: '0.32rem 0.75rem', borderRadius: '8px', backgroundColor: '#fef2f2', border: '1px solid #fee2e2' }}
            >
              <span data-testid="bulk-http-errors-count" style={{ fontSize: '0.84rem', fontWeight: 600, color: '#dc2626' }}>
                {selectedCount} {selectedCount === 1 ? 'erro selecionado' : 'erros selecionados'}
              </span>
              <button
                type="button"
                data-testid="btn-bulk-delete-http-errors"
                data-audit-ignore="true"
                onClick={() => setBulkDeleteOpen(true)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.4rem 0.8rem', borderRadius: '6px', border: 'none', backgroundColor: '#ef4444', color: '#ffffff', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' }}
              >
                <Trash2 size={14} />
                <span>Excluir</span>
              </button>
            </div>
          )}
        </div>

        <span style={{ fontSize: '0.85rem', color: '#64748b' }}>
          {total} {total === 1 ? 'erro registrado' : 'erros registrados'}
        </span>
      </div>

      {/* Card Principal */}
      <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)', overflow: 'hidden' }}>
        {/* Barra de Filtros e Ações */}
        <div style={{ padding: '1rem 1.35rem', borderBottom: '1px solid #e2e8f0', backgroundColor: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search size={15} color="#64748b" style={{ position: 'absolute', left: '0.65rem' }} />
              <input
                type="text"
                data-testid="input-http-errors-search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                placeholder="Buscar rota, mensagem ou IP..."
                style={{ padding: '0.45rem 0.75rem 0.45rem 2rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.84rem', color: '#0f172a', backgroundColor: '#ffffff', width: '230px', outline: 'none' }}
              />
            </div>

            <select
              data-testid="select-http-errors-group"
              value={statusGroup}
              onChange={(e) => {
                setStatusGroup(e.target.value as HttpErrorStatusGroup)
                setPage(1)
              }}
              style={{ padding: '0.45rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#334155', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}
            >
              <option value="all">Todos os status</option>
              <option value="5xx">Erros 5xx (Servidor)</option>
              <option value="429">Rate Limit (429)</option>
              <option value="404">Não Encontrado (404)</option>
              <option value="4xx">Todos 4xx (Cliente)</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              data-testid="btn-copy-http-errors"
              data-audit-ignore="true"
              onClick={handleCopyErrors}
              disabled={items.length === 0}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.45rem 0.85rem', borderRadius: '8px', border: copied ? '1px solid #86efac' : '1px solid #bae6fd', backgroundColor: copied ? '#dcfce7' : '#f0f9ff', color: copied ? '#15803d' : '#0284c7', fontSize: '0.82rem', fontWeight: 600, cursor: items.length === 0 ? 'not-allowed' : 'pointer' }}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>{copied ? 'Copiado!' : 'Copiar Erros'}</span>
            </button>

            <button
              type="button"
              data-testid="btn-refresh-http-errors"
              data-audit-ignore="true"
              onClick={loadErrors}
              disabled={loading}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.45rem 0.8rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#334155', fontSize: '0.82rem', fontWeight: 600, cursor: loading ? 'not-allowed' : 'pointer' }}
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              <span>Atualizar</span>
            </button>

            <button
              type="button"
              data-testid="btn-clear-http-errors"
              data-audit-ignore="true"
              onClick={() => setClearModalOpen(true)}
              disabled={summary.total_all === 0}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.45rem 0.8rem', borderRadius: '8px', border: '1px solid #fecaca', backgroundColor: '#fef2f2', color: summary.total_all === 0 ? '#fca5a5' : '#ef4444', fontSize: '0.82rem', fontWeight: 600, cursor: summary.total_all === 0 ? 'not-allowed' : 'pointer' }}
            >
              <Trash2 size={14} />
              <span>Limpar Erros</span>
            </button>
          </div>
        </div>

        {/* Tabela */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                <th style={{ padding: '0.8rem 1rem', width: '36px' }}></th>
                <th style={{ padding: '0.8rem 1rem', fontSize: '0.76rem', color: '#64748b', textTransform: 'uppercase' }}>Data / Horário (BRT)</th>
                <th style={{ padding: '0.8rem 1rem', fontSize: '0.76rem', color: '#64748b', textTransform: 'uppercase' }}>Status</th>
                <th style={{ padding: '0.8rem 1rem', fontSize: '0.76rem', color: '#64748b', textTransform: 'uppercase' }}>Rota</th>
                <th style={{ padding: '0.8rem 1rem', fontSize: '0.76rem', color: '#64748b', textTransform: 'uppercase' }}>Mensagem / Detalhe</th>
                <th style={{ padding: '0.8rem 1rem', fontSize: '0.76rem', color: '#64748b', textTransform: 'uppercase' }}>IP / Tempo</th>
                <th style={{ padding: '0.8rem 1rem', fontSize: '0.76rem', color: '#64748b', textTransform: 'uppercase', textAlign: 'right' }}>Ação</th>
              </tr>
            </thead>
            <tbody>
              {loading && items.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>Carregando erros HTTP...</td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: '2.5rem', textAlign: 'center', color: '#16a34a', fontWeight: 600 }}>
                    <AlertOctagon size={18} style={{ verticalAlign: 'middle', marginRight: '0.4rem' }} />
                    Nenhum erro HTTP registrado para o filtro atual!
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const badge = getStatusBadge(item.status_code)
                  const checked = isRowSelected(item.id)
                  return (
                    <tr
                      key={item.id}
                      data-testid={`http-error-row-${item.id}`}
                      style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: checked ? '#f0f9ff' : 'transparent' }}
                    >
                      <td style={{ padding: '0.8rem 1rem' }}>
                        <button
                          type="button"
                          data-testid={`checkbox-http-error-${item.id}`}
                          data-audit-ignore="true"
                          onClick={() => handleToggleRow(item.id)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                        >
                          {checked ? <CheckSquare size={17} color="#0284c7" /> : <Square size={17} color="#94a3b8" />}
                        </button>
                      </td>
                      <td style={{ padding: '0.8rem 1rem', fontSize: '0.82rem', color: '#334155', whiteSpace: 'nowrap', fontWeight: 600 }}>
                        {item.created_at_brt || '—'}
                      </td>
                      <td style={{ padding: '0.8rem 1rem' }}>
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '0.18rem 0.55rem', borderRadius: '999px', backgroundColor: badge.bg, color: badge.color, border: `1px solid ${badge.border}` }}>
                          HTTP {item.status_code}
                        </span>
                      </td>
                      <td style={{ padding: '0.8rem 1rem', fontSize: '0.82rem', color: '#0f172a', fontFamily: 'ui-monospace, monospace' }}>
                        <strong>{item.method}</strong> {item.path}
                        {item.query_string ? <span style={{ color: '#64748b' }}>?{item.query_string}</span> : null}
                      </td>
                      <td style={{ padding: '0.8rem 1rem', fontSize: '0.82rem', color: '#475569', maxWidth: '340px', wordBreak: 'break-word' }}>
                        {item.detail || '—'}
                      </td>
                      <td style={{ padding: '0.8rem 1rem', fontSize: '0.78rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                        <div>{item.client_ip || '—'}</div>
                        <div>{item.duration_ms.toFixed(1)} ms</div>
                      </td>
                      <td style={{ padding: '0.8rem 1rem', textAlign: 'right' }}>
                        <button
                          type="button"
                          data-testid={`btn-delete-http-error-${item.id}`}
                          data-audit-ignore="true"
                          onClick={() => setErrorToDelete(item)}
                          title="Excluir registro"
                          style={{ padding: '0.4rem', borderRadius: '8px', border: '1px solid #fecaca', backgroundColor: '#fef2f2', color: '#ef4444', cursor: 'pointer', display: 'inline-flex' }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Paginação Sempre Visível */}
        <div style={{ padding: '0.85rem 1.35rem', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', fontSize: '0.83rem', color: '#64748b' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
            <span>
              {total === 0 ? '0 registros · Página 1 de 1' : `Mostrando ${startItem}–${endItem} de ${total} · Página ${page} de ${totalPages}`}
            </span>
            <select
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value))
                setPage(1)
              }}
              style={{ padding: '0.25rem 0.45rem', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#334155', fontSize: '0.8rem', fontWeight: 600 }}
            >
              <option value={10}>10 / pág</option>
              <option value={20}>20 / pág</option>
              <option value={50}>50 / pág</option>
            </select>
          </div>
          <div style={{ display: 'flex', gap: '0.45rem' }}>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', padding: '0.35rem 0.7rem', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: page <= 1 ? '#94a3b8' : '#334155', cursor: page <= 1 ? 'not-allowed' : 'pointer' }}
            >
              <ChevronLeft size={14} />
              <span>Anterior</span>
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', padding: '0.35rem 0.7rem', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: page >= totalPages ? '#94a3b8' : '#334155', cursor: page >= totalPages ? 'not-allowed' : 'pointer' }}
            >
              <span>Próxima</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Modais de Confirmação */}
      <DeleteConfirmModal isOpen={!!errorToDelete} title="Excluir Erro HTTP" description={`Deseja remover o registro de erro HTTP ${errorToDelete?.status_code} (${errorToDelete?.path})?`} loading={deleteLoading} onConfirm={handleConfirmDeleteSingle} onCancel={() => setErrorToDelete(null)} />
      <DeleteConfirmModal isOpen={bulkDeleteOpen} title="Excluir Erros Selecionados" itemCount={selectedCount} description={`Tem certeza que deseja excluir os ${selectedCount} erros HTTP selecionados?`} loading={deleteLoading} onConfirm={handleConfirmBulkDelete} onCancel={() => setBulkDeleteOpen(false)} />
      <DeleteConfirmModal isOpen={clearModalOpen} title="Limpar Histórico de Erros HTTP" description={`Tem certeza que deseja apagar todos os ${summary.total_all} registros de erros HTTP capturados?`} loading={deleteLoading} onConfirm={handleConfirmClearAll} onCancel={() => setClearModalOpen(false)} />
    </div>
  )
}
