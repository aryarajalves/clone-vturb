import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { UploadManagerProvider } from '../contexts/UploadManagerContext'
import { BackgroundUploadTray } from '../components/BackgroundUploadTray'
import { VideoCreateView } from '../components/video-create/VideoCreateView'
import { VideoDetailView } from '../components/video-detail/VideoDetailView'
import { EmbedPlayer } from '../components/EmbedPlayer'
import * as api from '../services/api'
import type { Video } from '../types/video'

const baseCreatedVideo: Video = {
  id: 'vid-bg-1',
  title: 'Minha VSL Background',
  video_url: '',
  duration: 75,
  player_settings: {
    primary_color: '#6366f1',
    autoplay: false,
    show_controls: true,
    cta_enabled: false,
    cta_time: 0,
    cta_text: 'Comprar Agora',
    cta_link: 'https://checkout.com',
  },
  created_at: '2026-11-27T12:00:00Z',
  updated_at: '2026-11-27T12:00:00Z',
}

describe('Upload em Segundo Plano com Criação Instantânea', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => 'blob:http://localhost/local-preview-1')
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn()
    }
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('VideoCreateView libera criação imediata ao selecionar arquivo e dispara onStartBackgroundUpload sem travar', async () => {
    const createSpy = vi.spyOn(api, 'createVideo').mockResolvedValue(baseCreatedVideo)
    const uploadSpy = vi.spyOn(api, 'uploadFile')
    const onSuccess = vi.fn()
    const onStartBackgroundUpload = vi.fn()

    render(
      <VideoCreateView
        onBack={vi.fn()}
        onSuccess={onSuccess}
        showToast={vi.fn()}
        onStartBackgroundUpload={onStartBackgroundUpload}
      />
    )

    const file = new File([new Uint8Array([1, 2, 3])], 'minha-vsl-background.mp4', { type: 'video/mp4' })
    fireEvent.change(screen.getByTestId('create-video-file-input'), { target: { files: [file] } })

    // Título é preenchido e o botão NÃO fica bloqueado aguardando upload
    expect(screen.getByTestId('create-video-title-input')).toHaveValue('Minha vsl background')
    expect(screen.getByTestId('video-uploaded-filename')).toHaveTextContent('minha-vsl-background.mp4')
    const submitBtn = screen.getByTestId('create-video-submit-btn')
    expect(submitBtn).not.toBeDisabled()
    expect(uploadSpy).not.toHaveBeenCalled()

    fireEvent.click(submitBtn)

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          video_url: '',
        })
      )
      expect(onStartBackgroundUpload).toHaveBeenCalledWith(
        expect.objectContaining({
          videoId: 'vid-bg-1',
          videoTitle: 'Minha VSL Background',
          file,
        })
      )
      expect(onSuccess).toHaveBeenCalledWith(baseCreatedVideo)
    })
  })

  it('UploadManagerProvider + BackgroundUploadTray exibe progresso real, atualiza banco ao finalizar e protege beforeunload', async () => {
    let resolveUpload!: (val: { filename: string; url: string }) => void
    let capturedOnProgress: ((p: number) => void) | undefined

    vi.spyOn(api, 'uploadFile').mockImplementation((_file, options) => {
      capturedOnProgress = options?.onProgress
      return new Promise((resolve) => {
        resolveUpload = resolve
      })
    })
    const updateSpy = vi.spyOn(api, 'updateVideo').mockResolvedValue({
      ...baseCreatedVideo,
      video_url: 'https://cdn.backblazeb2.com/final.mp4',
    })
    const createSpy = vi.spyOn(api, 'createVideo').mockResolvedValue(baseCreatedVideo)

    const onVideoUploaded = vi.fn()
    const showToast = vi.fn()

    const Wrapper = () => {
      const [detailVideo, setDetailVideo] = React.useState<Video | null>(null)
      return (
        <UploadManagerProvider onVideoUploaded={onVideoUploaded} showToast={showToast}>
          {detailVideo ? (
            <VideoDetailView
              video={detailVideo}
              onBack={vi.fn()}
              onUpdateVideo={setDetailVideo}
              showToast={showToast}
            />
          ) : (
            <VideoCreateView
              onBack={vi.fn()}
              onSuccess={(v) => setDetailVideo(v)}
              showToast={showToast}
            />
          )}
          <BackgroundUploadTray />
        </UploadManagerProvider>
      )
    }

    render(<Wrapper />)

    const file = new File([new Uint8Array([1, 2, 3])], 'vsl-teste.mp4', { type: 'video/mp4' })
    fireEvent.change(screen.getByTestId('create-video-file-input'), { target: { files: [file] } })
    fireEvent.click(screen.getByTestId('create-video-submit-btn'))

    // Entra imediatamente no VideoDetailView com o tray e banner ativos
    await waitFor(() => {
      expect(createSpy).toHaveBeenCalled()
      expect(screen.getByTestId('video-detail-view')).toBeInTheDocument()
      expect(screen.getByTestId('background-upload-tray')).toBeInTheDocument()
      expect(screen.getByTestId('detail-upload-banner')).toBeInTheDocument()
    })

    // Atualiza progresso real para 42% e verifica proteção contra fechamento acidental da aba (beforeunload)
    await act(async () => {
      capturedOnProgress?.(42)
    })
    expect(screen.getByTestId('upload-tray-percent-vid-bg-1')).toHaveTextContent('42%')

    const unloadEvent = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(unloadEvent)
    expect(unloadEvent.defaultPrevented).toBe(true)

    // Conclui o upload em segundo plano
    await act(async () => {
      resolveUpload({ filename: 'vsl-teste.mp4', url: 'https://cdn.backblazeb2.com/final.mp4' })
    })

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        'vid-bg-1',
        expect.objectContaining({ video_url: 'https://cdn.backblazeb2.com/final.mp4' })
      )
      expect(onVideoUploaded).toHaveBeenCalled()
      expect(screen.getByTestId('upload-tray-percent-vid-bg-1')).toHaveTextContent('100%')
      expect(screen.queryByTestId('detail-upload-banner')).not.toBeInTheDocument()
    })
  })

  it('permite tentar novamente quando o upload em segundo plano falha', async () => {
    const uploadSpy = vi
      .spyOn(api, 'uploadFile')
      .mockRejectedValueOnce(new Error('Sem conexão'))
      .mockResolvedValueOnce({ filename: 'vsl.mp4', url: 'https://cdn.exemplo.com/ok.mp4' })
    const updateSpy = vi.spyOn(api, 'updateVideo').mockResolvedValue({
      ...baseCreatedVideo,
      video_url: 'https://cdn.exemplo.com/ok.mp4',
    })
    vi.spyOn(api, 'createVideo').mockResolvedValue(baseCreatedVideo)

    render(
      <UploadManagerProvider onVideoUploaded={vi.fn()} showToast={vi.fn()}>
        <VideoCreateView onBack={vi.fn()} onSuccess={vi.fn()} showToast={vi.fn()} />
        <BackgroundUploadTray />
      </UploadManagerProvider>
    )

    const file = new File([new Uint8Array([1, 2, 3])], 'vsl-falha.mp4', { type: 'video/mp4' })
    fireEvent.change(screen.getByTestId('create-video-file-input'), { target: { files: [file] } })
    fireEvent.click(screen.getByTestId('create-video-submit-btn'))

    await waitFor(() => {
      expect(screen.getByTestId('upload-tray-retry-vid-bg-1')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('upload-tray-retry-vid-bg-1'))

    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledTimes(2)
      expect(updateSpy).toHaveBeenCalledWith(
        'vid-bg-1',
        expect.objectContaining({ video_url: 'https://cdn.exemplo.com/ok.mp4' })
      )
      expect(screen.getByTestId('upload-tray-percent-vid-bg-1')).toHaveTextContent('100%')
    })
  })

  it('EmbedPlayer exibe aviso amigável quando video_url ainda estiver vazia durante upload em segundo plano', async () => {
    vi.spyOn(api, 'fetchVideo').mockResolvedValue(baseCreatedVideo)

    render(<EmbedPlayer videoId="vid-bg-1" />)

    await waitFor(() => {
      expect(screen.getByText(/Este vídeo ainda está sendo enviado/i)).toBeInTheDocument()
    })
  })
})
