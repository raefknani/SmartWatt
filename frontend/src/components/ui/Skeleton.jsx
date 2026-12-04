import { cx } from './cx'

/** Bloc de chargement (pulsation désactivée si mouvement réduit). */
export function Skeleton({ className }) {
  return <span className={cx('block animate-pulse rounded-md bg-line', className)} aria-hidden="true" />
}

export function CardSkeleton({ lines = 3, className }) {
  return (
    <div className={cx('rounded-card border border-line bg-surface p-5 shadow-card', className)} aria-busy="true" aria-label="Chargement">
      <Skeleton className="h-4 w-32" />
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} className={cx('mt-3 h-4', index % 2 ? 'w-2/3' : 'w-full')} />
      ))}
    </div>
  )
}
