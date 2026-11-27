import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { VideoSmartAutoplayTab } from '../components/video-detail/VideoSmartAutoplayTab'
import { mockAdvancedVideo, mockSaveVideoFetch } from './fixtures/videoAdvancedTabsFixtures'

describe('VideoSmartAutoplayTab - Configurações', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('VideoSmartAutoplayTab: ativa switch, altera textos e salva configurações', async () => {
    const onSaveMock = vi.fn()
    const showToastMock = vi.fn()

    mockSaveVideoFetch({
      smart_autoplay: {
        enabled: true,
        text: 'Seu vídeo já começou!',
        subtext: 'Clique para ativar som',
        button_color: '#10b981',
        button_text: 'OUVIR AGORA',
        restart_on_unmute: true,
      },
    })

    render(
      <VideoSmartAutoplayTab
        video={mockAdvancedVideo}
        onSave={onSaveMock}
        showToast={showToastMock}
      />
    )

    expect(screen.getByTestId('smart-autoplay-tab')).toBeInTheDocument()

    // Ativa switch
    const toggleBtn = screen.getByTestId('smart-autoplay-toggle')
    fireEvent.click(toggleBtn)

    // Altera tamanho para Pequeno e verifica na prévia
    const sizeSmallBtn = screen.getByTestId('smart-autoplay-size-small')
    fireEvent.click(sizeSmallBtn)
    expect(screen.getByTestId('smart-autoplay-card')).toHaveAttribute('data-size', 'small')

    // Altera tamanho para Mini
    const sizeMiniBtn = screen.getByTestId('smart-autoplay-size-mini')
    fireEvent.click(sizeMiniBtn)
    expect(screen.getByTestId('smart-autoplay-card')).toHaveAttribute('data-size', 'mini')

    // Altera texto do botão
    const btnTextInput = screen.getByTestId('smart-autoplay-button-text-input')
    fireEvent.change(btnTextInput, { target: { value: 'OUVIR AGORA' } })

    // Salvar
    const saveBtn = screen.getByTestId('smart-autoplay-save-btn')
    await act(async () => {
      fireEvent.click(saveBtn)
    })

    await waitFor(() => {
      expect(onSaveMock).toHaveBeenCalled()
      expect(showToastMock).toHaveBeenCalledWith(
        expect.stringContaining('Smart Autoplay')
      )
    })
  })

  it('VideoSmartAutoplayTab: permite alternar para o modo Autoplay Direto com som e salva com sucesso', async () => {
    const onSaveMock = vi.fn()
    const showToastMock = vi.fn()

    mockSaveVideoFetch({
      smart_autoplay: {
        enabled: true,
        mode: 'direct',
      },
    })

    render(
      <VideoSmartAutoplayTab
        video={mockAdvancedVideo}
        onSave={onSaveMock}
        showToast={showToastMock}
      />
    )

    // Ativa switch
    const toggleBtn = screen.getByTestId('smart-autoplay-toggle')
    fireEvent.click(toggleBtn)

    // Clica no botão de modo Autoplay Direto com Som
    const directModeBtn = screen.getByTestId('autoplay-mode-direct')
    fireEvent.click(directModeBtn)

    // Verifica que exibiu o formulário de personalização do badge e a prévia do banner
    expect(screen.getByTestId('direct-autoplay-form')).toBeInTheDocument()
    expect(screen.getByTestId('direct-autoplay-preview-badge')).toBeInTheDocument()
    expect(screen.queryByTestId('smart-autoplay-card')).not.toBeInTheDocument()

    // Edita o texto do badge e texto do botão no formulário do modo direto
    const textInput = screen.getByTestId('direct-autoplay-text-input')
    fireEvent.change(textInput, { target: { value: 'Atenção! Vídeo sem áudio' } })

    const btnTextInput = screen.getByTestId('direct-autoplay-button-text-input')
    fireEvent.change(btnTextInput, { target: { value: 'LIGAR ÁUDIO' } })

    // Salva configurações
    const saveBtn = screen.getByTestId('smart-autoplay-save-btn')
    await act(async () => {
      fireEvent.click(saveBtn)
    })

    await waitFor(() => {
      expect(onSaveMock).toHaveBeenCalled()
      expect(showToastMock).toHaveBeenCalledWith(
        expect.stringContaining('Autoplay Direto com som ativado')
      )
    })
  })
})
