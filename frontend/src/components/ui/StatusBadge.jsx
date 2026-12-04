import { cx } from './cx'
import { TONE } from './tones'

/** Pastille d'état : couleur + texte (+ icône ou point), jamais la couleur seule. */
export function StatusBadge({ tone = 'neutral', icon: Icon, dot = false, pulse = false, children, className }) {
  const colors = TONE[tone]
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', colors.soft, colors.text, className)}>
      {Icon && <Icon className="size-3.5" aria-hidden="true" />}
      {dot && <span className={cx('size-1.5 rounded-full', colors.fill, pulse && 'animate-live')} aria-hidden="true" />}
      {children}
    </span>
  )
}
