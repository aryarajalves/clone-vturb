import React, { useState, useEffect, useCallback } from 'react'
import { Cpu, Database, Bell, RefreshCw, Server } from 'lucide-react'
import type { InfraAlertConfig, InfraMetricsSnapshot } from '../../types/infra'
import { fetchInfraMetrics } from '../../services/infraApi'
import { InfraResourcesSubTab } from './InfraResourcesSubTab'
import { InfraDatabaseSubTab } from './InfraDatabaseSubTab'
import { InfraAlertsSubTab } from './InfraAlertsSubTab'

interface InfraOverviewTabProps {
  showToast: (msg: string) => void
}

type InfraSubTab = 'resources' | 'database' | 'alerts'

const INFRA_SUBTAB_KEY = 'vturb_infra_active_subtab'

export const InfraOverviewTab: React.FC<InfraOverviewTabProps> = ({ showToast }) => {
  const [subTab, setSubTab] = useState<InfraSubTab>(() => {
    const saved = localStorage.getItem(INFRA_SUBTAB_KEY)
    if (saved === 'resources' || saved === 'database' || saved === 'alerts') return saved
    return 'resources'
  })

  const [metrics, setMetrics] = useState<InfraMetricsSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const handleSelectSubTab = (tab: InfraSubTab) => {
    setSubTab(tab)
    localStorage.setItem(INFRA_SUBTAB_KEY, tab)
  }

  const loadMetrics = useCallback(
    async (isManualRefresh = false) => {
      try {
        if (isManualRefresh) setRefreshing(true)
        else setLoading(true)
        const data = await fetchInfraMetrics()
        setMetrics(data)
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Erro ao carregar métricas de infraestrutura.'
        showToast(msg)
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [showToast]
  )

  useEffect(() => {
    loadMetrics(false)
  }, [loadMetrics])

  const handleAlertConfigUpdated = (updated: InfraAlertConfig) => {
    setMetrics((prev) => (prev ? { ...prev, alerts_summary: updated } : prev))
  }

  const getSubTabStyle = (active: boolean): React.CSSProperties => ({
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.5rem',
    padding: '0.65rem 1.05rem',
    borderRadius: '10px',
    border: active ? '1px solid #bae6fd' : '1px solid #e2e8f0',
    backgroundColor: active ? '#f0f9ff' : '#ffffff',
    color: active ? '#0284c7' : '#475569',
    fontWeight: active ? 700 : 500,
    fontSize: '0.86rem',
    cursor: 'pointer',
    transition: 'all 0.15s',
  })

  return (
    <div data-testid="infra-overview-tab" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Cabeçalho da seção */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{ width: '42px', height: '42px', borderRadius: '12px', backgroundColor: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Server size={22} />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#0f172a' }}>
              Infraestrutura & Recursos do Servidor
            </h3>
            <span style={{ fontSize: '0.84rem', color: '#64748b' }}>
              Métricas de RAM, CPU, Conexões do PostgreSQL e Webhooks de notificação (Horário Oficial de Brasília).
            </span>
          </div>
        </div>

        <button
          type="button"
          data-testid="btn-refresh-infra"
          onClick={() => loadMetrics(true)}
          disabled={refreshing || loading}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.55rem 1rem',
            borderRadius: '10px',
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            color: '#334155',
            fontSize: '0.85rem',
            fontWeight: 600,
            cursor: refreshing || loading ? 'not-allowed' : 'pointer',
          }}
        >
          <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
          <span>Atualizar</span>
        </button>
      </div>

      {/* Sub-abas */}
      <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          data-testid="subtab-infra-resources"
          onClick={() => handleSelectSubTab('resources')}
          style={getSubTabStyle(subTab === 'resources')}
        >
          <Cpu size={16} />
          <span>Recursos do Servidor (RAM & CPU)</span>
          {metrics && (
            <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.12rem 0.5rem', borderRadius: '999px', backgroundColor: '#e0f2fe', color: '#0369a1' }}>
              {metrics.hardware.ram_percent.toFixed(1)}% RAM
            </span>
          )}
        </button>

        <button
          type="button"
          data-testid="subtab-infra-database"
          onClick={() => handleSelectSubTab('database')}
          style={getSubTabStyle(subTab === 'database')}
        >
          <Database size={16} />
          <span>Conexões & Banco (PostgreSQL)</span>
          {metrics && (
            <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.12rem 0.5rem', borderRadius: '999px', backgroundColor: '#f1f5f9', color: '#475569' }}>
              {metrics.database.pool_percent.toFixed(1)}% Pool
            </span>
          )}
        </button>

        <button
          type="button"
          data-testid="subtab-infra-alerts"
          onClick={() => handleSelectSubTab('alerts')}
          style={getSubTabStyle(subTab === 'alerts')}
        >
          <Bell size={16} />
          <span>Configurações de Alertas (Webhook)</span>
          {metrics && (
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                padding: '0.12rem 0.5rem',
                borderRadius: '999px',
                backgroundColor: metrics.alerts_summary.webhook_active ? '#dcfce7' : '#f1f5f9',
                color: metrics.alerts_summary.webhook_active ? '#15803d' : '#64748b',
              }}
            >
              {metrics.alerts_summary.webhook_active ? 'Ativo' : 'Inativo'}
            </span>
          )}
        </button>
      </div>

      {/* Conteúdo */}
      {loading || !metrics ? (
        <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
          Carregando métricas de infraestrutura...
        </div>
      ) : subTab === 'resources' ? (
        <InfraResourcesSubTab metrics={metrics} />
      ) : subTab === 'database' ? (
        <InfraDatabaseSubTab metrics={metrics} />
      ) : (
        <InfraAlertsSubTab
          config={metrics.alerts_summary}
          onConfigUpdated={handleAlertConfigUpdated}
          showToast={showToast}
        />
      )}
    </div>
  )
}
