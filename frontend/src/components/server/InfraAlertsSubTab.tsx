import React, { useState, useEffect } from 'react'
import { Bell, Send, Save, Loader2 } from 'lucide-react'
import type { InfraAlertConfig } from '../../types/infra'
import { updateInfraAlertConfig, testInfraWebhook } from '../../services/infraApi'

interface InfraAlertsSubTabProps {
  config: InfraAlertConfig
  onConfigUpdated: (updated: InfraAlertConfig) => void
  showToast: (msg: string) => void
}

export const InfraAlertsSubTab: React.FC<InfraAlertsSubTabProps> = ({
  config,
  onConfigUpdated,
  showToast,
}) => {
  const [poolEnabled, setPoolEnabled] = useState(config.pool_alert_enabled)
  const [poolThreshold, setPoolThreshold] = useState(config.pool_threshold_percent)
  const [ramEnabled, setRamEnabled] = useState(config.ram_alert_enabled)
  const [ramThreshold, setRamThreshold] = useState(config.ram_threshold_percent)
  const [cpuEnabled, setCpuEnabled] = useState(config.cpu_alert_enabled)
  const [cpuThreshold, setCpuThreshold] = useState(config.cpu_threshold_percent)
  const [cooldownMinutes, setCooldownMinutes] = useState(config.cooldown_minutes)
  const [webhookUrl, setWebhookUrl] = useState(config.webhook_url || '')

  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)

  useEffect(() => {
    setPoolEnabled(config.pool_alert_enabled)
    setPoolThreshold(config.pool_threshold_percent)
    setRamEnabled(config.ram_alert_enabled)
    setRamThreshold(config.ram_threshold_percent)
    setCpuEnabled(config.cpu_alert_enabled)
    setCpuThreshold(config.cpu_threshold_percent)
    setCooldownMinutes(config.cooldown_minutes)
    setWebhookUrl(config.webhook_url || '')
  }, [config])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      setSaving(true)
      const updated = await updateInfraAlertConfig({
        pool_alert_enabled: poolEnabled,
        pool_threshold_percent: poolThreshold,
        ram_alert_enabled: ramEnabled,
        ram_threshold_percent: ramThreshold,
        cpu_alert_enabled: cpuEnabled,
        cpu_threshold_percent: cpuThreshold,
        cooldown_minutes: cooldownMinutes,
        webhook_url: webhookUrl.trim(),
      })
      onConfigUpdated(updated)
      showToast('Configurações de alerta salvas com sucesso!')
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar configurações de alerta.'
      showToast(msg)
    } finally {
      setSaving(false)
    }
  }

  const handleTestWebhook = async () => {
    if (!webhookUrl.trim()) {
      showToast('Informe a URL do Webhook antes de testar.')
      return
    }
    try {
      setTesting(true)
      const res = await testInfraWebhook(webhookUrl.trim())
      showToast(res.message)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao testar Webhook.'
      showToast(msg)
    } finally {
      setTesting(false)
    }
  }

  const sliderBoxStyle: React.CSSProperties = {
    backgroundColor: '#f8fafc',
    border: '1px solid #e2e8f0',
    borderRadius: '12px',
    padding: '1rem 1.15rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.65rem',
  }

  return (
    <form
      data-testid="infra-alerts-subtab"
      onSubmit={handleSave}
      autoComplete="off"
      style={{
        backgroundColor: '#ffffff',
        borderRadius: '16px',
        border: '1px solid #e2e8f0',
        padding: '1.5rem',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.35rem',
      }}
    >
      {/* Cabeçalho */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <div
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '12px',
            backgroundColor: '#e0f2fe',
            color: '#0284c7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Bell size={20} />
        </div>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#0f172a' }}>
            Central de Notificações e Webhooks
          </h3>
          <span style={{ fontSize: '0.84rem', color: '#64748b' }}>
            Ajuste as porcentagens de disparo para Conexões, RAM e CPU, e conecte seu Webhook (Discord, n8n, Slack, WhatsApp).
          </span>
        </div>
      </div>

      {/* 3 Sliders de Limite */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
        {/* Pool Banco */}
        <div style={sliderBoxStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, fontSize: '0.88rem', color: '#0f172a', cursor: 'pointer' }}>
              <input
                type="checkbox"
                data-testid="checkbox-alert-pool"
                checked={poolEnabled}
                onChange={(e) => setPoolEnabled(e.target.checked)}
              />
              <span>Alerta Pool Banco</span>
            </label>
            <strong style={{ color: '#0284c7', fontSize: '0.95rem' }}>{poolThreshold}%</strong>
          </div>
          <input
            type="range"
            data-testid="slider-alert-pool"
            min={20}
            max={95}
            step={5}
            value={poolThreshold}
            disabled={!poolEnabled}
            onChange={(e) => setPoolThreshold(Number(e.target.value))}
            style={{ width: '100%', accentColor: '#0284c7', cursor: poolEnabled ? 'pointer' : 'not-allowed' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.73rem', color: '#64748b' }}>
            <span>20% (Sensível)</span>
            <span>60% (Recomendado)</span>
            <span>95% (Crítico)</span>
          </div>
        </div>

        {/* RAM VPS */}
        <div style={sliderBoxStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, fontSize: '0.88rem', color: '#0f172a', cursor: 'pointer' }}>
              <input
                type="checkbox"
                data-testid="checkbox-alert-ram"
                checked={ramEnabled}
                onChange={(e) => setRamEnabled(e.target.checked)}
              />
              <span>Alerta de RAM (VPS)</span>
            </label>
            <strong style={{ color: '#0284c7', fontSize: '0.95rem' }}>{ramThreshold}%</strong>
          </div>
          <input
            type="range"
            data-testid="slider-alert-ram"
            min={50}
            max={95}
            step={5}
            value={ramThreshold}
            disabled={!ramEnabled}
            onChange={(e) => setRamThreshold(Number(e.target.value))}
            style={{ width: '100%', accentColor: '#0284c7', cursor: ramEnabled ? 'pointer' : 'not-allowed' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.73rem', color: '#64748b' }}>
            <span>50%</span>
            <span>80% (Recomendado)</span>
            <span>95% (Risco OOM)</span>
          </div>
        </div>

        {/* CPU */}
        <div style={sliderBoxStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, fontSize: '0.88rem', color: '#0f172a', cursor: 'pointer' }}>
              <input
                type="checkbox"
                data-testid="checkbox-alert-cpu"
                checked={cpuEnabled}
                onChange={(e) => setCpuEnabled(e.target.checked)}
              />
              <span>Alerta de CPU</span>
            </label>
            <strong style={{ color: '#0284c7', fontSize: '0.95rem' }}>{cpuThreshold}%</strong>
          </div>
          <input
            type="range"
            data-testid="slider-alert-cpu"
            min={50}
            max={95}
            step={5}
            value={cpuThreshold}
            disabled={!cpuEnabled}
            onChange={(e) => setCpuThreshold(Number(e.target.value))}
            style={{ width: '100%', accentColor: '#0284c7', cursor: cpuEnabled ? 'pointer' : 'not-allowed' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.73rem', color: '#64748b' }}>
            <span>50%</span>
            <span>85% (Recomendado)</span>
            <span>95% (Gargalo)</span>
          </div>
        </div>
      </div>

      {/* Cooldown Anti-Spam */}
      <div style={{ maxWidth: '360px' }}>
        <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: '#334155', marginBottom: '0.4rem' }}>
          Intervalo Anti-Spam (Cooldown)
        </label>
        <select
          data-testid="select-alert-cooldown"
          value={cooldownMinutes}
          onChange={(e) => setCooldownMinutes(Number(e.target.value))}
          style={{
            width: '100%',
            padding: '0.6rem 0.85rem',
            borderRadius: '8px',
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            color: '#0f172a',
            fontSize: '0.88rem',
            fontWeight: 500,
            cursor: 'pointer',
          }}
        >
          <option value={5}>5 minutos</option>
          <option value={15}>15 minutos (Recomendado)</option>
          <option value={30}>30 minutos</option>
          <option value={60}>60 minutos</option>
        </select>
        <span style={{ display: 'block', fontSize: '0.76rem', color: '#64748b', marginTop: '0.3rem' }}>
          Evita flood de alertas caso a alta carga persista por muito tempo.
        </span>
      </div>

      {/* URL do Webhook + Testar */}
      <div>
        <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: '#334155', marginBottom: '0.4rem' }}>
          URL do Webhook de Notificação
        </label>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <input
            type="url"
            name="infra_webhook_endpoint"
            autoComplete="off"
            data-testid="input-alert-webhook-url"
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            placeholder="https://webhook.site/seu-endpoint"
            style={{
              flex: 1,
              minWidth: '240px',
              padding: '0.65rem 0.9rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '0.88rem',
              color: '#0f172a',
              backgroundColor: '#ffffff',
              outline: 'none',
            }}
          />
          <button
            type="button"
            data-testid="btn-test-webhook"
            onClick={handleTestWebhook}
            disabled={testing || !webhookUrl.trim()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '0.65rem 1.15rem',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: testing || !webhookUrl.trim() ? '#94a3b8' : '#334155',
              fontSize: '0.86rem',
              fontWeight: 600,
              cursor: testing || !webhookUrl.trim() ? 'not-allowed' : 'pointer',
            }}
          >
            {testing ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
            <span>{testing ? 'Enviando...' : 'Testar Webhook'}</span>
          </button>
        </div>
      </div>

      {/* Botão Salvar */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '0.75rem', borderTop: '1px solid #f1f5f9' }}>
        <button
          type="submit"
          data-testid="btn-save-alert-config"
          disabled={saving}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.68rem 1.35rem',
            borderRadius: '10px',
            border: 'none',
            backgroundColor: '#0284c7',
            color: '#ffffff',
            fontSize: '0.88rem',
            fontWeight: 600,
            cursor: saving ? 'not-allowed' : 'pointer',
            boxShadow: '0 2px 6px rgba(2, 132, 199, 0.25)',
          }}
        >
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          <span>{saving ? 'Salvando...' : 'Salvar Configurações'}</span>
        </button>
      </div>
    </form>
  )
}
