import { useId } from 'react'
import { cx } from './cx'

const CONTROL = 'h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-sm text-ink transition-colors duration-150 placeholder:text-ink-3 hover:border-ink-3 disabled:bg-subtle'

/** Champ texte/nombre avec libellé, aide et unité intégrée en suffixe (« W », « €/kWh »). */
export function TextField({ label, hint, unit, className, id, ...input }) {
  const autoId = useId()
  const fieldId = id || autoId
  return (
    <div className={className}>
      <label htmlFor={fieldId} className="block text-sm font-medium text-ink-2">{label}</label>
      <div className="relative mt-1.5">
        <input id={fieldId} className={cx(CONTROL, 'num', unit && 'pr-16')} aria-describedby={hint ? `${fieldId}-hint` : undefined} {...input} />
        {unit && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm font-medium text-ink-3">{unit}</span>}
      </div>
      {hint && <p id={`${fieldId}-hint`} className="mt-1 text-xs text-ink-3">{hint}</p>}
    </div>
  )
}

export function SelectField({ label, className, id, children, ...select }) {
  const autoId = useId()
  const fieldId = id || autoId
  return (
    <div className={className}>
      {label && <label htmlFor={fieldId} className="block text-sm font-medium text-ink-2">{label}</label>}
      <select id={fieldId} className={cx(CONTROL, label && 'mt-1.5')} {...select}>{children}</select>
    </div>
  )
}

export function Checkbox({ label, ...input }) {
  return (
    <label className="flex items-center gap-2 text-sm text-ink-2">
      <input type="checkbox" className="size-4 rounded border-line-strong accent-[var(--color-brand)]" {...input} />
      {label}
    </label>
  )
}
