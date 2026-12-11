import React from 'react'
import { Database, Clock, Server, Layers, HardDrive } from 'lucide-react'
import type { InfraMetricsSnapshot } from '../../types/infra'

interface InfraDatabaseSubTabProps {
  metrics: InfraMetricsSnapshot
}

export const InfraDatabaseSubTab: React.FC<InfraDatabaseSubTabProps> = ({ metrics }) => {
  const { database, peaks_today, alerts_summary } = metrics
  const poolCritical = database.pool_percent >= alerts_summary.pool_threshold_percent
  const poolWarn = !poolCritical && database.pool_percent >= alerts_summary.pool_threshold_percent * 0.8

  const poolBadge = poolCritical
    ? { label: 'Crítico', bg: '#fee2e2', color: '#dc2626', bar: '#ef4444' }
    : poolWarn
      ? { label: 'Atenção', bg: '#fef3c7', color: '#d97706', bar: '#f59e0b' }
      : { label: 'Saudável', bg: '#dcfce7', color: '#15803d', bar: '#0284c7' }

  const cardStyle: React.CSSProperties = {
    backgroundColor: '#ffffff',
    borderRadius: '16px',
    border: '1px solid #e2e8f0',
    padding: '1.35rem 1.5rem',
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    gap: '0.85rem',
  }

  return (
    <div data-testid="infra-database-subtab" style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Linha 1: 3 Cards Principais */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
        {/* Conexões em Uso Agora */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, fontSize: '0.92rem', color: '#334155' }}>
              <Database size={17} color="#0284c7" />
              <span>Conexões em Uso Agora</span>
            </span>
            <span style={{ fontSize: '0.74rem', fontWeight: 700, padding: '0.2rem 0.65rem', borderRadius: '999px', backgroundColor: poolBadge.bg, color: poolBadge.color }}>
              • {poolBadge.label}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.45rem' }}>
            <span data-testid="infra-pool-active" style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0f172a' }}>
              {database.pool_active}
            </span>
            <span style={{ fontSize: '0.92rem', color: '#64748b' }}>
              / {database.pool_max_simultaneous}
            </span>
            <span style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0284c7' }}>
              ({database.pool_percent.toFixed(1)}%)
            </span>
          </div>

          <div style={{ width: '100%', height: '8px', borderRadius: '999px', backgroundColor: '#e2e8f0', overflow: 'hidden' }}>
            <div
              style={{
                width: `${Math.min(100, database.pool_percent)}%`,
                height: '100%',
                borderRadius: '999px',
                backgroundColor: poolBadge.bar,
                transition: 'width 0.3s ease',
              }}
            />
          </div>

          <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
            {database.pool_idle} conexões em standby no pool ({database.pool_project_open} abertas no projeto).
          </div>
        </div>

        {/* Maior Pico Registrado Hoje */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, fontSize: '0.92rem', color: '#334155' }}>
              <Clock size={17} color="#16a34a" />
              <span>Maior Pico Registrado Hoje</span>
            </span>
            <span style={{ fontSize: '0.74rem', fontWeight: 700, padding: '0.2rem 0.65rem', borderRadius: '999px', backgroundColor: '#dcfce7', color: '#15803d' }}>
              ✓ Pico Seguro
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.45rem' }}>
            <span style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0f172a' }}>
              {peaks_today.max_pool_active}
            </span>
            <span style={{ fontSize: '0.92rem', color: '#64748b' }}>
              / {database.pool_max_simultaneous}
            </span>
            <span style={{ fontSize: '0.95rem', fontWeight: 700, color: '#16a34a' }}>
              ({peaks_today.max_pool_percent.toFixed(1)}%)
            </span>
          </div>

          <div style={{ width: '100%', height: '8px', borderRadius: '999px', backgroundColor: '#e2e8f0', overflow: 'hidden' }}>
            <div
              style={{
                width: `${Math.min(100, peaks_today.max_pool_percent)}%`,
                height: '100%',
                borderRadius: '999px',
                backgroundColor: '#16a34a',
              }}
            />
          </div>

          <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
            Horário do pico: <strong style={{ color: '#0f172a' }}>{peaks_today.max_pool_at_brt || '—'}</strong> (Horário de Brasília)
          </div>
        </div>

        {/* Capacidade do Projeto (Pool) */}
        <div style={cardStyle}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, fontSize: '0.92rem', color: '#334155' }}>
            <Server size={17} color="#64748b" />
            <span>Capacidade do Projeto (Pool)</span>
          </span>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.45rem' }}>
            <span style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0f172a' }}>
              {database.pool_max_simultaneous}
            </span>
            <span style={{ fontSize: '0.88rem', color: '#64748b' }}>conexões simultâneas máx</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem', fontSize: '0.8rem', color: '#475569' }}>
            <span>• Workers Uvicorn: <strong>{database.uvicorn_workers} {database.uvicorn_workers === 1 ? 'worker ativo' : 'workers ativos'}</strong></span>
            <span>• Pool Base: <strong>{database.pool_base_total} conexões ({database.pool_base_per_worker}/worker)</strong></span>
            <span>• Overflow Reserva: <strong>+{database.overflow_total} temporárias (+{database.overflow_per_worker}/worker)</strong></span>
          </div>
        </div>
      </div>

      {/* Linha 2: 2 Cards de Conexões Globais e Tamanho em Disco */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
        {/* Conexões Globais do PostgreSQL */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, fontSize: '0.92rem', color: '#334155' }}>
              <Layers size={17} color="#7c3aed" />
              <span>Conexões Globais do PostgreSQL</span>
            </span>
            <span style={{ fontSize: '0.74rem', fontWeight: 700, padding: '0.2rem 0.65rem', borderRadius: '999px', backgroundColor: '#f3e8ff', color: '#7e22ce' }}>
              Todos os Serviços
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.45rem' }}>
            <span data-testid="infra-global-connections" style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0f172a' }}>
              {database.global_connections_total}
            </span>
            <span style={{ fontSize: '0.88rem', color: '#64748b' }}>conexões abertas no servidor</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.82rem', color: '#475569' }}>
            <span>• Ativas executando queries: <strong style={{ color: '#0284c7' }}>{database.global_connections_active} conexões</strong></span>
            <span>• Ociosas em standby: <strong style={{ color: '#0f172a' }}>{database.global_connections_idle} conexões</strong></span>
          </div>
        </div>

        {/* Tamanho do Banco no Disco */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, fontSize: '0.92rem', color: '#334155' }}>
              <HardDrive size={17} color="#d97706" />
              <span>Tamanho do Banco no Disco</span>
            </span>
            <span style={{ fontSize: '0.74rem', fontWeight: 700, padding: '0.2rem 0.65rem', borderRadius: '999px', backgroundColor: '#fef3c7', color: '#b45309' }}>
              Armazenamento
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.45rem' }}>
            <span data-testid="infra-db-size" style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0f172a' }}>
              {database.project_size_human}
            </span>
            <span style={{ fontSize: '0.88rem', color: '#64748b' }}>(SmartVSL)</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.82rem', color: '#475569' }}>
            <span>• Banco deste projeto ({database.database_name}): <strong style={{ color: '#0f172a' }}>{database.project_size_human}</strong></span>
            <span>• Total do Cluster (Todos os Bancos): <strong style={{ color: '#d97706' }}>{database.cluster_size_human}</strong></span>
          </div>
        </div>
      </div>
    </div>
  )
}
