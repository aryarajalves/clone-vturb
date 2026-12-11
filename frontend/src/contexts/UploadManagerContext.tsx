import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react'
import type { Video } from '../types/video'
import { uploadFile, updateVideo } from '../services/api'

export type BackgroundUploadStatus = 'uploading' | 'completed' | 'error'

export interface BackgroundUploadJob {
  videoId: string
  videoTitle: string
  file: File
  duration?: number
  localPreviewUrl: string
  progress: number
  status: BackgroundUploadStatus
  errorMessage?: string
}

export interface StartBackgroundUploadParams {
  videoId: string
  videoTitle: string
  file: File
  duration?: number
}

interface UploadManagerContextValue {
  isManaged: boolean
  jobs: BackgroundUploadJob[]
  startBackgroundUpload: (params: StartBackgroundUploadParams) => void
  retryUpload: (videoId: string) => void
  dismissUpload: (videoId: string) => void
  getUploadForVideo: (videoId: string) => BackgroundUploadJob | undefined
}

const noopFallback: UploadManagerContextValue = {
  isManaged: false,
  jobs: [],
  startBackgroundUpload: () => {},
  retryUpload: () => {},
  dismissUpload: () => {},
  getUploadForVideo: () => undefined,
}

const UploadManagerContext = createContext<UploadManagerContextValue>(noopFallback)

interface UploadManagerProviderProps {
  children: React.ReactNode
  onVideoUploaded: (updated: Video) => void
  showToast: (msg: string) => void
}

export const UploadManagerProvider: React.FC<UploadManagerProviderProps> = ({
  children,
  onVideoUploaded,
  showToast,
}) => {
  const [jobs, setJobs] = useState<BackgroundUploadJob[]>([])
  const jobsRef = useRef<BackgroundUploadJob[]>([])

  useEffect(() => {
    jobsRef.current = jobs
  }, [jobs])

  // Limpa Blob URLs restantes apenas quando o provider desmonta
  useEffect(() => {
    return () => {
      jobsRef.current.forEach((job) => {
        if (job.localPreviewUrl && typeof URL.revokeObjectURL === 'function') {
          try {
            URL.revokeObjectURL(job.localPreviewUrl)
          } catch {}
        }
      })
    }
  }, [])

  // Alerta ao fechar/atualizar a aba enquanto houver upload em andamento
  const hasActiveUpload = jobs.some((job) => job.status === 'uploading')
  useEffect(() => {
    if (!hasActiveUpload || typeof window === 'undefined') return
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasActiveUpload])

  const executeUpload = useCallback(
    async (jobParams: { videoId: string; videoTitle: string; file: File; duration?: number }) => {
      const { videoId, videoTitle, file, duration } = jobParams
      try {
        const res = await uploadFile(file, {
          onProgress: (percent) => {
            setJobs((prev) =>
              prev.map((j) =>
                j.videoId === videoId && j.status === 'uploading'
                  ? { ...j, progress: Math.max(j.progress, percent) }
                  : j
              )
            )
          },
        })

        const updatedVideo = await updateVideo(videoId, {
          video_url: res.url,
          ...(duration && duration > 0 ? { duration } : {}),
        })

        setJobs((prev) =>
          prev.map((j) =>
            j.videoId === videoId ? { ...j, status: 'completed', progress: 100, errorMessage: undefined } : j
          )
        )
        onVideoUploaded(updatedVideo)
        showToast(`Upload de "${videoTitle}" concluído! Vídeo pronto para reprodução.`)
      } catch (err: any) {
        const message = err?.message || 'Falha ao enviar o vídeo.'
        setJobs((prev) =>
          prev.map((j) =>
            j.videoId === videoId ? { ...j, status: 'error', errorMessage: message } : j
          )
        )
        showToast(`Erro no upload de "${videoTitle}": ${message}`)
      }
    },
    [onVideoUploaded, showToast]
  )

  const startBackgroundUpload = useCallback(
    ({ videoId, videoTitle, file, duration }: StartBackgroundUploadParams) => {
      const localPreviewUrl =
        typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
          ? URL.createObjectURL(file)
          : ''

      setJobs((prev) => {
        const filtered = prev.filter((j) => j.videoId !== videoId)
        return [
          ...filtered,
          {
            videoId,
            videoTitle,
            file,
            duration,
            localPreviewUrl,
            progress: 0,
            status: 'uploading',
          },
        ]
      })

      void executeUpload({ videoId, videoTitle, file, duration })
    },
    [executeUpload]
  )

  const retryUpload = useCallback(
    (videoId: string) => {
      const target = jobsRef.current.find((j) => j.videoId === videoId)
      if (!target || target.status === 'uploading') return

      setJobs((prev) =>
        prev.map((j) =>
          j.videoId === videoId ? { ...j, status: 'uploading', progress: 0, errorMessage: undefined } : j
        )
      )
      void executeUpload({
        videoId: target.videoId,
        videoTitle: target.videoTitle,
        file: target.file,
        duration: target.duration,
      })
    },
    [executeUpload]
  )

  const dismissUpload = useCallback((videoId: string) => {
    setJobs((prev) => {
      const target = prev.find((j) => j.videoId === videoId)
      if (target?.localPreviewUrl && typeof URL.revokeObjectURL === 'function') {
        try {
          URL.revokeObjectURL(target.localPreviewUrl)
        } catch {}
      }
      return prev.filter((j) => j.videoId !== videoId)
    })
  }, [])

  const getUploadForVideo = useCallback(
    (videoId: string) => jobs.find((j) => j.videoId === videoId),
    [jobs]
  )

  return (
    <UploadManagerContext.Provider
      value={{ isManaged: true, jobs, startBackgroundUpload, retryUpload, dismissUpload, getUploadForVideo }}
    >
      {children}
    </UploadManagerContext.Provider>
  )
}

export function useUploadManager(): UploadManagerContextValue {
  return useContext(UploadManagerContext)
}
