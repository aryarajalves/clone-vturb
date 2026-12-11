import React, { useState, useEffect, useCallback, useRef } from 'react'
import { Activity, Play } from 'lucide-react'
import type { Video } from '../../../types/video'
import type { SystemHealthAuditRecord, UiAuditSectionResult } from '../../../types/audit'
import { fetchVideos } from '../../../services/api'
import {
  runPlatformAuditApi,
  attachUiAuditReportApi,
  fetchAuditHistoryApi,
  deleteAuditRecordApi,
} from '../../../services/auditApi'
import { runBackgroundUiAudit } from '../../../utils/uiAuditRunner'
import { DeleteConfirmModal } from '../../DeleteConfirmModal'
import { AuditProgressModal } from './AuditProgressModal'
import { AuditDetailsSections } from './AuditDetailsSections'
import { AuditHistorySection } from './AuditHistorySection'

interface PlatformAuditTabProps {
  showToast: (msg: string) => void
  onOpenVideo?: (videoId?: string, videoTitle?: string) => void
}

export const PlatformAuditTab: React.FC<PlatformAuditTabProps> = ({
  showToast,
  onOpenVideo,
}) => {
  const [videos, setVideos] = useState<Video[]>([])
  const [selectedVideoId, setSelectedVideoId] = useState<string>('')
  const [checkMediaUrls, setCheckMediaUrls] = useState(true)
  const [simulateDbWrite, setSimulateDbWrite] = useState(true)
  const [runUiScan, setRunUiScan] = useState(true)

  const [history, setHistory] = useState<SystemHealthAuditRecord[]>([])
  const [historyPage, setHistoryPage] = useState(1)
  const [historyTotal, setHistoryTotal] = useState(0)
  const [historyTotalPages, setHistoryTotalPages] = useState(1)
  const [loadingHistory, setLoadingHistory] = useState(true)
  const [activeAudit, setActiveAudit] = useState<SystemHealthAuditRecord | null>(null)

  // Modal de progresso com cronômetro
  const [running, setRunning] = useState(false)
  const [progressStep, setProgressStep] = useState<1 | 2 | 3>(1)
  const [progressLabel, setProgressLabel] = useState('Auditando backend, SQL e integrações...')
  const [progressPercent, setProgressPercent] = useState(15)
  const [liveSections, setLiveSections] = useState<UiAuditSectionResult[]>([])

  // Exclusão de registro do histórico
  const [auditToDelete, setAuditToDelete] = useState<SystemHealthAuditRecord | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  const issuesRef = useRef<HTMLDivElement | null>(null)

  const loadHistory = useCallback(
    async (page = 1) => {
      try {
        setLoadingHistory(true)
        const data = await fetchAuditHistoryApi(page, 10)
        setHistory(data.items)
        setHistoryTotal(data.total)
        setHistoryTotalPages(data.total_pages)
        setActiveAudit((prev) => {
          if (prev && data.items.some((i) => i.id === prev.id)) return prev
          return data.items[0] || null
        })
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Erro ao carregar histórico de auditorias.'
        showToast(msg)
      } finally {
        setLoadingHistory(false)
      }
    },
    [showToast]
  )

  useEffect(() => {
    loadHistory(historyPage)
  }, [loadHistory, historyPage])

  useEffect(() => {
    fetchVideos()
      .then((list) => setVideos(list))
      .catch(() => setVideos([]))
  }, [])

  const handleRunAudit = async () => {
    try {
      setRunning(true)
      setLiveSections([])
      setProgressStep(1)
      setProgressLabel('Executando profiler SQL, vídeos e integrações...')
      setProgressPercent(20)

      let result = await runPlatformAuditApi({
        video_id: selectedVideoId || null,
        check_media_urls: checkMediaUrls,
        simulate_db_write: simulateDbWrite,
      })

      if (runUiScan) {
        setProgressStep(2)
        setProgressLabel('Varrendo telas e botões da barra lateral em segundo plano...')
        setProgressPercent(45)

        const uiReport = await runBackgroundUiAudit((sec, idx, total) => {
          setLiveSections((prev) => [...prev, sec])
          if (total > 0) {
            setProgressPercent(45 + Math.round((idx / total) * 40))
          }
        })

        setProgressStep(3)
        setProgressLabel('Salvando relatório completo no banco...')
        setProgressPercent(92)
        result = await attachUiAuditReportApi(result.id, uiReport)
      } else {
        setProgressStep(3)
        setProgressLabel('Finalizando relatório...')
        setProgressPercent(95)
      }

      setProgressPercent(100)
      setActiveAudit(result)
      setHistoryPage(1)
      await loadHistory(1)
      showToast('Auditoria da plataforma concluída com sucesso!')

      if (result.error_count > 0 && issuesRef.current) {
        window.setTimeout(() => {
          issuesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }, 250)
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao executar auditoria.'
      showToast(msg)
    } finally {
      setRunning(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!auditToDelete) return
    try {
      setDeleteLoading(true)
      await deleteAuditRecordApi(auditToDelete.id)
      showToast(`Auditoria #${auditToDelete.id} excluída com sucesso.`)
      if (activeAudit?.id === auditToDelete.id) {
        setActiveAudit(null)
      }
      setAuditToDelete(null)
      await loadHistory(historyPage)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao excluir auditoria.'
      showToast(msg)
    } finally {
      setDeleteLoading(false)
    }
  }

  return (
    <div data-testid="platform-audit-tab" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Card de Controle Principal */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          border: '1px solid #e2e8f0',
          padding: '1.35rem 1.5rem',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Activity size={20} color="#16a34a" />
              <span>Auditoria de Integridade & Velocidade</span>
            </h3>
            <span style={{ fontSize: '0.84rem', color: '#64748b' }}>
              Verifica vídeos, links de mídia, simulação no banco com rollback, integrações, telas/botões e latência de SQL.
            </span>
          </div>

          <button
            type="button"
            data-testid="btn-run-platform-audit"
            data-audit-ignore="true"
            onClick={handleRunAudit}
            disabled={running}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.7rem 1.3rem',
              borderRadius: '10px',
              border: 'none',
              backgroundColor: running ? '#86efac' : '#16a34a',
              color: '#ffffff',
              fontSize: '0.9rem',
              fontWeight: 700,
              cursor: running ? 'not-allowed' : 'pointer',
              boxShadow: '0 2px 6px rgba(22, 163, 74, 0.25)',
            }}
          >
            <Play size={16} />
            <span>{running ? 'Auditando...' : 'Executar Auditoria Agora'}</span>
          </button>
        </div>

        {/* Filtros e Checkboxes */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.15rem', flexWrap: 'wrap' }}>
          <select
            data-testid="select-audit-video-scope"
            value={selectedVideoId}
            onChange={(e) => setSelectedVideoId(e.target.value)}
            style={{
              padding: '0.5rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#0f172a',
              fontSize: '0.85rem',
              fontWeight: 600,
              cursor: 'pointer',
              minWidth: '220px',
            }}
          >
            <option value="">Todos os vídeos cadastrados</option>
            {videos.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
              </option>
            ))}
          </select>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem', color: '#334155', cursor: 'pointer' }}>
            <input type="checkbox" checked={checkMediaUrls} onChange={(e) => setCheckMediaUrls(e.target.checked)} />
            <span>Testar URLs de vídeos e thumbnails</span>
          </label>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem', color: '#334155', cursor: 'pointer' }}>
            <input type="checkbox" checked={simulateDbWrite} onChange={(e) => setSimulateDbWrite(e.target.checked)} />
            <span>Simular escrita no banco (rollback)</span>
          </label>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.84rem', color: '#334155', cursor: 'pointer' }}>
            <input type="checkbox" checked={runUiScan} onChange={(e) => setRunUiScan(e.target.checked)} />
            <span>Testar telas e botões da barra lateral</span>
          </label>
        </div>
      </div>

      {/* Detalhes da Auditoria Selecionada */}
      {activeAudit && (
        <AuditDetailsSections
          audit={activeAudit}
          issuesSectionRef={issuesRef}
          showToast={showToast}
          onOpenVideo={onOpenVideo}
        />
      )}

      {/* Histórico Paginado */}
      <AuditHistorySection
        items={history}
        total={historyTotal}
        page={historyPage}
        limit={10}
        totalPages={historyTotalPages}
        selectedAuditId={activeAudit?.id ?? null}
        loading={loadingHistory}
        onSelectAudit={setActiveAudit}
        onDeleteAudit={setAuditToDelete}
        onRefresh={() => loadHistory(historyPage)}
        onPageChange={setHistoryPage}
      />

      {/* Pop-up Centralizado com Cronômetro */}
      <AuditProgressModal
        isOpen={running}
        step={progressStep}
        stepLabel={progressLabel}
        progressPercent={progressPercent}
        liveSections={liveSections}
      />

      {/* Pop-up de Confirmação de Exclusão */}
      <DeleteConfirmModal
        isOpen={!!auditToDelete}
        title="Excluir Registro de Auditoria"
        description={`Tem certeza que deseja excluir a auditoria #${auditToDelete?.id} do histórico? Esta ação não poderá ser desfeita.`}
        loading={deleteLoading}
        onConfirm={handleConfirmDelete}
        onCancel={() => setAuditToDelete(null)}
      />
    </div>
  )
}
