import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { VTurbRetentionChart } from '../components/video-detail/metrics/VTurbRetentionChart'
import type { Video, VideoMetrics } from '../types/video'

describe('VTurbRetentionChart - Gráfico Oficial VTurb com Vídeo Centralizado', () => {
  const mockVideo: Video = {
    id: 'vid-vturb-chart-123',
    title: 'video03.mp4',
    video_url: 'https://cdn.vturb.com/videos/video03.mp4',
    thumbnail_url: 'https://s3.us-east-005.backblazeb2.com/vturb-bucket/thumbnails/video03.jpg',
    duration: 147, // 02:27
    player_settings: {
      primary_color: '#4f46e5',
      autoplay: false,
      show_controls: true,
      cta_enabled: false,
      cta_time: 0,
      cta_text: 'Comprar Agora',
      cta_link: 'https://exemplo.com',
    },
    created_at: '2026-09-15T12:00:00Z',
    updated_at: '2026-09-15T12:00:00Z',
  }

  const mockHourlyList = Array.from({ length: 24 }, (_, i) => ({
    hour: i,
    label: `${String(i).padStart(2, '0')}:00`,
    impressions: i === 19 ? 50 : 10,
    plays: i === 19 ? 35 : 5,
    clicks: 2,
  }))

  const mockMetrics: VideoMetrics = {
    video_id: mockVideo.id,
    period: 'all',
    total_impressions: 250,
    unique_impressions: 180,
    total_plays: 120,
    unique_plays: 95,
    play_rate: 48.0,
    total_clicks: 25,
    ctr: 20.8,
    avg_watch_time_seconds: 45,
    retention: { '25%': 90, '50%': 60, '75%': 40, '100%': 20 },
    hourly_distribution: mockHourlyList,
    peak_hour: {
      hour: 19,
      label: '19:00 - 20:00',
      impressions: 50,
      plays: 35,
      total_activity: 85,
    },
  }

  it('renderiza o container do gráfico e abas de navegação sem thumbnail de fundo', () => {
    render(<VTurbRetentionChart video={mockVideo} metrics={mockMetrics} />)

    // 1. Container do gráfico
    expect(screen.getByTestId('vturb-retention-chart')).toBeInTheDocument()

    // 2. Abas principais visíveis + botão dropdown "Mais opções"
    expect(screen.getByTestId('vturb-tab-retention')).toBeInTheDocument()
    expect(screen.getByTestId('vturb-tab-hourly')).toBeInTheDocument()
    expect(screen.getByTestId('vturb-tab-leads')).toBeInTheDocument()
    expect(screen.getByTestId('vturb-tab-more-btn')).toHaveTextContent('Mais opções')
    expect(screen.getByTestId('vturb-toggle-conversions')).toBeInTheDocument()

    // 3. Abas secundárias permanecem ocultas dentro do dropdown até o clique
    expect(screen.queryByTestId('vturb-tab-more-menu')).not.toBeInTheDocument()
    expect(screen.queryByTestId('vturb-tab-devices')).not.toBeInTheDocument()
    expect(screen.queryByTestId('vturb-tab-countries')).not.toBeInTheDocument()

    // 4. Garante que nenhuma thumbnail é exibida no fundo do gráfico
    expect(screen.queryByTestId('vturb-chart-video-thumbnail')).not.toBeInTheDocument()
    expect(screen.getByTestId('vturb-chart-canvas').querySelector('img')).toBeNull()
  })

  it('renderiza os eixos Y (0-100%), X (baseado na duração do vídeo) e curva neon verde', () => {
    render(<VTurbRetentionChart video={mockVideo} metrics={mockMetrics} />)

    // 1. Eixo Y com porcentagens
    expect(screen.getByText('100%')).toBeInTheDocument()
    expect(screen.getByText('80%')).toBeInTheDocument()
    expect(screen.getByText('0%')).toBeInTheDocument()

    // 2. Eixo X com marcas de tempo da duração do vídeo (147s -> 02:27)
    const xAxis = screen.getByTestId('vturb-chart-x-axis')
    expect(xAxis).toHaveTextContent('00:00')
    expect(xAxis).toHaveTextContent('02:27')

    // 3. Curva SVG neon verde
    expect(screen.getByTestId('vturb-neon-retention-curve')).toBeInTheDocument()
  })

  it('renderiza scrubber vertical tracejado com ponto verde e tooltip detalhado com audiência e retenção apenas com mouse sobre o gráfico', () => {
    render(<VTurbRetentionChart video={mockVideo} metrics={mockMetrics} />)

    const canvas = screen.getByTestId('vturb-chart-canvas')

    // 1. Com o mouse fora do gráfico inicialmente, scrubber e tooltip ficam ocultos
    expect(screen.queryByTestId('vturb-chart-scrubber')).not.toBeInTheDocument()
    expect(screen.queryByTestId('vturb-chart-tooltip')).not.toBeInTheDocument()

    // 2. Ao entrar com o mouse no gráfico, exibe scrubber, ponto verde e tooltip
    fireEvent.mouseEnter(canvas)

    expect(screen.getByTestId('vturb-chart-scrubber')).toBeInTheDocument()
    const dot = screen.getByTestId('vturb-chart-dot')
    expect(dot).toBeInTheDocument()
    expect(dot.style.transform).toBe('translate(-50%, -50%)')
    expect(dot.style.left).toBe('0px')

    const tooltip = screen.getByTestId('vturb-chart-tooltip')
    expect(tooltip).toBeInTheDocument()
    expect(screen.getByTestId('vturb-tooltip-header')).toBeInTheDocument()
    expect(screen.getByTestId('vturb-tooltip-audience')).toBeInTheDocument()
    expect(screen.getByTestId('vturb-tooltip-retention')).toBeInTheDocument()

    // 3. Ao tirar o mouse do gráfico, scrubber e tooltip somem novamente
    fireEvent.mouseLeave(canvas)
    expect(screen.queryByTestId('vturb-chart-scrubber')).not.toBeInTheDocument()
    expect(screen.queryByTestId('vturb-chart-tooltip')).not.toBeInTheDocument()
  })

  it('atualiza posição do scrubber e dados do tooltip ao mover o mouse pelo canvas', () => {
    render(<VTurbRetentionChart video={mockVideo} metrics={mockMetrics} />)

    const canvas = screen.getByTestId('vturb-chart-canvas')
    
    // Simula getBoundingClientRect
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      width: 500,
      height: 260,
      left: 0,
      top: 0,
      right: 500,
      bottom: 260,
      x: 0,
      y: 0,
      toJSON: () => {},
    })

    // Move mouse para 50% do canvas (x = 250)
    fireEvent.mouseMove(canvas, { clientX: 250 })

    const header = screen.getByTestId('vturb-tooltip-header')
    expect(header).toHaveTextContent('50%')
  })

  it('permite alternar para a aba de Melhores Horários (24h) e exibe horários no eixo X', () => {
    render(<VTurbRetentionChart video={mockVideo} metrics={mockMetrics} />)

    const hourlyTab = screen.getByTestId('vturb-tab-hourly')
    fireEvent.click(hourlyTab)

    // Eixo X deve mostrar horários do dia
    const xAxis = screen.getByTestId('vturb-chart-x-axis')
    expect(xAxis).toHaveTextContent('00:00')
    expect(xAxis).toHaveTextContent('12:00')
    expect(xAxis).toHaveTextContent('23:00')

    // Thumbnail permanece ausente também na aba horária
    expect(screen.queryByTestId('vturb-chart-video-thumbnail')).not.toBeInTheDocument()
  })

  it('permite alternar para aba Dispositivos pelo dropdown Mais opções e exibe painel detalhado de breakdown', () => {
    render(<VTurbRetentionChart video={mockVideo} metrics={mockMetrics} />)

    const moreBtn = screen.getByTestId('vturb-tab-more-btn')
    fireEvent.click(moreBtn)

    expect(screen.getByTestId('vturb-tab-more-menu')).toBeInTheDocument()
    expect(screen.getByTestId('vturb-tab-countries')).toBeInTheDocument()
    expect(screen.getByTestId('vturb-tab-devices')).toBeInTheDocument()
    expect(screen.getByTestId('vturb-tab-os')).toBeInTheDocument()
    expect(screen.getByTestId('vturb-tab-browsers')).toBeInTheDocument()
    expect(screen.getByTestId('vturb-tab-traffic')).toBeInTheDocument()

    const devicesTab = screen.getByTestId('vturb-tab-devices')
    fireEvent.click(devicesTab)

    expect(screen.queryByTestId('vturb-tab-more-menu')).not.toBeInTheDocument()
    expect(screen.getByTestId('vturb-tab-more-btn')).toHaveTextContent('Dispositivos')
    expect(screen.getByTestId('vturb-panel-devices')).toBeInTheDocument()
    expect(screen.getByText(/Celular \(Mobile\)/i)).toBeInTheDocument()
    expect(screen.getByText(/Desktop \(Computador\)/i)).toBeInTheDocument()
  })

  it('fecha o dropdown Mais opções ao pressionar Escape ou clicar fora e restaura o rótulo ao voltar para aba principal', () => {
    render(<VTurbRetentionChart video={mockVideo} metrics={mockMetrics} />)

    // Abre e fecha com Escape
    fireEvent.click(screen.getByTestId('vturb-tab-more-btn'))
    expect(screen.getByTestId('vturb-tab-more-menu')).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByTestId('vturb-tab-more-menu')).not.toBeInTheDocument()

    // Abre e fecha clicando fora (no container externo)
    fireEvent.click(screen.getByTestId('vturb-tab-more-btn'))
    expect(screen.getByTestId('vturb-tab-more-menu')).toBeInTheDocument()
    fireEvent.mouseDown(screen.getByTestId('vturb-retention-chart'))
    expect(screen.queryByTestId('vturb-tab-more-menu')).not.toBeInTheDocument()

    // Seleciona uma opção do dropdown e depois volta para aba principal
    fireEvent.click(screen.getByTestId('vturb-tab-more-btn'))
    fireEvent.click(screen.getByTestId('vturb-tab-countries'))
    expect(screen.getByTestId('vturb-tab-more-btn')).toHaveTextContent('Países')

    fireEvent.click(screen.getByTestId('vturb-tab-retention'))
    expect(screen.getByTestId('vturb-tab-more-btn')).toHaveTextContent('Mais opções')
  })

  it('renderiza normalmente o gráfico mesmo quando o vídeo não possui thumbnail', () => {
    const videoSemThumb: Video = {
      ...mockVideo,
      thumbnail_url: undefined,
    }

    render(<VTurbRetentionChart video={videoSemThumb} metrics={mockMetrics} />)

    expect(screen.getByTestId('vturb-chart-canvas')).toBeInTheDocument()
    expect(screen.getByTestId('vturb-neon-retention-curve')).toBeInTheDocument()
    expect(screen.queryByTestId('vturb-chart-video-thumbnail')).not.toBeInTheDocument()
  })

  it('exibe corretamente o tempo total no eixo X para vídeos longos (ex: 5 minutos / 300s)', () => {
    const video5Min: Video = {
      ...mockVideo,
      duration: 300, // 5 minutos
    }

    render(<VTurbRetentionChart video={video5Min} metrics={mockMetrics} />)

    const xAxis = screen.getByTestId('vturb-chart-x-axis')
    expect(xAxis).toHaveTextContent('00:00')
    expect(xAxis).toHaveTextContent('05:00')
  })

  it('renderiza marcador vertical tracejado e badge de oferta quando o momento do CTA está configurado', () => {
    const videoWithCta: Video = {
      ...mockVideo,
      player_settings: {
        ...mockVideo.player_settings,
        cta_time: 60, // 01:00
      },
    }
    const metricsWithCta: VideoMetrics = {
      ...mockMetrics,
      cta_metric: {
        cta_time_seconds: 60,
        cta_time_formatted: '01:00',
        audience_reached: 50,
        retention_percent: 52.6,
      },
    }

    render(<VTurbRetentionChart video={videoWithCta} metrics={metricsWithCta} />)

    expect(screen.getByTestId('chart-cta-marker-line')).toBeInTheDocument()
    expect(screen.getByTestId('chart-cta-badge')).toHaveTextContent('🎯 Oferta 01:00')
  })

  it('exibe dados idênticos ao card de CTA no tooltip ao posicionar o cursor no ponto da oferta', () => {
    // Duração de 100s, CTA em 50s => exatamente 50%
    const videoWithCta: Video = {
      ...mockVideo,
      duration: 100,
      player_settings: {
        ...mockVideo.player_settings,
        cta_time: 50,
      },
    }
    const metricsWithCta: VideoMetrics = {
      ...mockMetrics,
      cta_metric: {
        cta_time_seconds: 50,
        cta_time_formatted: '00:50',
        audience_reached: 2,
        retention_percent: 5.26,
      },
    }

    render(<VTurbRetentionChart video={videoWithCta} metrics={metricsWithCta} />)

    const canvas = screen.getByTestId('vturb-chart-canvas')
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      width: 500,
      height: 260,
      left: 0,
      top: 0,
      right: 500,
      bottom: 260,
      x: 0,
      y: 0,
      toJSON: () => {},
    })

    // Move mouse para 50% do gráfico (x = 250)
    fireEvent.mouseMove(canvas, { clientX: 250 })

    const header = screen.getByTestId('vturb-tooltip-header')
    expect(header).toHaveTextContent('🎯 Oferta')

    const audience = screen.getByTestId('vturb-tooltip-audience')
    expect(audience).toHaveTextContent('2')

    const retention = screen.getByTestId('vturb-tooltip-retention')
    expect(retention).toHaveTextContent('5,26%')
  })

  it('não exibe thumbnail no gráfico nem em vídeos 16:9 nem em vídeos verticais 9:16', () => {
    const { unmount } = render(<VTurbRetentionChart video={mockVideo} metrics={mockMetrics} />)
    expect(screen.queryByTestId('vturb-chart-video-thumbnail')).not.toBeInTheDocument()
    unmount()

    const verticalVideo: Video = {
      ...mockVideo,
      player_settings: {
        ...mockVideo.player_settings,
        aspect_ratio: '9:16',
      },
    }
    render(<VTurbRetentionChart video={verticalVideo} metrics={mockMetrics} />)
    expect(screen.queryByTestId('vturb-chart-video-thumbnail')).not.toBeInTheDocument()
  })
})


