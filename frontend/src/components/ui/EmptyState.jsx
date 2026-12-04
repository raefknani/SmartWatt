import { cx } from './cx'
import { TONE } from './tones'

/** État vide ou d'erreur : icône dans un cercle teinté, titre, explication, action. */
export function EmptyState({ icon: Icon, tone = 'neutral', title, description, action, className }) {
  const colors = TONE[tone]
  return (
    <div className={cx('flex flex-col items-center px-6 py-10 text-center', className)}>
      {Icon && (
        <span className={cx('grid size-14 place-items-center rounded-full', colors.soft, colors.text)}>
          <Icon className="size-7" aria-hidden="true" />
        </span>
      )}
      <p className="mt-4 font-semibold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-sm text-sm text-ink-3">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
