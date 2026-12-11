import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import {
  DEFAULT_WHITE_LABEL,
  fetchWhiteLabelSettings,
  resolveWhiteLabelAssetUrl,
  type WhiteLabelSettings,
} from '../services/whiteLabelApi'

interface WhiteLabelContextValue {
  settings: WhiteLabelSettings
  loading: boolean
  setSettings: React.Dispatch<React.SetStateAction<WhiteLabelSettings>>
  refreshWhiteLabel: () => Promise<void>
}

const WhiteLabelContext = createContext<WhiteLabelContextValue>({
  settings: DEFAULT_WHITE_LABEL,
  loading: false,
  setSettings: () => {},
  refreshWhiteLabel: async () => {},
})

export const WhiteLabelProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<WhiteLabelSettings>(DEFAULT_WHITE_LABEL)
  const [loading, setLoading] = useState(true)

  const refreshWhiteLabel = useCallback(async () => {
    try {
      const data = await fetchWhiteLabelSettings()
      if (data && typeof data.brand_name === 'string') {
        setSettings(data)
      }
    } catch {
      // Mantém valores padrão silenciosamente se offline ou em ambiente de teste
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refreshWhiteLabel()
  }, [refreshWhiteLabel])

  // Sincroniza título da aba do navegador e favicon quando customizados
  useEffect(() => {
    if (typeof document === 'undefined') return
    const name = (settings.brand_name || DEFAULT_WHITE_LABEL.brand_name).trim()
    document.title = name

    const iconHref = resolveWhiteLabelAssetUrl(settings.logo_icon_url, '/favicon.svg') || '/favicon.svg'
    let link = document.querySelector<HTMLLinkElement>("link[rel='icon']")
    if (!link) {
      link = document.createElement('link')
      link.rel = 'icon'
      document.head.appendChild(link)
    }
    link.href = iconHref
  }, [settings.brand_name, settings.logo_icon_url])

  return (
    <WhiteLabelContext.Provider value={{ settings, loading, setSettings, refreshWhiteLabel }}>
      {children}
    </WhiteLabelContext.Provider>
  )
}

export const useWhiteLabel = () => useContext(WhiteLabelContext)
