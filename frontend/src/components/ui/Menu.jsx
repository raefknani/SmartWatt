import { MoreHorizontal } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { cx } from './cx'

/**
 * Menu d'actions « ⋯ ». items : [{ label, icon, onSelect, danger }].
 * Fermeture : clic extérieur, Échap, ou après une sélection.
 */
export function Menu({ label, items }) {
  const [open, setOpen] = useState(false)
  const root = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onPointer = (event) => { if (!root.current?.contains(event.target)) setOpen(false) }
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onPointer)
    document.addEventListener('keydown', onKey)
    root.current?.querySelector('[role="menuitem"]')?.focus()
    return () => {
      document.removeEventListener('mousedown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="grid size-8 place-items-center rounded-control text-ink-3 transition-colors duration-150 hover:bg-subtle hover:text-ink"
      >
        <MoreHorizontal className="size-4" aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-1 w-44 rounded-control border border-line bg-surface p-1 shadow-pop">
          {items.map(({ label: itemLabel, icon: Icon, onSelect, danger }) => (
            <button
              key={itemLabel}
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); onSelect() }}
              className={cx(
                'flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm',
                danger ? 'text-danger-strong hover:bg-danger-soft' : 'text-ink hover:bg-subtle',
              )}
            >
              {Icon && <Icon className="size-4" aria-hidden="true" />}
              {itemLabel}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
