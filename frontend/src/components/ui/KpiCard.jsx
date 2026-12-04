import { cx } from './cx'
import { Skeleton } from './Skeleton'
import { TONE } from './tones'

/**
 * Indicateur principal : grande valeur en chiffres tabulaires, unité plus
 * petite, et une ligne d'information utile (sens du flux, total du jour…).
 * `alert` passe la carte en état critique (bordure + fond teinté).
 */
export function KpiCard({ label, icon: Icon, tone = 'neutral', value, unit, caption, alert = false, loading = false, children }) {
  const colors = TONE[tone]
  return (
    <article
      className={cx(
        'flex h-full min-w-0 flex-col rounded-card border bg-surface p-4 shadow-card transition-colors duration-200 sm:p-5',
        alert ? 'border-danger bg-danger-soft' : 'border-line',
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium text-ink-2">{label}</h3>
        {Icon && (
          <span className={cx('grid size-8 place-items-center rounded-lg', alert ? 'bg-danger text-white' : cx(colors.soft, colors.text))}>
            <Icon className="size-4" aria-hidden="true" />
          </span>
        )}
      </div>
      {loading ? (
        <>
          <Skeleton className="mt-3 h-9 w-28" />
          <Skeleton className="mt-2 h-4 w-36" />
        </>
      ) : (
        <>
          <p className="num mt-2 flex items-baseline gap-1.5 text-ink">
            <span className="text-3xl font-bold tracking-tight">{value}</span>
            {unit && <span className="text-base font-semibold text-ink-3">{unit}</span>}
          </p>
          {caption && <div className={cx('mt-1 text-sm', alert ? 'font-medium text-danger-strong' : 'text-ink-3')}>{caption}</div>}
          {children}
        </>
      )}
    </article>
  )
}
