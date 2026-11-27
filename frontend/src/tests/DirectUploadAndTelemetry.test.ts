import { describe, it, expect, vi, beforeEach } from 'vitest'
import { uploadFile, sendTelemetryEvent, fetchVideoLeads } from '../services/api'

describe('Upload Direto (Presigned URL) e Telemetria Confiável', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.setItem('vturb_access_token', 'token-teste')
  })

  it('usa upload direto PUT na Presigned URL quando direct_upload é true e não chama /videos/upload', async () => {
    const mockFile = new File(['video-bytes'], 'vsl-teste.mp4', { type: 'video/mp4' })
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          direct_upload: true,
          upload_url: 'https://s3.us-west-004.backblazeb2.com/zap-voice/uuid.mp4?sig=123',
          public_url: 'https://midia.aryaraj.shop/file/zap-voice/uuid.mp4',
          content_type: 'video/mp4',
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
      })

    global.fetch = fetchMock as any

    const result = await uploadFile(mockFile)

    expect(result).toEqual({
      filename: 'vsl-teste.mp4',
      url: 'https://midia.aryaraj.shop/file/zap-voice/uuid.mp4',
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0][0]).toContain('/videos/upload/presign')
    expect(fetchMock.mock.calls[1][0]).toBe(
      'https://s3.us-west-004.backblazeb2.com/zap-voice/uuid.mp4?sig=123'
    )
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: 'PUT',
      headers: { 'Content-Type': 'video/mp4' },
      body: mockFile,
    })
  })

  it('faz fallback automático para POST /videos/upload quando direct_upload é false', async () => {
    const mockFile = new File(['img-bytes'], 'capa.png', { type: 'image/png' })
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ direct_upload: false }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          filename: 'capa.png',
          url: '/static/uploads/abc.png',
        }),
      })

    global.fetch = fetchMock as any

    const result = await uploadFile(mockFile)

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1][0]).toContain('/videos/upload')
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'POST' })
    expect(result.filename).toBe('capa.png')
    expect(result.url).toContain('/static/uploads/abc.png')
  })

  it('faz fallback automático para POST /videos/upload se o PUT direto falhar por CORS ou rede', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const mockFile = new File(['video-bytes'], 'vsl.mp4', { type: 'video/mp4' })
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          direct_upload: true,
          upload_url: 'https://s3.us-west-004.backblazeb2.com/zap-voice/uuid.mp4?sig=123',
          public_url: 'https://midia.aryaraj.shop/file/zap-voice/uuid.mp4',
          content_type: 'video/mp4',
        }),
      })
      .mockRejectedValueOnce(new TypeError('Failed to fetch (CORS)'))
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          filename: 'vsl.mp4',
          url: 'https://midia.aryaraj.shop/file/zap-voice/fallback.mp4',
        }),
      })

    global.fetch = fetchMock as any

    const result = await uploadFile(mockFile)

    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(fetchMock.mock.calls[2][0]).toContain('/videos/upload')
    expect(result.url).toBe('https://midia.aryaraj.shop/file/zap-voice/fallback.mp4')
    warnSpy.mockRestore()
  })

  it('envia telemetria via fetch com keepalive: true por padrão', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    global.fetch = fetchMock as any

    await sendTelemetryEvent('vid-1', {
      event_type: 'watch_progress',
      watch_time_seconds: 35,
      session_id: 'sess-1',
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toContain('/videos/vid-1/events')
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      keepalive: true,
    })
  })

  it('usa navigator.sendBeacon quando useBeacon=true e faz fallback para fetch keepalive se retornar false', async () => {
    const sendBeaconMock = vi.fn().mockReturnValueOnce(true).mockReturnValueOnce(false)
    Object.defineProperty(navigator, 'sendBeacon', {
      value: sendBeaconMock,
      configurable: true,
    })

    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    global.fetch = fetchMock as any

    // 1. sendBeacon bem-sucedido não deve chamar fetch
    await sendTelemetryEvent(
      'vid-2',
      { event_type: 'watch_progress', watch_time_seconds: 50, session_id: 'sess-2' },
      { useBeacon: true }
    )
    expect(sendBeaconMock).toHaveBeenCalledTimes(1)
    expect(sendBeaconMock.mock.calls[0][0]).toContain('/videos/vid-2/events')
    expect(sendBeaconMock.mock.calls[0][1]).toBeInstanceOf(Blob)
    expect(fetchMock).not.toHaveBeenCalled()

    // 2. Se sendBeacon retornar false, faz fallback para fetch com keepalive: true
    await sendTelemetryEvent(
      'vid-2',
      { event_type: 'watch_progress', watch_time_seconds: 60, session_id: 'sess-2' },
      { useBeacon: true }
    )
    expect(sendBeaconMock).toHaveBeenCalledTimes(2)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ keepalive: true })
  })

  it('repassa page, page_size e search na consulta paginada de fetchVideoLeads', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        video_id: 'vid-3',
        total_leads: 1,
        leads_reached_cta: 0,
        page: 2,
        page_size: 20,
        total_pages: 3,
        avg_retention_percent: 45.0,
        leads: [],
      }),
    })
    global.fetch = fetchMock as any

    const res = await fetchVideoLeads('vid-3', {
      period: '7d',
      page: 2,
      page_size: 20,
      search: 'Maria',
    })

    const calledUrl = fetchMock.mock.calls[0][0] as string
    expect(calledUrl).toContain('/videos/vid-3/leads?')
    expect(calledUrl).toContain('period=7d')
    expect(calledUrl).toContain('page=2')
    expect(calledUrl).toContain('page_size=20')
    expect(calledUrl).toContain('search=Maria')
    expect(res.total_pages).toBe(3)
  })
})
