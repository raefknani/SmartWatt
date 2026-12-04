import { cx } from './cx'

/** Interrupteur ON/OFF (role="switch"). Le libellé accessible est obligatoire. */
export function Switch({ checked, onChange, label, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 disabled:opacity-50',
        checked ? 'bg-success' : 'bg-line-strong',
      )}
    >
      <span className={cx('inline-block size-5 rounded-full bg-white shadow transition-transform duration-150', checked ? 'translate-x-5.5' : 'translate-x-0.5')} />
    </button>
  )
}
