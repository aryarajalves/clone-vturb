import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, renderHook } from '@testing-library/react'
import { VslPartsConfigPanel } from '../components/video-detail/metrics/VslPartsConfigPanel'
import { VTurbRetentionChart } from '../components/video-detail/metrics/VTurbRetentionChart'
import { useVideoTelemetry } from '../hooks/useVideoTelemetry'
import type { Video, VideoMetrics } from '../types/video'
import * as api from '../services/api'

const baseVideo: Video = {
  id: 'vid-vsl-parts-1',
  title: 'VSL Partes',
  video_url: 'https://cdn.exemplo.com/vsl.mp4',
  duration: 300,
  player_settings: {
    primary_color: '#4f46e5',
    autoplay: false,
    show_controls: true,
    cta_enabled: true,
    cta_time: 0,
    cta_text: 'Comprar',
    cta_link: 'https://checkout.com',
  },
  created_at: '2026-11-01T12:00:00Z',
  updated_at: '2026-11-01T12:00:00Z',
}

describe('Partes da VSL - Painel Recolhível, Gráfico e Telemetria', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('VslPartsConfigPanel inicia recolhido, aplica modelo, valida duplicidade e salva partes ordenadas com Oferta sincronizada', async () => {
    const showToast = vi.fn()
    const onSaved = vi.fn()
    const updateSpy = vi.spyOn(api, 'updateVideo').mockResolvedValue({
      ...baseVideo,
      player_settings: {
        ...baseVideo.player_settings,
        cta_time: 225,
      },
    })

    render(<VslPartsConfigPanel video={baseVideo} onSaved={onSaved} showToast={showToast} />)

    // Inicia recolhido
    expect(screen.getByTestId('vsl-parts-panel-card')).toBeInTheDocument()
    expect(screen.queryByTestId('vsl-parts-panel-body')).not.toBeInTheDocument()

    // Expande ao clicar
    fireEvent.click(screen.getByTestId('vsl-parts-toggle-btn'))
    expect(screen.getByTestId('vsl-parts-panel-body')).toBeInTheDocument()

    // Aplica modelo VSL e adiciona nova parte personalizada
    fireEvent.click(screen.getByTestId('vsl-parts-apply-template-btn'))
    expect(screen.getByTestId('vsl-part-name-0')).toHaveValue('Lead')
    expect(screen.getByTestId('vsl-part-name-3')).toHaveValue('Oferta')

    // Edita nome da 1ª parte e marca a 2ª como oferta exclusiva
    fireEvent.change(screen.getByTestId('vsl-part-name-0'), { target: { value: 'Gancho Inicial' } })
    fireEvent.click(screen.getByTestId('vsl-part-offer-1'))
    expect(screen.getByTestId('vsl-part-offer-1')).toHaveTextContent('Oferta (CTA)')
    expect(screen.getByTestId('vsl-part-offer-3')).toHaveTextContent('Marcar Oferta')

    // Volta oferta para a 4ª parte e força horário duplicado para testar validação
    fireEvent.click(screen.getByTestId('vsl-part-offer-3'))
    fireEvent.change(screen.getByTestId('vsl-part-min-1'), { target: { value: '0' } })
    fireEvent.change(screen.getByTestId('vsl-part-sec-1'), { target: { value: '0' } })
    fireEvent.click(screen.getByTestId('vsl-parts-save-btn'))
    expect(showToast).toHaveBeenCalledWith('Cada parte precisa ter um horário de início diferente.')
    expect(updateSpy).not.toHaveBeenCalled()

    // Corrige horário da 2ª parte (00:45) e salva
    fireEvent.change(screen.getByTestId('vsl-part-sec-1'), { target: { value: '45' } })
    fireEvent.click(screen.getByTestId('vsl-parts-save-btn'))

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(baseVideo.id, {
        player_settings: expect.objectContaining({
          cta_time: 225,
          vsl_parts: expect.arrayContaining([
            expect.objectContaining({ name: 'Gancho Inicial', start_seconds: 0, is_offer: false }),
            expect.objectContaining({ name: 'História', start_seconds: 45, is_offer: false }),
            expect.objectContaining({ name: 'Oferta', start_seconds: 225, is_offer: true }),
          ]),
        }),
      })
      expect(onSaved).toHaveBeenCalled()
      expect(showToast).toHaveBeenCalledWith('Partes da VSL salvas com sucesso!')
    })
  })

  it('VTurbRetentionChart exibe divisórias, faixa de retenção geral por parte, navegação por clique e parte no tooltip', () => {
    const metricsWithParts: VideoMetrics = {
      video_id: baseVideo.id,
      total_impressions: 200,
      unique_impressions: 160,
      total_plays: 100,
      unique_plays: 100,
      play_rate: 50,
      total_clicks: 10,
      ctr: 10,
      avg_watch_time_seconds: 130,
      retention: { '25%': 80, '50%': 50, '75%': 30, '100%': 15 },
      vsl_parts_metrics: [
        {
          id: 'p-lead',
          name: 'Lead',
          start_seconds: 0,
          end_seconds: 60,
          start_formatted: '00:00',
          end_formatted: '01:00',
          is_offer: false,
          color: '#22c55e',
          audience_reached: 100,
          retention_percent: 100,
        },
        {
          id: 'p-historia',
          name: 'História',
          start_seconds: 60,
          end_seconds: 180,
          start_formatted: '01:00',
          end_formatted: '03:00',
          is_offer: false,
          color: '#38bdf8',
          audience_reached: 72,
          retention_percent: 72,
        },
        {
          id: 'p-oferta',
          name: 'Oferta',
          start_seconds: 240,
          end_seconds: 300,
          start_formatted: '04:00',
          end_formatted: '05:00',
          is_offer: true,
          color: '#f59e0b',
          audience_reached: 28,
          retention_percent: 28,
        },
      ],
    }

    render(<VTurbRetentionChart video={baseVideo} metrics={metricsWithParts} />)

    // Marcadores no gráfico e faixa de partes integrada
    expect(screen.getByTestId('chart-part-marker-line-p-historia')).toBeInTheDocument()
    expect(screen.getByTestId('chart-part-badge-p-oferta')).toHaveTextContent('🎯 Oferta · 28%')

    const strip = screen.getByTestId('chart-vsl-parts-strip')
    expect(strip).toBeInTheDocument()
    expect(screen.getByTestId('chart-vsl-part-item-p-historia')).toHaveTextContent('72%')
    expect(screen.getByTestId('chart-vsl-part-item-p-historia')).toHaveTextContent('01:00 – 03:00')

    // Clicar no card da Oferta move o scrubber para 80% (240/300) e atualiza tooltip
    fireEvent.click(screen.getByTestId('chart-vsl-part-item-p-oferta'))
    expect(screen.getByTestId('vturb-tooltip-header')).toHaveTextContent('04:00 - 80%')
    expect(screen.getByTestId('vturb-tooltip-part')).toHaveTextContent('🎯 Oferta')
  })

  it('useVideoTelemetry envia watch_progress ao cruzar parte configurada e bloqueia em Smart Autoplay mudo', () => {
    const telemetrySpy = vi.spyOn(api, 'sendTelemetryEvent').mockResolvedValue()
    const videoWithParts: Video = {
      ...baseVideo,
      player_settings: {
        ...baseVideo.player_settings,
        vsl_parts: [
          { id: 'p1', name: 'Lead', start_seconds: 0 },
          { id: 'p2', name: 'História', start_seconds: 12 },
        ],
      },
    }

    const { result } = renderHook(() =>
      useVideoTelemetry({
        video: videoWithParts,
        videoId: videoWithParts.id,
        visitorId: 'vis-parts-1',
        setShowCta: vi.fn(),
      })
    )

    // Enquanto Smart Autoplay mudo estiver ativo, nada deve ser enviado
    result.current.handleTimeUpdateProgress(15, 300, true)
    expect(telemetrySpy).not.toHaveBeenCalled()

    // Com reprodução real, ao cruzar segundo 12 da parte História, envia watch_progress
    result.current.handleTimeUpdateProgress(12.4, 300, false)
    expect(telemetrySpy).toHaveBeenCalledWith(
      videoWithParts.id,
      expect.objectContaining({
        event_type: 'watch_progress',
        watch_time_seconds: 12,
        session_id: 'vis-parts-1',
      })
    )
  })
})
