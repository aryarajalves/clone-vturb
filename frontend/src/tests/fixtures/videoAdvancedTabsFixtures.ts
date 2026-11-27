import { vi } from 'vitest'
import type { Video } from '../../types/video'

export const mockAdvancedVideo: Video = {
  id: 'vid-adv-1',
  title: 'Vídeo VSL Avançado',
  video_url: 'https://cdn.exemplo.com/video.mp4',
  thumbnail_url: 'https://cdn.exemplo.com/thumb.jpg',
  duration: 180,
  player_settings: {
    primary_color: '#6366f1',
    autoplay: false,
    show_controls: true,
    cta_enabled: false,
    cta_time: 0,
    cta_text: 'Comprar',
    cta_link: 'https://checkout.com',
    smart_autoplay: {
      enabled: false,
      text: 'Vídeo começou!',
      subtext: 'Clique para áudio',
      button_color: '#ef4444',
      button_text: 'ATIVAR SOM',
      restart_on_unmute: false,
    },
    floating_player: {
      enabled: false,
      position: 'bottom-right',
      width: 320,
      closeable: true,
    },
    pitch_delay: {
      enabled: false,
      time: 60,
      target_css_selector: '.delay-pitch',
      auto_scroll: true,
      scroll_offset: 50,
      persistence: true,
    },
    tracking_pixels: {
      enabled: false,
      facebook_pixel_id: '',
      google_analytics_id: '',
      tiktok_pixel_id: '',
    },
    domain_protection: {
      enabled: false,
      allowed_domains: ['meusite.com'],
      anti_download: true,
    },
  },
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
}

/** Configura mock de fetch para salvamento de configurações avançadas de vídeo. */
export function mockSaveVideoFetch(
  playerSettingsOverride: Partial<Video['player_settings']>
) {
  global.fetch = vi.fn().mockImplementation(() =>
    Promise.resolve({
      ok: true,
      json: () =>
        Promise.resolve({
          ...mockAdvancedVideo,
          player_settings: {
            ...mockAdvancedVideo.player_settings,
            ...playerSettingsOverride,
          },
        }),
    })
  )
}

/** Configura mock de fetch do EmbedPlayer para buscar o vídeo e responder telemetria. */
export function mockEmbedVideoFetch(video: Video) {
  global.fetch = vi.fn().mockImplementation((url: string) => {
    if (url.includes('/videos/')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(video),
      })
    }
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ status: 'ok' }),
    })
  })
}
