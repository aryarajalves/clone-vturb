import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { EmbedPlayer } from '../components/EmbedPlayer'

describe('EmbedPlayer - Captura automática de erros do player (domínio e mídia)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('envia POST /server/http-errors/player-report quando ocorre erro de carregamento da mídia', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/videos/vid-err-1')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              id: 'vid-err-1',
              title: 'VSL Teste Erro Mídia',
              video_url: 'https://cdn.exemplo.com/video.mp4',
              duration: 60,
              plays_count: 0,
              player_settings: { show_controls: true },
            }),
        })
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ status: 'recorded' }) })
    })
    global.fetch = fetchMock

    const { container } = render(<EmbedPlayer videoId="vid-err-1" />)

    await waitFor(() => {
      expect(container.querySelector('video')).toBeInTheDocument()
    })

    const videoEl = container.querySelector('video') as HTMLVideoElement
    Object.defineProperty(videoEl, 'error', {
      configurable: true,
      value: { code: 2 },
    })

    fireEvent.error(videoEl)

    await waitFor(() => {
      const reportCall = fetchMock.mock.calls.find(([url]) =>
        String(url).includes('/server/http-errors/player-report')
      )
      expect(reportCall).toBeTruthy()
      const body = JSON.parse(String(reportCall?.[1]?.body))
      expect(body.video_id).toBe('vid-err-1')
      expect(body.error_type).toBe('media_error')
      expect(body.media_code).toBe(2)
    })
  })

  it('envia POST /server/http-errors/player-report quando o domínio é bloqueado', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/videos/vid-blocked-1')) {
        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              id: 'vid-blocked-1',
              title: 'VSL Domínio Restrito',
              video_url: 'https://cdn.exemplo.com/video.mp4',
              duration: 60,
              plays_count: 0,
              player_settings: {
                domain_protection: {
                  enabled: true,
                  allowed_domains: ['somente-outro-site.com'],
                  anti_download: true,
                },
              },
            }),
        })
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ status: 'recorded' }) })
    })
    global.fetch = fetchMock

    render(<EmbedPlayer videoId="vid-blocked-1" />)

    await waitFor(() => {
      expect(screen.getByTestId('domain-blocked-view')).toBeInTheDocument()
      const reportCall = fetchMock.mock.calls.find(([url]) =>
        String(url).includes('/server/http-errors/player-report')
      )
      expect(reportCall).toBeTruthy()
      const body = JSON.parse(String(reportCall?.[1]?.body))
      expect(body.video_id).toBe('vid-blocked-1')
      expect(body.error_type).toBe('domain_blocked')
    })
  })
})
