import React, { useEffect, useRef, useState } from 'react'
import { Image as ImageIcon, Palette, Play, RotateCcw, Save, Upload, X } from 'lucide-react'
import { useWhiteLabel } from '../../contexts/WhiteLabelContext'
import {
  resetWhiteLabelSettings,
  resolveWhiteLabelAssetUrl,
  updateWhiteLabelSettings,
  uploadWhiteLabelAsset,
} from '../../services/whiteLabelApi'
import { cardStyle, primaryButtonStyle, secondaryButtonStyle } from './settingsStyles'

interface WhiteLabelTabProps {
  showToast: (msg: string) => void
}

export const WhiteLabelTab: React.FC<WhiteLabelTabProps> = ({ showToast }) => {
  const { settings, setSettings } = useWhiteLabel()

  const [brandName, setBrandName] = useState(settings.brand_name || 'Smart VSL')
  const [logoIconUrl, setLogoIconUrl] = useState(settings.logo_icon_url || '')
  const [loginImageUrl, setLoginImageUrl] = useState(settings.login_image_url || '')

  const [saving, setSaving] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const [uploadingLoginImg, setUploadingLoginImg] = useState(false)

  const logoFileRef = useRef<HTMLInputElement | null>(null)
  const loginFileRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    setBrandName(settings.brand_name || 'Smart VSL')
    setLogoIconUrl(settings.logo_icon_url || '')
    setLoginImageUrl(settings.login_image_url || '')
  }, [settings.brand_name, settings.logo_icon_url, settings.login_image_url])

  const handleUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    assetType: 'logo_icon' | 'login_image'
  ) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    const setBusy = assetType === 'logo_icon' ? setUploadingLogo : setUploadingLoginImg
    setBusy(true)
    try {
      const res = await uploadWhiteLabelAsset(file, assetType)
      if (assetType === 'logo_icon') {
        setLogoIconUrl(res.url)
        showToast('Ícone enviado! Clique em "Salvar White Label" para aplicar.')
      } else {
        setLoginImageUrl(res.url)
        showToast('Imagem da tela de login enviada! Clique em "Salvar White Label" para aplicar.')
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao enviar imagem.')
    } finally {
      setBusy(false)
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanName = brandName.trim()
    if (!cleanName) {
      showToast('Informe o nome da plataforma.')
      return
    }
    setSaving(true)
    try {
      const updated = await updateWhiteLabelSettings({
        brand_name: cleanName,
        logo_icon_url: logoIconUrl.trim() || null,
        login_image_url: loginImageUrl.trim() || null,
      })
      setSettings(updated)
      showToast('Configurações de White Label salvas com sucesso!')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar White Label.')
    } finally {
      setSaving(false)
    }
  }

  const handleReset = async () => {
    setResetting(true)
    try {
      const defaults = await resetWhiteLabelSettings()
      setSettings(defaults)
      setBrandName(defaults.brand_name)
      setLogoIconUrl('')
      setLoginImageUrl('')
      showToast('White Label restaurado para o padrão Smart VSL.')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao restaurar padrão.')
    } finally {
      setResetting(false)
    }
  }

  const previewLogoUrl = resolveWhiteLabelAssetUrl(logoIconUrl)
  const previewLoginUrl =
    resolveWhiteLabelAssetUrl(loginImageUrl, '/login-hero-3d.jpg') || '/login-hero-3d.jpg'

  return (
    <form
      data-testid="white-label-tab"
      autoComplete="off"
      onSubmit={handleSave}
      style={{ display: 'grid', gap: '1.5rem', maxWidth: '1100px' }}
    >
      {/* Card 1: Nome e Ícone da Marca */}
      <section style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginBottom: '0.35rem' }}>
          <Palette size={20} color="#0284c7" />
          <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#1e293b' }}>
            Identidade da Plataforma
          </h3>
        </div>
        <p style={{ margin: '0 0 1.25rem', fontSize: '0.85rem', color: '#64748b' }}>
          Personalize o nome e o ícone exibidos na barra superior, na tela de login e na aba do navegador.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', alignItems: 'start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <label
                htmlFor="wl-brand-name"
                style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.4rem' }}
              >
                Nome da Plataforma
              </label>
              <input
                id="wl-brand-name"
                name="wl_platform_brand_name"
                type="text"
                autoComplete="off"
                maxLength={80}
                data-testid="wl-brand-name-input"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder="Ex.: Minha VSL Pro"
                style={{
                  width: '100%',
                  padding: '0.65rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.9rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label
                htmlFor="wl-logo-url"
                style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.4rem' }}
              >
                Ícone / Logo (PNG, JPG ou WebP — máx. 2 MB)
              </label>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <input
                  id="wl-logo-url"
                  name="wl_platform_logo_url"
                  type="text"
                  autoComplete="off"
                  data-testid="wl-logo-url-input"
                  value={logoIconUrl}
                  onChange={(e) => setLogoIconUrl(e.target.value)}
                  placeholder="Deixe vazio para o ícone padrão ou cole uma URL"
                  style={{
                    flex: 1,
                    padding: '0.65rem 0.85rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box',
                  }}
                />
                <input
                  ref={logoFileRef}
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                  data-testid="wl-logo-file-input"
                  onChange={(e) => void handleUpload(e, 'logo_icon')}
                  style={{ display: 'none' }}
                />
                <button
                  type="button"
                  data-testid="wl-logo-upload-btn"
                  disabled={uploadingLogo}
                  onClick={() => logoFileRef.current?.click()}
                  style={secondaryButtonStyle}
                >
                  <Upload size={15} />
                  {uploadingLogo ? 'Enviando...' : 'Enviar'}
                </button>
                {logoIconUrl && (
                  <button
                    type="button"
                    data-testid="wl-logo-clear-btn"
                    title="Voltar para ícone padrão"
                    onClick={() => setLogoIconUrl('')}
                    style={{ ...secondaryButtonStyle, padding: '0.55rem' }}
                  >
                    <X size={15} />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Prévia ao vivo do cabeçalho */}
          <div
            style={{
              backgroundColor: '#f8fafc',
              border: '1px dashed #cbd5e1',
              borderRadius: '12px',
              padding: '1.25rem',
            }}
          >
            <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748b', marginBottom: '0.85rem' }}>
              Prévia da Barra Superior
            </div>
            <div
              data-testid="wl-brand-preview"
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '0.85rem 1.25rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.65rem',
              }}
            >
              {previewLogoUrl ? (
                <img
                  src={previewLogoUrl}
                  alt={brandName || 'Logo'}
                  style={{ width: '36px', height: '36px', borderRadius: '8px', objectFit: 'cover' }}
                />
              ) : (
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '8px',
                    background: 'linear-gradient(135deg, #ef4444, #dc2626)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Play size={18} color="#ffffff" fill="#ffffff" style={{ marginLeft: '2px' }} />
                </div>
              )}
              <span style={{ fontSize: '1.3rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                {brandName.trim() || 'Smart VSL'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Card 2: Imagem da Tela de Login */}
      <section style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', marginBottom: '0.35rem' }}>
          <ImageIcon size={20} color="#0284c7" />
          <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#1e293b' }}>
            Imagem da Tela de Login
          </h3>
        </div>
        <p style={{ margin: '0 0 1.25rem', fontSize: '0.85rem', color: '#64748b' }}>
          Substitua a arte exibida no lado direito da tela de login por uma imagem própria (PNG, JPG ou WebP — máx. 5 MB).
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: '1.5rem', alignItems: 'start' }}>
          <div>
            <label
              htmlFor="wl-login-img-url"
              style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.4rem' }}
            >
              URL ou Upload da Imagem de Login
            </label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                id="wl-login-img-url"
                name="wl_platform_login_img_url"
                type="text"
                autoComplete="off"
                data-testid="wl-login-image-url-input"
                value={loginImageUrl}
                onChange={(e) => setLoginImageUrl(e.target.value)}
                placeholder="Deixe vazio para usar a arte 3D padrão"
                style={{
                  flex: 1,
                  padding: '0.65rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.85rem',
                  boxSizing: 'border-box',
                }}
              />
              <input
                ref={loginFileRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                data-testid="wl-login-image-file-input"
                onChange={(e) => void handleUpload(e, 'login_image')}
                style={{ display: 'none' }}
              />
              <button
                type="button"
                data-testid="wl-login-image-upload-btn"
                disabled={uploadingLoginImg}
                onClick={() => loginFileRef.current?.click()}
                style={secondaryButtonStyle}
              >
                <Upload size={15} />
                {uploadingLoginImg ? 'Enviando...' : 'Enviar imagem'}
              </button>
              {loginImageUrl && (
                <button
                  type="button"
                  data-testid="wl-login-image-clear-btn"
                  title="Voltar para arte 3D padrão"
                  onClick={() => setLoginImageUrl('')}
                  style={{ ...secondaryButtonStyle, padding: '0.55rem' }}
                >
                  <X size={15} />
                </button>
              )}
            </div>
            <p style={{ margin: '0.5rem 0 0', fontSize: '0.78rem', color: '#64748b' }}>
              Recomendado: imagem vertical ou 4:3 em alta resolução (ex.: 1080×1350 ou 1200×900).
            </p>
          </div>

          <div
            style={{
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              overflow: 'hidden',
              height: '200px',
            }}
          >
            <img
              src={previewLoginUrl}
              alt="Prévia da imagem da tela de login"
              data-testid="wl-login-image-preview"
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          </div>
        </div>
      </section>

      {/* Ações */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          data-testid="wl-reset-btn"
          disabled={resetting || saving}
          onClick={() => void handleReset()}
          style={secondaryButtonStyle}
        >
          <RotateCcw size={15} />
          {resetting ? 'Restaurando...' : 'Restaurar Padrão'}
        </button>

        <button
          type="submit"
          data-testid="wl-save-btn"
          disabled={saving || resetting || uploadingLogo || uploadingLoginImg}
          style={primaryButtonStyle}
        >
          <Save size={16} />
          {saving ? 'Salvando...' : 'Salvar White Label'}
        </button>
      </div>
    </form>
  )
}
