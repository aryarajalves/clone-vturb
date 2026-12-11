import React from 'react'
import { Play } from 'lucide-react'
import { useWhiteLabel } from '../contexts/WhiteLabelContext'
import { resolveWhiteLabelAssetUrl } from '../services/whiteLabelApi'

interface BrandLogoProps {
  iconSize?: number
  fontSize?: string
  testIdPrefix?: string
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  iconSize = 34,
  fontSize = '1.25rem',
  testIdPrefix = 'brand',
}) => {
  const { settings } = useWhiteLabel()
  const brandName = settings.brand_name || 'Smart VSL'
  const customIconUrl = resolveWhiteLabelAssetUrl(settings.logo_icon_url)

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
      {customIconUrl ? (
        <img
          src={customIconUrl}
          alt={brandName}
          data-testid={`${testIdPrefix}-custom-icon`}
          style={{
            width: `${iconSize}px`,
            height: `${iconSize}px`,
            borderRadius: '8px',
            objectFit: 'cover',
            flexShrink: 0,
            boxShadow: '0 2px 6px rgba(15, 23, 42, 0.12)',
          }}
        />
      ) : (
        <div
          data-testid={`${testIdPrefix}-default-icon`}
          style={{
            width: `${iconSize}px`,
            height: `${iconSize}px`,
            borderRadius: '8px',
            backgroundColor: '#ef4444',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            boxShadow: '0 2px 6px rgba(239, 68, 68, 0.35)',
          }}
        >
          <Play size={Math.round(iconSize * 0.52)} color="#ffffff" fill="#ffffff" />
        </div>
      )}
      <span
        data-testid={`${testIdPrefix}-name`}
        style={{
          fontSize,
          fontWeight: 800,
          letterSpacing: '-0.02em',
          color: '#0f172a',
        }}
      >
        {brandName}
      </span>
    </div>
  )
}
