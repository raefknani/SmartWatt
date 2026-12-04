import { X } from 'lucide-react'
import { useEffect, useId, useRef } from 'react'
import { Button } from './Button'

/**
 * Fenêtre modale accessible : rôle dialog, titre relié, Échap pour fermer,
 * focus placé dans la fenêtre à l'ouverture puis rendu à l'élément d'origine.
 */
export function Modal({ open, title, description, onClose, children, footer, size = 'md' }) {
  const titleId = useId()
  const panel = useRef(null)
  // Ref : l'effet ne dépend que de `open`, sinon le focus sauterait à chaque rendu.
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose }, [onClose])

  useEffect(() => {
    if (!open) return undefined
    const previous = document.activeElement
    const onKey = (event) => { if (event.key === 'Escape') closeRef.current() }
    document.addEventListener('keydown', onKey)
    const first = panel.current?.querySelector('input, select, textarea, button:not([data-close])')
    ;(first || panel.current)?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      previous?.focus?.()
    }
  }, [open])

  if (!open) return null
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/50 p-0 sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`flex max-h-[92vh] w-full flex-col rounded-t-card bg-surface shadow-pop sm:rounded-card ${size === 'sm' ? 'sm:max-w-md' : 'sm:max-w-xl'}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            <h2 id={titleId} className="text-lg font-bold text-ink">{title}</h2>
            {description && <p className="mt-1 text-sm text-ink-3">{description}</p>}
          </div>
          <Button variant="ghost" size="sm" iconOnly icon={X} aria-label="Fermer" data-close onClick={onClose} />
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}
