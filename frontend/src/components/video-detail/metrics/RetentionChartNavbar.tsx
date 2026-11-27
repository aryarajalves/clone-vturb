import React, { useState, useRef, useEffect } from 'react'
import { RotateCcw, ChevronDown } from 'lucide-react'
import type { BreakdownTab } from './VTurbMetricsBreakdown'

export type ChartTab = 'retention' | 'hourly' | BreakdownTab | 'leads'

const PRIMARY_TAB_IDS: ChartTab[] = ['retention', 'hourly', 'leads']

interface RetentionChartNavbarProps {
  tabs: { id: ChartTab; label: string }[]
  activeTab: ChartTab
  onSelectTab: (tab: ChartTab) => void
  showConversions: boolean
  onToggleConversions: () => void
}

export const RetentionChartNavbar: React.FC<RetentionChartNavbarProps> = ({
  tabs,
  activeTab,
  onSelectTab,
  showConversions,
  onToggleConversions,
}) => {
  const [isMoreOpen, setIsMoreOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const primaryTabs = tabs.filter((tab) => PRIMARY_TAB_IDS.includes(tab.id))
  const moreTabs = tabs.filter((tab) => !PRIMARY_TAB_IDS.includes(tab.id))
  const activeMoreTab = moreTabs.find((tab) => tab.id === activeTab)

  useEffect(() => {
    if (!isMoreOpen) return

    const handleMouseDown = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsMoreOpen(false)
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMoreOpen(false)
      }
    }

    document.addEventListener('mousedown', handleMouseDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleMouseDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isMoreOpen])

  const handleSelectMoreTab = (tabId: ChartTab) => {
    onSelectTab(tabId)
    setIsMoreOpen(false)
  }

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '1rem',
        borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
        paddingBottom: '0.75rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '1.25rem' }}>
        {primaryTabs.map((tab) => {
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`vturb-tab-${tab.id}`}
              onClick={() => {
                setIsMoreOpen(false)
                onSelectTab(tab.id)
              }}
              style={{
                background: 'transparent',
                border: 'none',
                borderBottom: isActive ? '2px solid #38bdf8' : '2px solid transparent',
                padding: '0.4rem 0.2rem',
                color: isActive ? '#ffffff' : '#94a3b8',
                fontWeight: isActive ? 700 : 500,
                fontSize: '0.88rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease',
              }}
            >
              {tab.label}
            </button>
          )
        })}

        {moreTabs.length > 0 && (
          <div ref={dropdownRef} style={{ position: 'relative' }}>
            <button
              type="button"
              data-testid="vturb-tab-more-btn"
              aria-haspopup="menu"
              aria-expanded={isMoreOpen}
              onClick={() => setIsMoreOpen((prev) => !prev)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: isMoreOpen ? 'rgba(255, 255, 255, 0.06)' : 'transparent',
                border: 'none',
                borderBottom: activeMoreTab ? '2px solid #38bdf8' : '2px solid transparent',
                borderRadius: isMoreOpen ? '6px 6px 0 0' : undefined,
                padding: '0.4rem 0.5rem',
                color: activeMoreTab || isMoreOpen ? '#ffffff' : '#94a3b8',
                fontWeight: activeMoreTab ? 700 : 500,
                fontSize: '0.88rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease',
              }}
            >
              <span>{activeMoreTab ? activeMoreTab.label : 'Mais opções'}</span>
              <ChevronDown
                size={15}
                style={{
                  transform: isMoreOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                  transition: 'transform 0.15s ease',
                }}
              />
            </button>

            {isMoreOpen && (
              <div
                role="menu"
                data-testid="vturb-tab-more-menu"
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 8px)',
                  left: 0,
                  minWidth: '210px',
                  background: '#0f172a',
                  border: '1px solid rgba(148, 163, 184, 0.2)',
                  borderRadius: '10px',
                  padding: '0.35rem',
                  boxShadow: '0 12px 28px rgba(0, 0, 0, 0.55)',
                  zIndex: 30,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2px',
                }}
              >
                {moreTabs.map((tab) => {
                  const isItemActive = activeTab === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="menuitem"
                      data-testid={`vturb-tab-${tab.id}`}
                      onClick={() => handleSelectMoreTab(tab.id)}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        background: isItemActive ? 'rgba(56, 189, 248, 0.14)' : 'transparent',
                        border: 'none',
                        borderRadius: '7px',
                        padding: '0.5rem 0.75rem',
                        color: isItemActive ? '#38bdf8' : '#cbd5e1',
                        fontWeight: isItemActive ? 600 : 500,
                        fontSize: '0.85rem',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        transition: 'background 0.15s ease, color 0.15s ease',
                      }}
                    >
                      {tab.label}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Lado Direito: Toggle Conversões & Info de Atualização */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', fontSize: '0.8rem', color: '#94a3b8' }}>
        <label
          data-testid="vturb-toggle-conversions"
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}
        >
          <span>Conversões</span>
          <div
            onClick={onToggleConversions}
            style={{
              width: '36px',
              height: '20px',
              borderRadius: '10px',
              background: showConversions ? '#10b981' : '#334155',
              position: 'relative',
              transition: 'background 0.2s ease',
            }}
          >
            <div
              style={{
                width: '16px',
                height: '16px',
                borderRadius: '50%',
                background: '#ffffff',
                position: 'absolute',
                top: '2px',
                left: showConversions ? '18px' : '2px',
                transition: 'left 0.2s ease',
              }}
            />
          </div>
        </label>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#64748b' }}>
          <RotateCcw size={13} />
          <span>Atualizado há 2 minutos</span>
        </div>
      </div>
    </div>
  )
}
