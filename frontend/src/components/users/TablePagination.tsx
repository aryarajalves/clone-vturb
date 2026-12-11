import React from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

interface TablePaginationProps {
  prefix: 'users' | 'invites'
  page: number
  limit: number
  total: number
  totalPages: number
  onPageChange: (page: number) => void
  onLimitChange: (limit: number) => void
  limitOptions?: number[]
}

const DEFAULT_LIMIT_OPTIONS = [10, 20, 50]

export const TablePagination: React.FC<TablePaginationProps> = ({
  prefix,
  page,
  limit,
  total,
  totalPages,
  onPageChange,
  onLimitChange,
  limitOptions = DEFAULT_LIMIT_OPTIONS,
}) => {
  const safeTotalPages = Math.max(1, totalPages)
  const safePage = Math.min(Math.max(1, page), safeTotalPages)
  const startItem = total === 0 ? 0 : (safePage - 1) * limit + 1
  const endItem = total === 0 ? 0 : Math.min(safePage * limit, total)

  const getVisiblePages = (): (number | 'ellipsis')[] => {
    if (safeTotalPages <= 5) {
      return Array.from({ length: safeTotalPages }, (_, idx) => idx + 1)
    }
    const pages: (number | 'ellipsis')[] = [1]
    const start = Math.max(2, safePage - 1)
    const end = Math.min(safeTotalPages - 1, safePage + 1)
    if (start > 2) pages.push('ellipsis')
    for (let p = start; p <= end; p += 1) pages.push(p)
    if (end < safeTotalPages - 1) pages.push('ellipsis')
    pages.push(safeTotalPages)
    return pages
  }

  return (
    <div
      data-testid={`${prefix}-pagination`}
      style={{
        padding: '0.9rem 1.5rem',
        borderTop: '1px solid #e2e8f0',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '0.75rem',
        backgroundColor: '#ffffff',
      }}
    >
      {/* Resumo e seletor de itens por página */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
        <span data-testid={`pagination-${prefix}-summary`} style={{ fontSize: '0.85rem', color: '#64748b' }}>
          {total === 0
            ? `0 registros · Página 1 de 1`
            : `Mostrando ${startItem}–${endItem} de ${total} · Página ${safePage} de ${safeTotalPages}`}
        </span>

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontSize: '0.82rem',
            color: '#64748b',
          }}
        >
          <span>Por página:</span>
          <select
            data-testid={`pagination-${prefix}-limit`}
            value={limit}
            onChange={(e) => onLimitChange(Number(e.target.value))}
            style={{
              padding: '0.28rem 0.5rem',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#334155',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
              outline: 'none',
            }}
          >
            {limitOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Controles de navegação */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          data-testid={`pagination-${prefix}-prev`}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          disabled={safePage <= 1}
          style={{
            padding: '0.4rem 0.75rem',
            borderRadius: '6px',
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            color: safePage <= 1 ? '#94a3b8' : '#334155',
            cursor: safePage <= 1 ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.25rem',
            fontSize: '0.83rem',
            fontWeight: 500,
          }}
        >
          <ChevronLeft size={15} />
          <span>Anterior</span>
        </button>

        {getVisiblePages().map((item, idx) =>
          item === 'ellipsis' ? (
            <span
              key={`ellipsis-${idx}`}
              style={{ padding: '0 0.35rem', color: '#94a3b8', fontSize: '0.85rem' }}
            >
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              data-testid={`pagination-${prefix}-page-${item}`}
              onClick={() => onPageChange(item)}
              style={{
                minWidth: '32px',
                height: '32px',
                padding: '0 0.5rem',
                borderRadius: '6px',
                border: item === safePage ? '1px solid #0284c7' : '1px solid #cbd5e1',
                backgroundColor: item === safePage ? '#0284c7' : '#ffffff',
                color: item === safePage ? '#ffffff' : '#334155',
                fontSize: '0.83rem',
                fontWeight: item === safePage ? 700 : 500,
                cursor: 'pointer',
              }}
            >
              {item}
            </button>
          )
        )}

        <button
          type="button"
          data-testid={`pagination-${prefix}-next`}
          onClick={() => onPageChange(Math.min(safeTotalPages, safePage + 1))}
          disabled={safePage >= safeTotalPages}
          style={{
            padding: '0.4rem 0.75rem',
            borderRadius: '6px',
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            color: safePage >= safeTotalPages ? '#94a3b8' : '#334155',
            cursor: safePage >= safeTotalPages ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.25rem',
            fontSize: '0.83rem',
            fontWeight: 500,
          }}
        >
          <span>Próximo</span>
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
  )
}
