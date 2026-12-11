import React, { useState } from 'react'
import { Server, Terminal, Database, Activity, ShieldCheck, AlertOctagon } from 'lucide-react'
import { InfraOverviewTab } from './InfraOverviewTab'
import { ContainerLogsTab } from './ContainerLogsTab'
import { BackupManagementView } from '../backup/BackupManagementView'
import { PlatformAuditTab } from './audit/PlatformAuditTab'
import { HttpErrorsTab } from './HttpErrorsTab'

interface ServerAndLogsViewProps {
  showToast: (msg: string) => void
  onOpenVideo?: (videoId?: string, videoTitle?: string) => void
}

type ServerSubTab = 'infra' | 'backups' | 'logs' | 'audit' | 'errors'

const SERVER_TAB_KEY = 'vturb_server_active_subtab'

export const ServerAndLogsView: React.FC<ServerAndLogsViewProps> = ({
  showToast,
  onOpenVideo,
}) => {
  const [activeTab, setActiveTab] = useState<ServerSubTab>(() => {
    const saved = localStorage.getItem(SERVER_TAB_KEY)
    if (saved === 'infra' || saved === 'backups' || saved === 'logs' || saved === 'audit' || saved === 'errors') return saved
    return 'infra'
  })

  const handleSelectTab = (tab: ServerSubTab) => {
    setActiveTab(tab)
    localStorage.setItem(SERVER_TAB_KEY, tab)
  }

  const tabBtnStyle = (active: boolean): React.CSSProperties => ({
    display: 'flex',
    alignItems: 'center',
    gap: '0.55rem',
    padding: '0.85rem 1.4rem',
    border: 'none',
    borderBottom: active ? '2px solid #0284c7' : '2px solid transparent',
    backgroundColor: 'transparent',
    color: active ? '#0284c7' : '#64748b',
    fontWeight: active ? 600 : 500,
    fontSize: '0.94rem',
    cursor: 'pointer',
    transition: 'all 0.2s',
  })

  return (
    <main
      data-testid="server-and-logs-view"
      style={{
        flex: 1,
        padding: '2rem 3rem',
        width: '100%',
        minWidth: 0,
        boxSizing: 'border-box',
        height: '100%',
        overflowY: 'auto',
      }}
    >
      {/* Cabeçalho */}
      <div style={{ marginBottom: '1.5rem' }}>
        <h2
          style={{
            fontSize: '1.65rem',
            fontWeight: 700,
            color: '#0f172a',
            margin: 0,
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
          }}
        >
          <Server size={28} color="#0284c7" />
          <span>Servidor e Logs</span>
        </h2>
        <span style={{ fontSize: '0.9rem', color: '#64748b' }}>
          Monitore recursos do servidor, gerencie backups automáticos e acompanhe os logs dos contêineres.
        </span>
      </div>

      {/* Navegação por Abas */}
      <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '1px solid #e2e8f0', marginBottom: '1.75rem', flexWrap: 'wrap' }}>
        <button type="button" data-testid="tab-server-infra" onClick={() => handleSelectTab('infra')} style={tabBtnStyle(activeTab === 'infra')}>
          <Activity size={18} />
          <span>Infraestrutura & Recursos</span>
        </button>

        <button type="button" data-testid="tab-server-backups" onClick={() => handleSelectTab('backups')} style={tabBtnStyle(activeTab === 'backups')}>
          <Database size={18} />
          <span>Backup Automático (S3)</span>
        </button>

        <button type="button" data-testid="tab-server-logs" onClick={() => handleSelectTab('logs')} style={tabBtnStyle(activeTab === 'logs')}>
          <Terminal size={18} />
          <span>Logs dos Contêineres</span>
        </button>

        <button type="button" data-testid="tab-server-audit" onClick={() => handleSelectTab('audit')} style={tabBtnStyle(activeTab === 'audit')}>
          <ShieldCheck size={18} />
          <span>Auditoria da Plataforma</span>
        </button>

        <button type="button" data-testid="tab-server-errors" onClick={() => handleSelectTab('errors')} style={tabBtnStyle(activeTab === 'errors')}>
          <AlertOctagon size={18} />
          <span>Erros HTTP</span>
        </button>
      </div>

      {/* Conteúdo da Aba Selecionada */}
      {activeTab === 'infra' ? (
        <InfraOverviewTab showToast={showToast} />
      ) : activeTab === 'backups' ? (
        <BackupManagementView showToast={showToast} embedded />
      ) : activeTab === 'logs' ? (
        <ContainerLogsTab showToast={showToast} />
      ) : activeTab === 'audit' ? (
        <PlatformAuditTab showToast={showToast} onOpenVideo={onOpenVideo} />
      ) : (
        <HttpErrorsTab showToast={showToast} />
      )}
    </main>
  )
}
