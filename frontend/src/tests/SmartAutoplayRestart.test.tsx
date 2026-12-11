import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react'
import { EmbedPlayer } from '../components/EmbedPlayer'
import { VideoSmartAutoplayTab } from '../components/video-detail/VideoSmartAutoplayTab'
import type { Video } from '../types/video'

describe('SmartAutoplay e Autoplay Direto - Reiniciar do início (00:00) ao desmutar', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('reinicia o vídeo para currentTime = 0 ao clicar no overlay Smart Autoplay quando restart_on_unmute está omitido ou true', async () => {
    const mockVideo: Video = {
      id: 'vid-restart-default',
      title: 'VSL Smart Restart',
      video_url: 'https://cdn.exemplo.com/vsl.mp4',
      duration: 120,
      player_settings: {
        primary_color: '#6366f1',
        autoplay: false,
        show_controls: true,
        cta_enabled: false,
        cta_time: 0,
        cta_text: 'Comprar',
        cta_link: 'https://exemplo.com',
        smart_autoplay: {
          enabled: true,
          mode: 'smart',
        },
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockVideo,
    }) as any

    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined)

    const { container } = render(<EmbedPlayer videoId="vid-restart-default" />)

    await waitFor(() => {
      expect(screen.getByTestId('smart-autoplay-unmute-btn')).toBeInTheDocument()
    }, { timeout: 3000 })

    const videoEl = container.querySelector('video') as HTMLVideoElement
    videoEl.currentTime = 12
    expect(videoEl.muted).toBe(true)

    await act(async () => {
      fireEvent.click(screen.getByTestId('smart-autoplay-unmute-btn'))
    })

    expect(videoEl.currentTime).toBe(0)
    expect(videoEl.muted).toBe(false)
  })

  it('preserva o tempo atual quando restart_on_unmute está explicitamente false no Smart Autoplay', async () => {
    const mockVideo: Video = {
      id: 'vid-no-restart',
      title: 'VSL Sem Restart',
      video_url: 'https://cdn.exemplo.com/vsl.mp4',
      duration: 120,
      player_settings: {
        primary_color: '#6366f1',
        autoplay: false,
        show_controls: true,
        cta_enabled: false,
        cta_time: 0,
        cta_text: 'Comprar',
        cta_link: 'https://exemplo.com',
        smart_autoplay: {
          enabled: true,
          mode: 'smart',
          restart_on_unmute: false,
        },
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockVideo,
    }) as any

    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined)

    const { container } = render(<EmbedPlayer videoId="vid-no-restart" />)

    await waitFor(() => {
      expect(screen.getByTestId('smart-autoplay-unmute-btn')).toBeInTheDocument()
    }, { timeout: 3000 })

    const videoEl = container.querySelector('video') as HTMLVideoElement
    videoEl.currentTime = 12

    await act(async () => {
      fireEvent.click(screen.getByTestId('smart-autoplay-unmute-btn'))
    })

    expect(videoEl.currentTime).toBe(12)
    expect(videoEl.muted).toBe(false)
  })

  it('reinicia para currentTime = 0 ao desmutar no fallback de Autoplay Direto (via banner ou interação na página)', async () => {
    const mockVideo: Video = {
      id: 'vid-direct-restart',
      title: 'VSL Direct Restart',
      video_url: 'https://cdn.exemplo.com/vsl.mp4',
      duration: 120,
      player_settings: {
        primary_color: '#6366f1',
        autoplay: false,
        show_controls: true,
        cta_enabled: false,
        cta_time: 0,
        cta_text: 'Comprar',
        cta_link: 'https://exemplo.com',
        smart_autoplay: {
          enabled: true,
          mode: 'direct',
        },
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockVideo,
    }) as any

    // Primeira chamada (autoplay com som) rejeita; segunda (mudo) resolve
    HTMLMediaElement.prototype.play = vi
      .fn()
      .mockRejectedValueOnce(new Error('NotAllowedError'))
      .mockResolvedValue(undefined)

    const { container } = render(<EmbedPlayer videoId="vid-direct-restart" />)

    await waitFor(() => {
      expect(screen.getByTestId('direct-unmute-banner')).toBeInTheDocument()
    })

    const videoEl = container.querySelector('video') as HTMLVideoElement
    videoEl.currentTime = 15

    await act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', { data: { type: 'VTURB_PARENT_INTERACTION' } })
      )
    })

    await waitFor(() => {
      expect(videoEl.currentTime).toBe(0)
      expect(videoEl.muted).toBe(false)
    })
  })

  it('mantém tempo atual no fallback de Autoplay Direto quando restart_on_unmute for false', async () => {
    const mockVideo: Video = {
      id: 'vid-direct-no-restart',
      title: 'VSL Direct Keep Time',
      video_url: 'https://cdn.exemplo.com/vsl.mp4',
      duration: 120,
      player_settings: {
        primary_color: '#6366f1',
        autoplay: false,
        show_controls: true,
        cta_enabled: false,
        cta_time: 0,
        cta_text: 'Comprar',
        cta_link: 'https://exemplo.com',
        smart_autoplay: {
          enabled: true,
          mode: 'direct',
          restart_on_unmute: false,
        },
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockVideo,
    }) as any

    HTMLMediaElement.prototype.play = vi
      .fn()
      .mockRejectedValueOnce(new Error('NotAllowedError'))
      .mockResolvedValue(undefined)

    const { container } = render(<EmbedPlayer videoId="vid-direct-no-restart" />)

    await waitFor(() => {
      expect(screen.getByTestId('direct-unmute-banner')).toBeInTheDocument()
    })

    const videoEl = container.querySelector('video') as HTMLVideoElement
    videoEl.currentTime = 15

    await act(async () => {
      fireEvent.click(screen.getByTestId('direct-unmute-banner'))
    })

    expect(videoEl.currentTime).toBe(15)
    expect(videoEl.muted).toBe(false)
  })

  it('VideoSmartAutoplayTab inicia com "Reiniciar vídeo do início ao clicar para ouvir" marcado por padrão', async () => {
    const mockVideo: Video = {
      id: 'vid-tab-default',
      title: 'VSL Nova',
      video_url: 'https://cdn.exemplo.com/vsl.mp4',
      duration: 60,
      player_settings: {
        primary_color: '#6366f1',
        autoplay: false,
        show_controls: true,
        cta_enabled: false,
        cta_time: 0,
        cta_text: 'Comprar',
        cta_link: 'https://exemplo.com',
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }

    render(
      <VideoSmartAutoplayTab
        video={mockVideo}
        onSave={vi.fn()}
        showToast={vi.fn()}
      />
    )

    // Ativa o toggle para exibir as configurações do Smart Autoplay
    await act(async () => {
      fireEvent.click(screen.getByTestId('smart-autoplay-toggle'))
    })

    const checkbox = screen.getByTestId('smart-autoplay-restart-checkbox') as HTMLInputElement
    expect(checkbox.checked).toBe(true)
  })

  it('VideoSmartAutoplayTab no modo Autoplay Direto exibe o checkbox de reiniciar marcado por padrão e salva alteração', async () => {
    const mockVideo: Video = {
      id: 'vid-direct-tab-restart',
      title: 'VSL Direto Tab',
      video_url: 'https://cdn.exemplo.com/vsl.mp4',
      duration: 60,
      player_settings: {
        primary_color: '#6366f1',
        autoplay: false,
        show_controls: true,
        cta_enabled: false,
        cta_time: 0,
        cta_text: 'Comprar',
        cta_link: 'https://exemplo.com',
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockVideo,
    }) as any

    render(
      <VideoSmartAutoplayTab
        video={mockVideo}
        onSave={vi.fn()}
        showToast={vi.fn()}
      />
    )

    await act(async () => {
      fireEvent.click(screen.getByTestId('smart-autoplay-toggle'))
      fireEvent.click(screen.getByTestId('autoplay-mode-direct'))
    })

    const checkbox = screen.getByTestId('direct-autoplay-restart-checkbox') as HTMLInputElement
    expect(checkbox).toBeInTheDocument()
    expect(checkbox.checked).toBe(true)

    // Desmarca, salva e verifica restart_on_unmute: false no payload
    await act(async () => {
      fireEvent.click(checkbox)
    })
    expect(checkbox.checked).toBe(false)

    await act(async () => {
      fireEvent.click(screen.getByTestId('smart-autoplay-save-btn'))
    })

    const putCall = (global.fetch as any).mock.calls.find(
      (call: any[]) => call[1]?.method === 'PUT'
    )
    expect(putCall).toBeTruthy()
    const body = JSON.parse(putCall[1].body)
    expect(body.player_settings.smart_autoplay.mode).toBe('direct')
    expect(body.player_settings.smart_autoplay.restart_on_unmute).toBe(false)
  })

  it('reinicia para currentTime = 0 ao clicar direto no banner do Autoplay Direto e não reseta novamente em scroll posterior', async () => {
    const mockVideo: Video = {
      id: 'vid-direct-banner-click',
      title: 'VSL Direct Banner Click',
      video_url: 'https://cdn.exemplo.com/vsl.mp4',
      duration: 120,
      player_settings: {
        primary_color: '#6366f1',
        autoplay: false,
        show_controls: true,
        cta_enabled: false,
        cta_time: 0,
        cta_text: 'Comprar',
        cta_link: 'https://exemplo.com',
        smart_autoplay: {
          enabled: true,
          mode: 'direct',
        },
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockVideo,
    }) as any

    HTMLMediaElement.prototype.play = vi
      .fn()
      .mockRejectedValueOnce(new Error('NotAllowedError'))
      .mockResolvedValue(undefined)

    const { container } = render(<EmbedPlayer videoId="vid-direct-banner-click" />)

    await waitFor(() => {
      expect(screen.getByTestId('direct-unmute-banner')).toBeInTheDocument()
    })

    const videoEl = container.querySelector('video') as HTMLVideoElement
    videoEl.currentTime = 18

    // Usuário clica diretamente no banner "CLIQUE PARA OUVIR"
    await act(async () => {
      fireEvent.click(screen.getByTestId('direct-unmute-banner'))
    })

    expect(videoEl.currentTime).toBe(0)
    expect(videoEl.muted).toBe(false)
    expect(screen.queryByTestId('direct-unmute-banner')).not.toBeInTheDocument()

    // Vídeo avança até 45s e acontece um scroll / VTURB_PARENT_INTERACTION depois: NÃO deve resetar para 0
    videoEl.currentTime = 45
    await act(async () => {
      window.dispatchEvent(new Event('scroll'))
      window.dispatchEvent(
        new MessageEvent('message', { data: { type: 'VTURB_PARENT_INTERACTION' } })
      )
    })

    expect(videoEl.currentTime).toBe(45)
  })
})
