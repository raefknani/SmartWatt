import { Info } from 'lucide-react'
import { useId } from 'react'

/** Petite explication au survol ou au focus clavier (pas seulement au survol). */
export function InfoTip({ children, label = 'Plus d’informations', align = 'center' }) {
  const id = useId()
  return (
    <span className="group relative inline-flex">
      <button type="button" aria-label={label} aria-describedby={id} className="rounded-full text-ink-3 hover:text-ink">
        <Info className="size-3.5" aria-hidden="true" />
      </button>
      <span
        id={id}
        role="tooltip"
        // display:none tant que fermé : une bulle invisible élargirait la page sur mobile.
        className={`pointer-events-none absolute bottom-full z-30 mb-2 hidden w-56 max-w-[calc(100vw-2rem)] rounded-control bg-ink px-3 py-2 text-xs font-normal leading-relaxed text-white shadow-pop group-focus-within:block group-hover:block ${
          align === 'end' ? 'right-0' : align === 'start' ? 'left-0' : 'left-1/2 -translate-x-1/2'
        }`}
      >
        {children}
      </span>
    </span>
  )
}
