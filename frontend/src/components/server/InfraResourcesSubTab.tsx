import React from 'react'
import { Cpu, HardDrive, Zap, ShieldCheck } from 'lucide-react'
import type { InfraMetricsSnapshot } from '../../types/infra'

interface InfraResourcesSubTabProps {
  metrics: InfraMetricsSnapshot
}

const getStatusBadge = (percent: number, threshold: number) => {
  if (percent >= threshold) {
    return { label: 'Crítico', bg: '#fee2e2', color: '#dc2626', bar: '#ef4444' }
  }
  if (percent >= threshold * 0.8) {
    return { label: 'Atenção', bg: '#fef3c7', color: '#d97706', bar: '#f59e0b' }
  }
  return { label: 'Saudável', bg: '#dcfce7', color: '#15803d', bar: '#0284c7' }
}

export const InfraResourcesSubTab: React.FC<InfraResourcesSubTabProps> = ({ metrics }) => {
  const { hardware, peaks_today, alerts_summary } = metrics
  const ramStatus = getStatusBadge(hardware.ram_percent, alerts_summary.ram_threshold_percent)
  const cpuStatus = getStatusBadge(hardware.cpu_percent, alerts_summary.cpu_threshold_percent)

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
    <div data-testid="infra-resources-subtab" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '1rem',
        }}
      >
        {/* Card Memória RAM (VPS) */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, fontSize: '0.92rem', color: '#334155' }}>
              <HardDrive size={17} color="#0284c7" />
              <span>Memória RAM (VPS)</span>
            </span>
            <span style={{ fontSize: '0.74rem', fontWeight: 700, padding: '0.2rem 0.65rem', borderRadius: '999px', backgroundColor: ramStatus.bg, color: ramStatus.color }}>
              • {ramStatus.label}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.45rem', flexWrap: 'wrap' }}>
            <span data-testid="infra-ram-used" style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0f172a' }}>
              {hardware.ram_used_gb.toFixed(2)} GB
            </span>
            <span style={{ fontSize: '0.92rem', color: '#64748b' }}>
              / {hardware.ram_total_gb.toFixed(2)} GB
            </span>
            <span style={{ fontSize: '0.95rem', fontWeight: 700, color: '#0284c7' }}>
              ({hardware.ram_percent.toFixed(1)}%)
            </span>
          </div>

          <div style={{ width: '100%', height: '8px', borderRadius: '999px', backgroundColor: '#e2e8f0', overflow: 'hidden' }}>
            <div
              style={{
                width: `${Math.min(100, hardware.ram_percent)}%`,
                height: '100%',
                borderRadius: '999px',
                backgroundColor: ramStatus.bar,
                transition: 'width 0.3s ease',
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#64748b' }}>
            <span>
              Resta livre: <strong style={{ color: '#0f172a' }}>{hardware.ram_free_gb.toFixed(2)} GB</strong>
            </span>
            <span>
              Contêiner API: <strong style={{ color: '#0f172a' }}>{hardware.api_container_ram_mb.toFixed(1)} MB</strong>
            </span>
          </div>
        </div>

        {/* Card Processamento (CPU) */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, fontSize: '0.92rem', color: '#334155' }}>
              <Cpu size={17} color="#0284c7" />
              <span>Processamento (CPU)</span>
            </span>
            <span style={{ fontSize: '0.74rem', fontWeight: 700, padding: '0.2rem 0.65rem', borderRadius: '999px', backgroundColor: cpuStatus.bg, color: cpuStatus.color }}>
              • {cpuStatus.label === 'Saudável' ? 'Normal' : cpuStatus.label}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span data-testid="infra-cpu-percent" style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0f172a' }}>
              {hardware.cpu_percent.toFixed(1)}%
            </span>
            <span style={{ fontSize: '0.9rem', color: '#64748b' }}>
              ({hardware.cpu_cores} {hardware.cpu_cores === 1 ? 'vCPU disponível' : 'vCPUs disponíveis'})
            </span>
          </div>

          <div style={{ width: '100%', height: '8px', borderRadius: '999px', backgroundColor: '#e2e8f0', overflow: 'hidden' }}>
            <div
              style={{
                width: `${Math.min(100, hardware.cpu_percent)}%`,
                height: '100%',
                borderRadius: '999px',
                backgroundColor: cpuStatus.bar,
                transition: 'width 0.3s ease',
              }}
            />
          </div>

          <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
            Alerta dispara quando o uso sustentado passar de{' '}
            <strong style={{ color: '#0f172a' }}>{alerts_summary.cpu_threshold_percent}%</strong>.
          </div>
        </div>

        {/* Card Maiores Picos de Hardware (24h) */}
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, fontSize: '0.92rem', color: '#334155' }}>
              <Zap size={17} color="#d97706" />
              <span>Maiores Picos de Hardware (24h)</span>
            </span>
            <span style={{ fontSize: '0.74rem', fontWeight: 700, padding: '0.2rem 0.65rem', borderRadius: '999px', backgroundColor: '#fef3c7', color: '#b45309' }}>
              Hoje
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ color: '#475569' }}>Pico Máximo de RAM:</span>
                <strong style={{ color: '#0f172a' }}>
                  {peaks_today.max_ram_percent.toFixed(1)}% ({peaks_today.max_ram_used_gb.toFixed(2)} GB)
                </strong>
              </div>
              <div style={{ fontSize: '0.76rem', color: '#94a3b8', marginTop: '0.15rem' }}>
                Registrado em: {peaks_today.max_ram_at_brt || '—'} (Horário de Brasília)
              </div>
            </div>

            <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '0.65rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ color: '#475569' }}>Pico Máximo de CPU:</span>
                <strong style={{ color: '#0f172a' }}>{peaks_today.max_cpu_percent.toFixed(1)}%</strong>
              </div>
              <div style={{ fontSize: '0.76rem', color: '#94a3b8', marginTop: '0.15rem' }}>
                Registrado em: {peaks_today.max_cpu_at_brt || '—'} (Horário de Brasília)
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Diretrizes de Infraestrutura */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          border: '1px solid #e2e8f0',
          padding: '1.15rem 1.4rem',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '0.75rem',
        }}
      >
        <ShieldCheck size={20} color="#0284c7" style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <strong style={{ display: 'block', fontSize: '0.92rem', color: '#0f172a', marginBottom: '0.25rem' }}>
            Diretrizes de Infraestrutura do Servidor
          </strong>
          <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748b', lineHeight: 1.55 }}>
            Todos os horários de picos acima seguem o <strong style={{ color: '#334155' }}>Horário Oficial de Brasília (UTC-3)</strong>. Caso o consumo de memória RAM passe do limite configurado (
            <strong style={{ color: '#334155' }}>{alerts_summary.ram_threshold_percent}%</strong>), um alerta será disparado automaticamente para o Webhook configurado para evitar sobrecarga por falta de memória (OOM Killer).
          </p>
        </div>
      </div>
    </div>
  )
}
