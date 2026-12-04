import { cx } from './cx'

/** Surface de base : un seul rayon, une seule ombre, une bordure fine. */
export function Card({ title, subtitle, icon: Icon, action, className, bodyClassName, children, as: Tag = 'section', ...rest }) {
  return (
    <Tag className={cx('min-w-0 rounded-card border border-line bg-surface shadow-card', className)} {...rest}>
      {(title || action) && (
        <header className="flex flex-wrap items-start justify-between gap-3 px-4 pt-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            {Icon && <Icon className="size-4 shrink-0 text-ink-3" aria-hidden="true" />}
            <div className="min-w-0">
              {title && <h2 className="truncate text-sm font-semibold text-ink">{title}</h2>}
              {subtitle && <p className="mt-0.5 text-xs text-ink-3">{subtitle}</p>}
            </div>
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={cx('px-4 pb-4 sm:px-5', title || action ? 'pt-3' : 'pt-4', bodyClassName)}>{children}</div>
    </Tag>
  )
}
