import React, { useEffect, useState, useCallback, useRef } from 'react'
import {
  Terminal,
  RefreshCw,
  Pause,
  Play,
  Copy,
  Download,
  Search,
  AlertTriangle,
  Box,
} from 'lucide-react'
import type { ContainerInfo, LogLevelFilter, LogLineItem } from '../../types/server'
import { fetchServerContainers, fetchContainerLogs } from '../../services/serverApi'

interface ContainerLogsTabProps {
  showToast: (msg: string) => void
}

const POLL_INTERVAL_MS = 2500

const formatBrasiliaTimestamp = (iso: string): string => {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
  } catch {
    return iso
  }
}

const getLevelColor = (level: string): string => {
  if (level === 'error') return '#f87171'
  if (level === 'warning') return '#fbbf24'
  return '#e2e8f0'
}

export const ContainerLogsTab: React.FC<ContainerLogsTabProps> = ({ showToast }) => {
  const [containers, setContainers] = useState<ContainerInfo[]>([])
  const [dockerAvailable, setDockerAvailable] = useState(true)
  const [dockerMessage, setDockerMessage] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string>('')
  const [lines, setLines] = useState<LogLineItem[]>([])
  const [loadingContainers, setLoadingContainers] = useState(true)
  const [loadingLogs, setLoadingLogs] = useState(false)

  const [isLive, setIsLive] = useState(true)
  const [autoScroll, setAutoScroll] = useState(true)
  const [tail, setTail] = useState(200)
  const [level, setLevel] = useState<LogLevelFilter>('all')
  const [search, setSearch] = useState('')
  const [lastUpdated, setLastUpdated] = useState<string>('')

  const logBoxRef = useRef<HTMLDivElement | null>(null)

  const loadContainers = useCallback(async () => {
    try {
      setLoadingContainers(true)
      const data = await fetchServerContainers()
      setDockerAvailable(data.docker_available)
      setDockerMessage(data.message || null)
      setContainers(data.containers)
      setSelectedId((prev) => {
        if (prev && data.containers.some((c) => c.id === prev)) return prev
        return data.containers[0]?.id || ''
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao listar contêineres.'
      showToast(msg)
    } finally {
      setLoadingContainers(false)
    }
  }, [showToast])

  const loadLogs = useCallback(
    async (containerId: string, silent = false) => {
      if (!containerId) return
      try {
        if (!silent) setLoadingLogs(true)
        const data = await fetchContainerLogs(containerId, { tail, level, search })
        setDockerAvailable(data.docker_available)
        if (data.message) setDockerMessage(data.message)
        setLines(data.lines)
        setLastUpdated(
          new Date().toLocaleTimeString('pt-BR', {
            timeZone: 'America/Sao_Paulo',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          })
        )
      } catch (err: unknown) {
        if (!silent) {
          const msg = err instanceof Error ? err.message : 'Erro ao carregar logs.'
          showToast(msg)
        }
      } finally {
        if (!silent) setLoadingLogs(false)
      }
    },
    [tail, level, search, showToast]
  )

  useEffect(() => {
    loadContainers()
  }, [loadContainers])

  useEffect(() => {
    if (!selectedId) return
    loadLogs(selectedId, false)
  }, [selectedId, loadLogs])

  useEffect(() => {
    if (!isLive || !selectedId || !dockerAvailable) return
    const timer = window.setInterval(() => {
      loadLogs(selectedId, true)
    }, POLL_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [isLive, selectedId, dockerAvailable, loadLogs])

  useEffect(() => {
    if (autoScroll && logBoxRef.current) {
      logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight
    }
  }, [lines, autoScroll])

  const selectedContainer = containers.find((c) => c.id === selectedId) || null

  const handleCopyLogs = async () => {
    if (lines.length === 0) return
    const text = lines.map((l) => l.raw).join('\n')
    try {
      await navigator.clipboard.writeText(text)
      showToast('Logs copiados para a área de transferência!')
    } catch {
      showToast('Não foi possível copiar os logs.')
    }
  }

  const handleDownloadLogs = () => {
    if (lines.length === 0 || !selectedContainer) return
    const text = lines.map((l) => l.raw).join('\n')
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${selectedContainer.name}_logs.log`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    showToast(`Download de ${selectedContainer.name}_logs.log iniciado.`)
  }

const formatContainerDisplayName = (service: string, rawName: string): string => {
  const svc = (service || '').trim().toLowerCase()
  if (svc === 'backend') return 'Backend'
  if (svc === 'frontend') return 'Frontend'
  if (svc === 'worker') return 'Worker'

  // Remove sufixo Swarm ".1.<hash>" e prefixos de stack (ex.: "clone-vturb_backend.1.45l188..." -> "Backend")
  const withoutSwarmHash = (rawName || '').split('.')[0]
  const cleanPart = withoutSwarmHash.includes('_')
    ? withoutSwarmHash.split('_').pop() || withoutSwarmHash
    : withoutSwarmHash
  return cleanPart ? cleanPart.charAt(0).toUpperCase() + cleanPart.slice(1) : rawName
}

  if (loadingContainers) {
    return (
      <div style={{ padding: '3rem', textAlign: 'center', color: '#64748b' }}>
        Carregando contêineres do SmartVSL...
      </div>
    )
  }

  if (!dockerAvailable) {
    return (
      <div
        data-testid="docker-unavailable-banner"
        style={{
          backgroundColor: '#fffbeb',
          border: '1px solid #fde68a',
          borderRadius: '14px',
          padding: '1.5rem',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '0.85rem',
          color: '#92400e',
        }}
      >
        <AlertTriangle size={22} style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <strong style={{ display: 'block', marginBottom: '0.35rem', fontSize: '0.95rem' }}>
            Integração com Docker indisponível
          </strong>
          <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.5 }}>
            {dockerMessage ||
              'Monte o socket somente leitura (/var/run/docker.sock:/var/run/docker.sock:ro) no contêiner do backend para acompanhar os logs.'}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div data-testid="container-logs-tab" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Cards de Seleção dos Contêineres do SmartVSL */}
      <div
        data-testid="containers-grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
          gap: '0.85rem',
        }}
      >
        {containers.map((c) => {
          const isSelected = c.id === selectedId
          const isRunning = c.state === 'running'
          const displayName = formatContainerDisplayName(c.service, c.name)
          return (
            <button
              key={c.id}
              type="button"
              title={c.name}
              data-testid={`container-card-${c.service}`}
              onClick={() => setSelectedId(c.id)}
              style={{
                textAlign: 'left',
                padding: '0.95rem 1.1rem',
                borderRadius: '14px',
                border: isSelected ? '2px solid #0284c7' : '1px solid #e2e8f0',
                backgroundColor: isSelected ? '#f0f9ff' : '#ffffff',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.35rem',
                minWidth: 0,
                overflow: 'hidden',
                boxShadow: isSelected ? '0 2px 8px rgba(2, 132, 199, 0.12)' : '0 1px 2px rgba(0,0,0,0.03)',
                transition: 'all 0.15s',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', width: '100%', minWidth: 0 }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontWeight: 700,
                    fontSize: '0.95rem',
                    color: '#0f172a',
                    minWidth: 0,
                    overflow: 'hidden',
                  }}
                >
                  <Box size={16} color={isSelected ? '#0284c7' : '#64748b'} style={{ flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {displayName}
                  </span>
                </span>
                <span
                  style={{
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    padding: '0.15rem 0.5rem',
                    borderRadius: '999px',
                    backgroundColor: isRunning ? '#dcfce7' : '#fee2e2',
                    color: isRunning ? '#15803d' : '#b91c1c',
                    flexShrink: 0,
                  }}
                >
                  {isRunning ? 'Online' : c.state}
                </span>
              </div>
              <span style={{ fontSize: '0.78rem', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {c.status || c.image}
              </span>
            </button>
          )
        })}
      </div>

      {/* Card Principal do Visualizador de Logs */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          overflow: 'hidden',
        }}
      >
        {/* Barra de Controles */}
        <div
          style={{
            padding: '1rem 1.25rem',
            borderBottom: '1px solid #e2e8f0',
            backgroundColor: '#f8fafc',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search size={15} color="#64748b" style={{ position: 'absolute', left: '0.65rem' }} />
              <input
                type="text"
                data-testid="input-logs-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrar nos logs..."
                style={{ padding: '0.45rem 0.75rem 0.45rem 2rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.84rem', color: '#0f172a', backgroundColor: '#ffffff', outline: 'none', width: '210px' }}
              />
            </div>

            <select
              data-testid="select-logs-level"
              value={level}
              onChange={(e) => setLevel(e.target.value as LogLevelFilter)}
              style={{ padding: '0.45rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#334155', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}
            >
              <option value="all">Todos os níveis</option>
              <option value="error">Apenas Erros</option>
              <option value="warning">Apenas Avisos</option>
              <option value="info">Apenas Info</option>
            </select>

            <select
              data-testid="select-logs-tail"
              value={tail}
              onChange={(e) => setTail(Number(e.target.value))}
              style={{ padding: '0.45rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#334155', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}
            >
              <option value={100}>Últimas 100 linhas</option>
              <option value={200}>Últimas 200 linhas</option>
              <option value={500}>Últimas 500 linhas</option>
              <option value={1000}>Últimas 1000 linhas</option>
            </select>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem', color: '#475569', cursor: 'pointer' }}>
              <input type="checkbox" checked={autoScroll} onChange={(e) => setAutoScroll(e.target.checked)} />
              <span>Auto-scroll</span>
            </label>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              data-testid="btn-toggle-live-logs"
              onClick={() => setIsLive((prev) => !prev)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.45rem 0.85rem', borderRadius: '8px', border: isLive ? '1px solid #86efac' : '1px solid #cbd5e1', backgroundColor: isLive ? '#dcfce7' : '#ffffff', color: isLive ? '#15803d' : '#475569', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer' }}
            >
              {isLive ? <Pause size={14} /> : <Play size={14} />}
              <span>{isLive ? 'Ao vivo' : 'Pausado'}</span>
            </button>

            <button
              type="button"
              data-testid="btn-refresh-logs"
              onClick={() => selectedId && loadLogs(selectedId, false)}
              disabled={loadingLogs}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.45rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#334155', fontSize: '0.82rem', fontWeight: 600, cursor: loadingLogs ? 'not-allowed' : 'pointer' }}
            >
              <RefreshCw size={14} />
              <span>Atualizar</span>
            </button>

            <button
              type="button"
              data-testid="btn-copy-logs"
              onClick={handleCopyLogs}
              disabled={lines.length === 0}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.45rem 0.75rem', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#334155', fontSize: '0.82rem', fontWeight: 600, cursor: lines.length === 0 ? 'not-allowed' : 'pointer' }}
            >
              <Copy size={14} />
              <span>Copiar</span>
            </button>

            <button
              type="button"
              data-testid="btn-download-logs"
              onClick={handleDownloadLogs}
              disabled={lines.length === 0}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.45rem 0.75rem', borderRadius: '8px', border: 'none', backgroundColor: '#0284c7', color: '#ffffff', fontSize: '0.82rem', fontWeight: 600, cursor: lines.length === 0 ? 'not-allowed' : 'pointer' }}
            >
              <Download size={14} />
              <span>Baixar .log</span>
            </button>
          </div>
        </div>

        {/* Terminal de Logs */}
        <div
          ref={logBoxRef}
          data-testid="logs-terminal-output"
          style={{
            backgroundColor: '#0f172a',
            color: '#e2e8f0',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
            fontSize: '0.8rem',
            lineHeight: 1.55,
            padding: '1rem 1.25rem',
            height: '460px',
            overflowY: 'auto',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {loadingLogs && lines.length === 0 ? (
            <div style={{ color: '#94a3b8' }}>Carregando logs...</div>
          ) : lines.length === 0 ? (
            <div style={{ color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Terminal size={16} />
              <span>Nenhuma linha de log encontrada para os filtros atuais.</span>
            </div>
          ) : (
            lines.map((line, idx) => (
              <div
                key={`${line.timestamp}-${idx}`}
                style={{
                  color: getLevelColor(line.level),
                  padding: '0.1rem 0',
                  borderBottom: '1px solid rgba(148, 163, 184, 0.08)',
                }}
              >
                {line.timestamp && (
                  <span style={{ color: '#64748b', marginRight: '0.65rem', userSelect: 'none' }}>
                    [{formatBrasiliaTimestamp(line.timestamp)}]
                  </span>
                )}
                <span>{line.message}</span>
              </div>
            ))
          )}
        </div>

        {/* Rodapé Informativo */}
        <div
          style={{
            padding: '0.65rem 1.25rem',
            borderTop: '1px solid #e2e8f0',
            backgroundColor: '#ffffff',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '0.8rem',
            color: '#64748b',
          }}
        >
          <span>
            Contêiner: <strong style={{ color: '#0f172a' }}>{selectedContainer?.name || '—'}</strong> ·{' '}
            {lines.length} {lines.length === 1 ? 'linha exibida' : 'linhas exibidas'}
          </span>
          <span>{lastUpdated ? `Atualizado às ${lastUpdated} (Brasília)` : ''}</span>
        </div>
      </div>
    </div>
  )
}
