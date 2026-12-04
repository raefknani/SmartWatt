import { Info } from 'lucide-react'
import { useId } from 'react'

/** Petite explication au survol ou au focus clavier (pas seulement au survol). */
export function InfoTip({ children, label = 'Plus d’informations' }) {
  const id = useId()
  return (
    <span className="group relative inline-flex">
      <button type="button" aria-label={label} aria-describedby={id} className="rounded-full text-ink-3 hover:text-ink">
        <Info className="size-3.5" aria-hidden="true" />
      </button>
      <span
        id={id}
        role="tooltip"
        className="pointer-events-none invisible absolute bottom-full left-1/2 z-30 mb-2 w-60 -translate-x-1/2 rounded-control bg-ink px-3 py-2 text-xs font-normal leading-relaxed text-white opacity-0 shadow-pop transition-opacity duration-150 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
      >
        {children}
      </span>
    </span>
  )
}
