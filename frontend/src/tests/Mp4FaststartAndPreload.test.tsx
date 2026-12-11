import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { inspectMp4FaststartBuffer, checkMp4Faststart } from '../utils/mp4Faststart'
import { getVideoPreloadStrategy } from '../components/embed/embedPlayerHelpers'
import { VideoSourceSection } from '../components/video-create/VideoSourceSection'
import { EmbedPlayer } from '../components/EmbedPlayer'
import * as api from '../services/api'
import type { Video } from '../types/video'

function buildBox(type: string, payloadSize = 8): Uint8Array {
  const totalSize = 8 + payloadSize
  const bytes = new Uint8Array(totalSize)
  const view = new DataView(bytes.buffer)
  view.setUint32(0, totalSize, false)
  for (let i = 0; i < 4; i++) {
    bytes[4 + i] = type.charCodeAt(i)
  }
  return bytes
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.length
  }
  return out
}

const baseVideo: Video = {
  id: 'vid-preload-1',
  title: 'VSL Preload Test',
  video_url: 'https://cdn.exemplo.com/vsl.mp4',
  duration: 120,
  player_settings: {
    primary_color: '#4f46e5',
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

describe('Detector de MP4 Fast Start e Preload Inteligente no EmbedPlayer', () => {
  it('inspectMp4FaststartBuffer identifica ftyp->moov->mdat como optimized e ftyp->mdat->moov como not_optimized', () => {
    const optimizedBytes = concatBytes(buildBox('ftyp', 12), buildBox('moov', 16), buildBox('mdat', 32))
    expect(inspectMp4FaststartBuffer(optimizedBytes.buffer)).toBe('optimized')

    const nonOptimizedBytes = concatBytes(buildBox('ftyp', 12), buildBox('mdat', 64), buildBox('moov', 16))
    expect(inspectMp4FaststartBuffer(nonOptimizedBytes.buffer)).toBe('not_optimized')

    // Suporta caixa com tamanho estendido de 64 bits (rawSize = 1)
    const extBox = new Uint8Array(24)
    const extView = new DataView(extBox.buffer)
    extView.setUint32(0, 1, false)
    'free'.split('').forEach((ch, idx) => { extBox[4 + idx] = ch.charCodeAt(0) })
    extView.setUint32(8, 0, false)
    extView.setUint32(12, 24, false)
    const withExt64 = concatBytes(buildBox('ftyp', 12), extBox, buildBox('mdat', 16))
    expect(inspectMp4FaststartBuffer(withExt64.buffer)).toBe('not_optimized')

    // Buffer inválido ou não-MP4 retorna unsupported
    const randomBytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 10, 0, 0, 0, 0])
    expect(inspectMp4FaststartBuffer(randomBytes.buffer)).toBe('unsupported')
  })

  it('checkMp4Faststart lê arquivo MP4 otimizado, não otimizado e ignora WebM', async () => {
    const optBytes = concatBytes(buildBox('ftyp', 12), buildBox('moov', 16), buildBox('mdat', 32))
    const optFile = new File([optBytes], 'vsl-otimizada.mp4', { type: 'video/mp4' })
    expect(await checkMp4Faststart(optFile)).toBe('optimized')

    const badBytes = concatBytes(buildBox('ftyp', 12), buildBox('mdat', 32), buildBox('moov', 16))
    const badFile = new File([badBytes], 'vsl-sem-faststart.mp4', { type: 'video/mp4' })
    expect(await checkMp4Faststart(badFile)).toBe('not_optimized')

    const webmFile = new File([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3])], 'vsl.webm', { type: 'video/webm' })
    expect(await checkMp4Faststart(webmFile)).toBe('unsupported')
  })

  it('getVideoPreloadStrategy retorna metadata sem autoplay e auto com autoplay ou Smart Autoplay', () => {
    expect(getVideoPreloadStrategy(null)).toBe('metadata')
    expect(getVideoPreloadStrategy(baseVideo)).toBe('metadata')

    expect(
      getVideoPreloadStrategy({
        ...baseVideo,
        player_settings: { ...baseVideo.player_settings, autoplay: true },
      })
    ).toBe('auto')

    expect(
      getVideoPreloadStrategy({
        ...baseVideo,
        player_settings: {
          ...baseVideo.player_settings,
          autoplay: false,
          smart_autoplay: { enabled: true },
        },
      })
    ).toBe('auto')
  })

  it('EmbedPlayer aplica preload="metadata" sem autoplay e preload="auto" com Smart Autoplay', async () => {
    vi.spyOn(api, 'fetchVideo').mockResolvedValueOnce(baseVideo)
    vi.spyOn(api, 'sendTelemetryEvent').mockResolvedValue()

    const { container, unmount } = render(<EmbedPlayer videoId={baseVideo.id} />)
    await waitFor(() => {
      const videoEl = container.querySelector('video')
      expect(videoEl).not.toBeNull()
      expect(videoEl?.getAttribute('preload')).toBe('metadata')
    })
    unmount()

    vi.spyOn(api, 'fetchVideo').mockResolvedValueOnce({
      ...baseVideo,
      player_settings: {
        ...baseVideo.player_settings,
        smart_autoplay: { enabled: true },
      },
    })
    const { container: containerAuto } = render(<EmbedPlayer videoId={baseVideo.id} />)
    await waitFor(() => {
      const videoEl = containerAuto.querySelector('video')
      expect(videoEl).not.toBeNull()
      expect(videoEl?.getAttribute('preload')).toBe('auto')
    })
  })

  it('VideoSourceSection exibe aviso âmbar para MP4 sem faststart e badge verde quando otimizado sem bloquear upload', async () => {
    const onUploadFile = vi.fn()
    render(
      <VideoSourceSection
        videoMode="upload"
        setVideoMode={vi.fn()}
        videoUrl=""
        setVideoUrl={vi.fn()}
        videoFileName={null}
        videoUploading={false}
        videoProgress={0}
        onUploadFile={onUploadFile}
      />
    )

    const input = screen.getByTestId('create-video-file-input')

    const badBytes = concatBytes(buildBox('ftyp', 12), buildBox('mdat', 32), buildBox('moov', 16))
    const badFile = new File([badBytes], 'sem-faststart.mp4', { type: 'video/mp4' })
    fireEvent.change(input, { target: { files: [badFile] } })

    expect(onUploadFile).toHaveBeenCalledWith(badFile)
    expect(await screen.findByTestId('faststart-status-warning')).toBeInTheDocument()
    expect(screen.queryByTestId('faststart-status-optimized')).not.toBeInTheDocument()

    const optBytes = concatBytes(buildBox('ftyp', 12), buildBox('moov', 16), buildBox('mdat', 32))
    const optFile = new File([optBytes], 'com-faststart.mp4', { type: 'video/mp4' })
    fireEvent.change(input, { target: { files: [optFile] } })

    expect(onUploadFile).toHaveBeenCalledWith(optFile)
    expect(await screen.findByTestId('faststart-status-optimized')).toBeInTheDocument()
    expect(screen.queryByTestId('faststart-status-warning')).not.toBeInTheDocument()
  })
})
