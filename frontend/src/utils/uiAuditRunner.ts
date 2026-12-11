import type { UiAuditReport, UiAuditSectionResult } from '../types/audit'

const BLOCKED_BUTTON_TERMS = [
  'excluir',
  'apagar',
  'deletar',
  'delete',
  'remover',
  'sair',
  'logout',
  'desconectar',
  'salvar',
  'enviar',
  'disparar',
  'publicar',
  'confirmar',
  'criar',
  'novo',
  'adicionar',
  'editar',
  'alterar',
  'atualizar',
  'resetar',
  'redefinir',
  'limpar',
  'restaurar',
  'fazer backup',
  'baixar',
  'download',
  'exportar',
  'importar backup',
  'executar auditoria',
  'auditoria da plataforma',
  'tab-server-audit',
  'pagar',
  'comprar',
  'assinar',
  'bloquear',
  'banir',
  'revogar',
  'testar webhook',
  'copiar',
  'selecionar todos',
  'desmarcar todos',
  'voltar para meus vídeos',
  'voltar aos vídeos',
]

export function isSafeButtonToClick(el: HTMLElement): boolean {
  if (!el) return false
  if (el.getAttribute('data-audit-ignore') === 'true') return false
  if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') {
    return false
  }
  const typeAttr = (el.getAttribute('type') || '').toLowerCase()
  if (typeAttr === 'submit' || typeAttr === 'reset') return false

  const signature = [
    el.textContent || '',
    el.getAttribute('aria-label') || '',
    el.getAttribute('title') || '',
    el.getAttribute('data-testid') || '',
  ]
    .join(' ')
    .toLowerCase()
    .trim()

  if (!signature) return false
  return !BLOCKED_BUTTON_TERMS.some((term) => signature.includes(term))
}

const delay = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms))

async function waitForSelector(
  doc: Document,
  selector: string,
  maxWaitMs = 4000
): Promise<HTMLElement | null> {
  const started = performance.now()
  while (performance.now() - started < maxWaitMs) {
    const found = doc.querySelector<HTMLElement>(selector)
    if (found) return found
    await delay(100)
  }
  return null
}

async function waitForScreenReady(doc: Document, maxWaitMs = 3500): Promise<void> {
  const started = performance.now()
  while (performance.now() - started < maxWaitMs) {
    const text = (doc.body?.textContent || '').trim()
    const isStillLoading =
      text.includes('Carregando painel...') ||
      text.includes('Carregando dados de usuários...') ||
      text.includes('Carregando métricas de infraestrutura...') ||
      text.includes('Carregando contêineres')
    if (!isStillLoading && text.length > 20) {
      await delay(180)
      return
    }
    await delay(120)
  }
}

async function clickSafeButtonsInContainer(
  win: Window,
  doc: Document,
  root: HTMLElement,
  activeErrors: string[],
  maxButtons = 16
): Promise<number> {
  let clicked = 0
  const visitedKeys = new Set<string>()

  // Faz até 2 passadas para alcançar sub-abas que só aparecem após clicar em um menu expansível (ex: Controles)
  for (let pass = 0; pass < 2; pass += 1) {
    const buttons = Array.from(root.querySelectorAll<HTMLElement>('button, [role="tab"]')).filter(
      (btn) => !btn.closest('[data-testid="sidebar"]') && isSafeButtonToClick(btn)
    )

    for (const btn of buttons) {
      if (clicked >= maxButtons) return clicked
      if (!doc.contains(btn)) continue
      const key =
        btn.getAttribute('data-testid') ||
        `${(btn.textContent || '').trim().slice(0, 60)}-${btn.getAttribute('title') || ''}`
      if (!key || visitedKeys.has(key)) continue
      visitedKeys.add(key)

      try {
        btn.click()
        clicked += 1
        await delay(180)
        win.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      } catch (clickErr: unknown) {
        const msg = clickErr instanceof Error ? clickErr.message : String(clickErr)
        activeErrors.push(`Erro ao clicar em botão (${key}): ${msg}`)
      }
    }
  }
  return clicked
}

export async function runBackgroundUiAudit(
  onSectionDone?: (section: UiAuditSectionResult, index: number, total: number) => void
): Promise<UiAuditReport> {
  const startedAt = performance.now()
  const iframe = document.createElement('iframe')
  iframe.setAttribute('aria-hidden', 'true')
  iframe.style.position = 'fixed'
  iframe.style.left = '-9999px'
  iframe.style.top = '0'
  iframe.style.width = '1280px'
  iframe.style.height = '800px'
  iframe.style.opacity = '0'
  iframe.style.pointerEvents = 'none'
  iframe.src = `${window.location.origin}/?__ui_audit=1`

  const sections: UiAuditSectionResult[] = []
  let activeErrors: string[] = []

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('Timeout ao carregar iframe de auditoria')), 15000)
      iframe.onload = () => {
        window.clearTimeout(timeout)
        resolve()
      }
      iframe.onerror = () => {
        window.clearTimeout(timeout)
        reject(new Error('Erro ao carregar iframe de auditoria'))
      }
      document.body.appendChild(iframe)
    })

    const win = iframe.contentWindow
    const doc = iframe.contentDocument
    if (!win || !doc) {
      throw new Error('Contexto do iframe inacessível.')
    }

    for (let i = 0; i < 30; i += 1) {
      if (doc.querySelector('[data-audit-nav-item], [data-testid^="nav-item-"]')) break
      await delay(200)
    }

    // Intercepta fetch, console.error, onerror e unhandledrejection dentro do iframe
    const originalFetch = win.fetch.bind(win)
    win.fetch = async (...args: Parameters<typeof fetch>) => {
      try {
        const res = await originalFetch(...args)
        if (res.status >= 400) {
          const urlStr = typeof args[0] === 'string' ? args[0] : (args[0] as Request)?.url || ''
          activeErrors.push(`HTTP ${res.status} em ${urlStr}`)
        }
        return res
      } catch (err: unknown) {
        if (err instanceof Error && err.name !== 'AbortError') {
          activeErrors.push(`Erro de rede: ${err.message}`)
        }
        throw err
      }
    }

    const origConsoleError = (win as unknown as { console: Console }).console.error.bind(
      (win as unknown as { console: Console }).console
    )
    ;(win as unknown as { console: Console }).console.error = (...cArgs: unknown[]) => {
      const msg = cArgs.map((a) => String(a)).join(' ')
      if (msg && !msg.includes('Warning:')) {
        activeErrors.push(`Console error: ${msg.slice(0, 180)}`)
      }
      origConsoleError(...cArgs)
    }

    win.addEventListener('error', (ev) => {
      activeErrors.push(`Runtime error: ${ev.message || 'Erro desconhecido'}`)
    })
    win.addEventListener('unhandledrejection', (ev) => {
      activeErrors.push(`Promise rejeitada: ${String(ev.reason || 'Erro desconhecido').slice(0, 160)}`)
    })

    // Expande categorias recolhidas da barra lateral se houver
    const collapsedToggles = Array.from(
      doc.querySelectorAll<HTMLElement>('[data-testid^="nav-category-toggle-"][aria-expanded="false"]')
    )
    for (const toggle of collapsedToggles) {
      toggle.click()
      await delay(100)
    }

    // Coleta os IDs e labels da barra lateral (re-buscando no DOM em cada passo para resistir a desmontagens)
    const initialNavItems = Array.from(
      doc.querySelectorAll<HTMLElement>('[data-audit-nav-item], [data-testid^="nav-item-"]')
    ).map((el, idx) => ({
      id: el.getAttribute('data-audit-nav-item') || el.getAttribute('data-testid') || `section-${idx + 1}`,
      label: (el.textContent || `Seção ${idx + 1}`).trim(),
    }))

    let estimatedTotal = initialNavItems.length

    for (let idx = 0; idx < initialNavItems.length; idx += 1) {
      const item = initialNavItems[idx]
      const secStart = performance.now()
      activeErrors = []
      let buttonsTested = 0

      // Garante que a barra lateral esteja visível (ex: após sair da Central de Ajuda)
      let navEl = doc.querySelector<HTMLElement>(
        `[data-audit-nav-item="${item.id}"], [data-testid="${item.id}"]`
      )
      if (!navEl) {
        const backDocs = doc.querySelector<HTMLElement>('[data-testid="btn-back-to-videos"]')
        if (backDocs) {
          backDocs.click()
        }
        const backVideo = doc.querySelector<HTMLElement>('[data-testid="back-to-videos-btn"]')
        if (backVideo) {
          backVideo.click()
        }
        navEl = await waitForSelector(
          doc,
          `[data-audit-nav-item="${item.id}"], [data-testid="${item.id}"]`,
          4000
        )
      }

      try {
        if (!navEl) {
          activeErrors.push(`Item de menu '${item.label}' não encontrado na barra lateral.`)
        } else {
          navEl.click()
          if (item.id === 'docs') {
            await waitForSelector(doc, '[data-testid="btn-back-to-videos"]', 5000)
          }
          await waitForScreenReady(doc)

          const rootEl =
            doc.querySelector<HTMLElement>('main') ||
            doc.querySelector<HTMLElement>('[data-testid="documentation-view"]') ||
            doc.body
          if (!rootEl || !rootEl.textContent || rootEl.textContent.trim().length < 5) {
            activeErrors.push('Área principal renderizou vazia (possível crash/tela branca).')
          } else {
            buttonsTested = await clickSafeButtonsInContainer(win, doc, rootEl, activeErrors, 16)
          }
        }
      } catch (secErr: unknown) {
        const msg = secErr instanceof Error ? secErr.message : String(secErr)
        activeErrors.push(`Falha ao abrir seção: ${msg}`)
      }

      const uniqueErrors = Array.from(new Set(activeErrors))
      const result: UiAuditSectionResult = {
        id: item.id,
        label: item.label,
        buttons_tested: buttonsTested,
        duration_ms: Math.round(performance.now() - secStart),
        status: uniqueErrors.length === 0 ? 'ok' : 'error',
        errors: uniqueErrors,
      }
      sections.push(result)
      onSectionDone?.(result, sections.length, estimatedTotal)

      // Se estamos na Central de Ajuda (que oculta a barra lateral), volta e aguarda a Sidebar remontar
      if (item.id === 'docs') {
        const backDocs = await waitForSelector(doc, '[data-testid="btn-back-to-videos"]', 5000)
        if (backDocs) {
          backDocs.click()
          await waitForSelector(doc, '[data-testid="sidebar"]', 5000)
          await waitForScreenReady(doc)
        }
      }

      // Varredura profunda dentro de cada vídeo listado em "Meus vídeos"
      if (item.id === 'videos') {
        const videoButtons = Array.from(
          doc.querySelectorAll<HTMLElement>('[data-audit-video-open]')
        )
          .slice(0, 10)
          .map((btn) => ({
            id: btn.getAttribute('data-audit-video-open') || '',
            title: btn.getAttribute('data-audit-video-title') || 'Vídeo',
          }))
          .filter((v) => Boolean(v.id))

        estimatedTotal += videoButtons.length
        result.buttons_tested += videoButtons.length

        for (const vid of videoButtons) {
          const vidStart = performance.now()
          activeErrors = []
          let vidButtonsTested = 0

          try {
            const openBtn = doc.querySelector<HTMLElement>(`[data-audit-video-open="${vid.id}"]`)
            if (!openBtn) {
              activeErrors.push(`Botão para abrir o vídeo '${vid.title}' não encontrado.`)
            } else {
              openBtn.click()
              await waitForSelector(doc, '[data-testid="back-to-videos-btn"]', 5000)
              await waitForScreenReady(doc)

              const detailContainer =
                doc.querySelector<HTMLElement>('[data-testid="video-detail-view"]') ||
                doc.querySelector<HTMLElement>('main') ||
                doc.body
              if (!detailContainer || !detailContainer.textContent?.trim()) {
                activeErrors.push(`Tela de detalhes do vídeo '${vid.title}' renderizou vazia.`)
              } else {
                vidButtonsTested = await clickSafeButtonsInContainer(
                  win,
                  doc,
                  detailContainer,
                  activeErrors,
                  20
                )
              }

              // Volta para a lista de vídeos para testar o próximo
              const backBtn = doc.querySelector<HTMLElement>('[data-testid="back-to-videos-btn"]')
              if (backBtn) {
                backBtn.click()
                await waitForScreenReady(doc)
              }
            }
          } catch (vidErr: unknown) {
            const msg = vidErr instanceof Error ? vidErr.message : String(vidErr)
            activeErrors.push(`Erro ao auditar vídeo '${vid.title}': ${msg}`)
          }

          const vidResult: UiAuditSectionResult = {
            id: `video-${vid.id}`,
            label: `Meus vídeos → ${vid.title}`,
            buttons_tested: vidButtonsTested,
            duration_ms: Math.round(performance.now() - vidStart),
            status: activeErrors.length === 0 ? 'ok' : 'error',
            errors: Array.from(new Set(activeErrors)),
          }
          sections.push(vidResult)
          onSectionDone?.(vidResult, sections.length, estimatedTotal)
        }
      }
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Erro inesperado na varredura de interface.'
    sections.push({
      id: 'runner',
      label: 'Motor de Varredura UI',
      buttons_tested: 0,
      duration_ms: Math.round(performance.now() - startedAt),
      status: 'error',
      errors: [msg],
    })
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe)
    }
  }

  return {
    duration_ms: Math.round(performance.now() - startedAt),
    total_sections: sections.length,
    ok_sections: sections.filter((s) => s.status === 'ok').length,
    total_buttons_tested: sections.reduce((acc, s) => acc + s.buttons_tested, 0),
    sections,
  }
}
