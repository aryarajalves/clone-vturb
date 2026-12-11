import { lazy, Suspense } from 'react'
import { EmbedPlayer } from './components/EmbedPlayer'
import { WhiteLabelProvider } from './contexts/WhiteLabelContext'

// Carregamento sob demanda do shell administrativo para manter /embed/:id ultra leve no 4G
const AdminApp = lazy(() => import('./AdminApp'))

const adminFallback = (
  <div
    data-testid="auth-loading-screen"
    style={{
      height: '100vh',
      width: '100vw',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#f8fafc',
      color: '#64748b',
      fontSize: '1rem',
      fontWeight: 500,
      fontFamily: 'system-ui, -apple-system, sans-serif',
    }}
  >
    <span>Carregando painel do VTurb...</span>
  </div>
)

function App() {
  const searchParams = new URLSearchParams(window.location.search)
  const embedId =
    searchParams.get('embed') ||
    (window.location.pathname.startsWith('/embed/')
      ? window.location.pathname.replace('/embed/', '')
      : null)

  // O embed player é público, não requer autenticação e não baixa o bundle administrativo
  if (embedId) {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.add('embed-mode')
      document.body.classList.add('embed-mode')
    }
    return <EmbedPlayer videoId={embedId} />
  }

  return (
    <WhiteLabelProvider>
      <Suspense fallback={adminFallback}>
        <AdminApp />
      </Suspense>
    </WhiteLabelProvider>
  )
}

export default App
