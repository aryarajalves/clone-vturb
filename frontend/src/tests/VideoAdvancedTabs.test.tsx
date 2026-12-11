import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { VideoFloatingPlayerTab } from '../components/video-detail/VideoFloatingPlayerTab'
import { VideoPitchDelayTab } from '../components/video-detail/VideoPitchDelayTab'
import { VideoPixelsTab } from '../components/video-detail/VideoPixelsTab'
import { VideoSecurityTab } from '../components/video-detail/VideoSecurityTab'
import { CtaSettingsSection } from '../components/video-detail/settings/CtaSettingsSection'
import { mockAdvancedVideo, mockSaveVideoFetch } from './fixtures/videoAdvancedTabsFixtures'

describe('Mecânicas Avançadas do Vídeo - Configurações e Player', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('VideoFloatingPlayerTab: ativa switch, seleciona posição e salva configurações', async () => {
    const onSaveMock = vi.fn()
    const showToastMock = vi.fn()

    mockSaveVideoFetch({
      floating_player: {
        enabled: true,
        position: 'bottom-left',
        width: 360,
        closeable: true,
      },
    })

    render(
      <VideoFloatingPlayerTab
        video={mockAdvancedVideo}
        onSave={onSaveMock}
        showToast={showToastMock}
      />
    )

    expect(screen.getByTestId('floating-player-tab')).toBeInTheDocument()

    // Ativa switch
    const toggleBtn = screen.getByTestId('floating-player-toggle')
    fireEvent.click(toggleBtn)

    // Altera posição para canto inferior esquerdo
    const leftPosBtn = screen.getByTestId('floating-pos-bottom-left')
    fireEvent.click(leftPosBtn)

    // Salvar
    const saveBtn = screen.getByTestId('floating-player-save-btn')
    await act(async () => {
      fireEvent.click(saveBtn)
    })

    await waitFor(() => {
      expect(onSaveMock).toHaveBeenCalled()
      expect(showToastMock).toHaveBeenCalledWith(
        expect.stringContaining('Player Flutuante')
      )
    })
  })

  it('VideoPitchDelayTab: ativa delay, define seletor e salva configurações', async () => {
    const onSaveMock = vi.fn()
    const showToastMock = vi.fn()

    mockSaveVideoFetch({
      pitch_delay: {
        enabled: true,
        time: 120,
        target_css_selector: '#oferta-especial',
        auto_scroll: true,
        scroll_offset: 50,
        persistence: true,
      },
    })

    render(
      <VideoPitchDelayTab
        video={mockAdvancedVideo}
        onSave={onSaveMock}
        showToast={showToastMock}
      />
    )

    expect(screen.getByTestId('pitch-delay-tab')).toBeInTheDocument()

    // Ativa switch
    const toggleBtn = screen.getByTestId('pitch-delay-toggle')
    fireEvent.click(toggleBtn)

    // Altera seletor
    const selectorInput = screen.getByTestId('pitch-delay-selector-input')
    fireEvent.change(selectorInput, { target: { value: '#oferta-especial' } })

    // Salvar
    const saveBtn = screen.getByTestId('pitch-delay-save-btn')
    await act(async () => {
      fireEvent.click(saveBtn)
    })

    await waitFor(() => {
      expect(onSaveMock).toHaveBeenCalled()
      expect(showToastMock).toHaveBeenCalledWith(
        expect.stringContaining('Pitch Delay')
      )
    })
  })

  it('VideoPixelsTab: ativa switch, preenche ID do Facebook e salva configurações', async () => {
    const onSaveMock = vi.fn()
    const showToastMock = vi.fn()

    mockSaveVideoFetch({
      tracking_pixels: {
        enabled: true,
        facebook_pixel_id: '1234567890',
      },
    })

    render(
      <VideoPixelsTab
        video={mockAdvancedVideo}
        onSave={onSaveMock}
        showToast={showToastMock}
      />
    )

    expect(screen.getByTestId('pixels-tab')).toBeInTheDocument()

    // Ativa switch
    const toggleBtn = screen.getByTestId('pixels-toggle')
    fireEvent.click(toggleBtn)

    // Preenche Pixel FB
    const fbInput = screen.getByTestId('pixel-facebook-input')
    fireEvent.change(fbInput, { target: { value: '1234567890' } })

    // Salvar
    const saveBtn = screen.getByTestId('pixels-save-btn')
    await act(async () => {
      fireEvent.click(saveBtn)
    })

    await waitFor(() => {
      expect(onSaveMock).toHaveBeenCalled()
      expect(showToastMock).toHaveBeenCalledWith(
        expect.stringContaining('Pixels de rastreamento')
      )
    })
  })

  it('VideoSecurityTab: adiciona e remove domínios autorizados e salva', async () => {
    const onSaveMock = vi.fn()
    const showToastMock = vi.fn()

    mockSaveVideoFetch({
      domain_protection: {
        enabled: true,
        allowed_domains: ['meusite.com', 'app.meusite.com'],
        anti_download: true,
      },
    })

    render(
      <VideoSecurityTab
        video={mockAdvancedVideo}
        onSave={onSaveMock}
        showToast={showToastMock}
      />
    )

    expect(screen.getByTestId('security-tab')).toBeInTheDocument()

    // Ativa switch
    const toggleBtn = screen.getByTestId('security-toggle')
    fireEvent.click(toggleBtn)

    // Adiciona novo domínio
    const inputDomain = screen.getByTestId('security-domain-input')
    const addDomainBtn = screen.getByTestId('security-add-domain-btn')
    fireEvent.change(inputDomain, { target: { value: 'app.meusite.com' } })
    fireEvent.click(addDomainBtn)

    // Salvar
    const saveBtn = screen.getByTestId('security-save-btn')
    await act(async () => {
      fireEvent.click(saveBtn)
    })

    await waitFor(() => {
      expect(onSaveMock).toHaveBeenCalled()
      expect(showToastMock).toHaveBeenCalledWith(
        expect.stringContaining('Proteção de domínio')
      )
    })
  })

  it('VideoPitchDelayTab: usa slider de 0 até a duração do vídeo com labels de mínimo e máximo', () => {
    const videoWithDuration = {
      ...mockAdvancedVideo,
      duration: 125.8,
      player_settings: {
        ...mockAdvancedVideo.player_settings,
        pitch_delay: {
          enabled: true,
          time: 30,
          target_css_selector: '.delay-pitch',
          auto_scroll: true,
          scroll_offset: 50,
          persistence: true,
        },
      },
    }

    render(
      <VideoPitchDelayTab
        video={videoWithDuration}
        onSave={vi.fn()}
        showToast={vi.fn()}
      />
    )

    const slider = screen.getByTestId('pitch-delay-time-input') as HTMLInputElement
    expect(slider.type).toBe('range')
    expect(slider.min).toBe('0')
    expect(slider.max).toBe('125')
    expect(screen.getByTestId('pitch-delay-min-label')).toHaveTextContent('Mín: 00:00 (0s)')
    expect(screen.getByTestId('pitch-delay-max-label')).toHaveTextContent('Máx: 02:05 (125s)')

    fireEvent.change(slider, { target: { value: '90' } })
    expect(screen.getByTestId('pitch-delay-time-display')).toHaveTextContent('01:30 (90s)')
  })

  it('CtaSettingsSection: usa slider de 0 até a duração do vídeo e chama setCtaTime ao deslizar', () => {
    const setCtaTimeMock = vi.fn()

    render(
      <CtaSettingsSection
        ctaEnabled={true}
        setCtaEnabled={vi.fn()}
        ctaTime={15}
        setCtaTime={setCtaTimeMock}
        ctaText="Comprar Agora"
        setCtaText={vi.fn()}
        ctaLink="https://checkout.com"
        setCtaLink={vi.fn()}
        primaryColor="#10b981"
        videoDuration={95}
      />
    )

    const slider = screen.getByTestId('settings-cta-time-input') as HTMLInputElement
    expect(slider.type).toBe('range')
    expect(slider.min).toBe('0')
    expect(slider.max).toBe('95')
    expect(screen.getByTestId('settings-cta-min-label')).toHaveTextContent('Mín: 00:00 (0s)')
    expect(screen.getByTestId('settings-cta-max-label')).toHaveTextContent('Máx: 01:35 (95s)')
    expect(screen.getByTestId('settings-cta-time-display')).toHaveTextContent('00:15 (15s)')

    fireEvent.change(slider, { target: { value: '45' } })
    expect(setCtaTimeMock).toHaveBeenCalledWith(45)
  })
})
