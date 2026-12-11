import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { ensurePreconnectOrigin } from '../components/embed/embedPlayerHelpers'
import App from '../App'
import * as api from '../services/api'
import type { Video } from '../types/video'

describe('Otimização de Abertura do Embed (Preconnect + Lazy Admin Shell)', () => {
  const originalPath = window.location.pathname

  beforeEach(() => {
    document.head
      .querySelectorAll('link[data-vturb-preconnect], link[data-vturb-dnsprefetch]')
      .forEach((el) => el.remove())
  })

  afterEach(() => {
    window.history.pushState({}, '', originalPath || '/')
    vi.restoreAllMocks()
  })

  it('ensurePreconnectOrigin injeta preconnect/dns-prefetch apenas uma vez para origens externas', () => {
    const cdnOrigin = ensurePreconnectOrigin('https://f005.backblazeb2.com/file/vturb/vsl.mp4')
    expect(cdnOrigin).toBe('https://f005.backblazeb2.com')

    const links = document.head.querySelectorAll('link[data-vturb-preconnect="https://f005.backblazeb2.com"]')
    expect(links).toHaveLength(1)
    expect(links[0].getAttribute('rel')).toBe('preconnect')
    expect(links[0].getAttribute('href')).toBe('https://f005.backblazeb2.com')
    expect(links[0].hasAttribute('crossorigin')).toBe(false)

    const dnsLinks = document.head.querySelectorAll('link[data-vturb-dnsprefetch="https://f005.backblazeb2.com"]')
    expect(dnsLinks).toHaveLength(1)

    // Chamada repetida não duplica a tag no head
    ensurePreconnectOrigin('https://f005.backblazeb2.com/file/vturb/thumb.jpg')
    expect(
      document.head.querySelectorAll('link[data-vturb-preconnect="https://f005.backblazeb2.com"]')
    ).toHaveLength(1)

    // Ignora URL relativa/mesma origem
    expect(ensurePreconnectOrigin('/media/video.mp4')).toBeNull()
    expect(ensurePreconnectOrigin(null)).toBeNull()
  })

  it('rota /embed/:id renderiza EmbedPlayer imediatamente sem montar shell admin e ativa preconnect da mídia', async () => {
    const mockVideo: Video = {
      id: 'vid-embed-fast-1',
      title: 'VSL Rápida',
      video_url: 'https://cdn.backblazeb2.com/vsl-rapida.mp4',
      duration: 90,
      player_settings: {
        primary_color: '#6366f1',
        autoplay: false,
        show_controls: true,
        cta_enabled: false,
        cta_time: 0,
        cta_text: 'Comprar',
        cta_link: 'https://checkout.com',
      },
      created_at: '2026-11-27T12:00:00Z',
      updated_at: '2026-11-27T12:00:00Z',
    }

    vi.spyOn(api, 'fetchVideo').mockResolvedValue(mockVideo)
    vi.spyOn(api, 'sendTelemetryEvent').mockResolvedValue()

    window.history.pushState({}, '', '/embed/vid-embed-fast-1')
    render(<App />)

    await waitFor(() => {
      expect(screen.getByTestId('vturb-embed-player')).toBeInTheDocument()
      expect(
        document.head.querySelector('link[data-vturb-preconnect="https://cdn.backblazeb2.com"]')
      ).not.toBeNull()
    })

    // Shell administrativo não deve estar presente no modo embed
    expect(screen.queryByTestId('sidebar')).not.toBeInTheDocument()
    expect(screen.queryByTestId('topbar')).not.toBeInTheDocument()
  })
})
