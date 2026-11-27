import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { EmbedPlayer } from '../components/EmbedPlayer'
import type { Video } from '../types/video'
import { mockAdvancedVideo, mockEmbedVideoFetch } from './fixtures/videoAdvancedTabsFixtures'

describe('EmbedPlayer - Mecânicas Avançadas', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('EmbedPlayer: exibe overlay do Smart Autoplay e desmuta ao clicar', async () => {
    const videoWithSmartAutoplay: Video = {
      ...mockAdvancedVideo,
      player_settings: {
        ...mockAdvancedVideo.player_settings,
        smart_autoplay: {
          enabled: true,
          text: 'Seu vídeo começou!',
          subtext: 'Clique para ouvir',
          button_color: '#ef4444',
          button_text: 'CLIQUE PARA OUVIR',
          restart_on_unmute: true,
        },
      },
    }

    mockEmbedVideoFetch(videoWithSmartAutoplay)

    render(<EmbedPlayer videoId={videoWithSmartAutoplay.id} />)

    await waitFor(() => {
      expect(screen.getByTestId('smart-autoplay-overlay')).toBeInTheDocument()
      expect(screen.getByTestId('smart-autoplay-card')).toHaveAttribute('data-size', 'medium')
      expect(screen.getByTestId('smart-autoplay-unmute-btn')).toHaveTextContent('CLIQUE PARA OUVIR')
    })

    // Clica para desmutar
    fireEvent.click(screen.getByTestId('smart-autoplay-unmute-btn'))

    await waitFor(() => {
      expect(screen.queryByTestId('smart-autoplay-overlay')).not.toBeInTheDocument()
    })
  })

  it('EmbedPlayer: bloqueia reprodução se domínio não for autorizado', async () => {
    const videoRestricted: Video = {
      ...mockAdvancedVideo,
      player_settings: {
        ...mockAdvancedVideo.player_settings,
        domain_protection: {
          enabled: true,
          allowed_domains: ['siteautorizado.com.br'],
          anti_download: true,
        },
      },
    }

    mockEmbedVideoFetch(videoRestricted)

    render(<EmbedPlayer videoId={videoRestricted.id} />)

    await waitFor(() => {
      expect(screen.getByTestId('domain-blocked-view')).toBeInTheDocument()
      expect(screen.getByText('Reprodução Não Autorizada')).toBeInTheDocument()
    })
  })

  it('EmbedPlayer: inicia diretamente com som quando mode direct está ativado, sem overlay na frente', async () => {
    const playMock = vi.fn().mockResolvedValue(undefined)
    window.HTMLMediaElement.prototype.play = playMock

    const videoWithDirectAutoplay: Video = {
      ...mockAdvancedVideo,
      player_settings: {
        ...mockAdvancedVideo.player_settings,
        smart_autoplay: {
          enabled: true,
          mode: 'direct',
        },
      },
    }

    mockEmbedVideoFetch(videoWithDirectAutoplay)

    render(<EmbedPlayer videoId={videoWithDirectAutoplay.id} />)

    await waitFor(() => {
      // Nenhum overlay do Smart Autoplay ou big play overlay deve aparecer na frente
      expect(screen.queryByTestId('smart-autoplay-overlay')).not.toBeInTheDocument()
      expect(screen.queryByTestId('big-play-overlay')).not.toBeInTheDocument()
      expect(playMock).toHaveBeenCalled()
    })
  })
})
