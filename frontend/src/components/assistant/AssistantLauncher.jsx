import { Sparkles, X } from 'lucide-react'
import { useEffect } from 'react'
import { useChat } from '../../hooks/useChat'
import { cx } from '../ui'

export const PANEL_ID = 'assistant-panel'

/**
 * Bouton flottant présent sur toutes les pages (monté une seule fois dans App).
 * Ctrl+K / Cmd+K ouvre ou ferme l'assistant depuis n'importe où.
 */
export function AssistantLauncher() {
  const { isOpen, toggle, unread, launcherRef } = useChat()

  useEffect(() => {
    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault() // sinon Ctrl+K ouvre la recherche du navigateur
        toggle()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [toggle])

  return (
    <div
      className={cx('group fixed right-4 z-[45] sm:right-6', isOpen && 'max-sm:hidden')}
      style={{ bottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
    >
      {/* Infobulle (display:none hors survol/focus : n'élargit jamais la page). */}
      {!isOpen && (
        <span className="pointer-events-none absolute right-full top-1/2 mr-3 hidden -translate-y-1/2 whitespace-nowrap rounded-control bg-ink px-3 py-1.5 text-xs font-semibold text-white shadow-pop group-focus-within:block group-hover:block">
          Assistant SmartWatt <kbd className="ml-1 rounded bg-white/15 px-1 font-sans text-[10px]">Ctrl K</kbd>
        </span>
      )}
      <button
        ref={launcherRef}
        type="button"
        onClick={toggle}
        aria-label={isOpen ? 'Fermer l’assistant SmartWatt' : 'Ouvrir l’assistant SmartWatt'}
        aria-expanded={isOpen}
        aria-controls={PANEL_ID}
        aria-keyshortcuts="Control+K Meta+K"
        className="relative grid size-14 place-items-center rounded-full bg-brand text-accent shadow-pop transition-transform duration-150 hover:scale-105 hover:bg-brand-hover"
      >
        {isOpen ? <X className="size-6 text-white" aria-hidden="true" /> : <Sparkles className="size-6" aria-hidden="true" />}
        {unread && !isOpen && (
          <span className="absolute -right-0.5 -top-0.5 size-4 rounded-full bg-danger ring-2 ring-white" aria-hidden="true" />
        )}
      </button>
      {/* Annonce aux lecteurs d'écran quand une réponse arrive panneau fermé. */}
      <span className="sr-only" aria-live="polite">{unread && !isOpen ? 'Nouvelle réponse de l’assistant SmartWatt.' : ''}</span>
    </div>
  )
}
