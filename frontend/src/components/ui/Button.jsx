import { Loader2 } from 'lucide-react'
import { cx } from './cx'

const VARIANTS = {
  primary: 'bg-brand text-white hover:bg-brand-hover disabled:bg-ink-3',
  secondary: 'border border-line-strong bg-surface text-ink hover:bg-subtle',
  ghost: 'text-ink-2 hover:bg-subtle hover:text-ink',
  danger: 'bg-danger text-white hover:bg-danger-strong',
}
const SIZES = {
  sm: 'h-8 gap-1.5 px-3 text-xs',
  md: 'h-10 gap-2 px-4 text-sm',
  lg: 'h-11 gap-2 px-5 text-sm',
}
const ICON_ONLY = { sm: 'size-8', md: 'size-10', lg: 'size-11' }

/**
 * Bouton unique de l'application. `iconOnly` exige un `aria-label`.
 * `loading` désactive le bouton et remplace l'icône par un indicateur.
 */
export function Button({ variant = 'secondary', size = 'md', icon: Icon, iconOnly = false, loading = false, className, children, type = 'button', disabled, ...rest }) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-control font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60',
        VARIANTS[variant],
        iconOnly ? ICON_ONLY[size] : SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading
        ? <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        : Icon && <Icon className="size-4" aria-hidden="true" />}
      {!iconOnly && children}
    </button>
  )
}
