import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react'
import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { cx } from './cx'

const ToastContext = createContext(() => {})
const ICONS = { success: CheckCircle2, error: TriangleAlert, info: Info }
const STYLES = {
  success: 'text-success-strong',
  error: 'text-danger-strong',
  info: 'text-info-strong',
}

/** Notifications éphémères (3,5 s), annoncées aux lecteurs d'écran. */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => setToasts((list) => list.filter((toast) => toast.id !== id)), [])
  const notify = useCallback((message, tone = 'success') => {
    const id = Date.now() + Math.random()
    setToasts((list) => [...list.slice(-2), { id, message, tone }])
    setTimeout(() => dismiss(id), 3500)
  }, [dismiss])

  const value = useMemo(() => notify, [notify])
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div // pb-24 : les toasts passent au-dessus du bouton flottant de l'assistant.
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[70] flex flex-col items-center gap-2 px-4 pb-24 pt-4 sm:items-end sm:pr-6" aria-live="polite" role="status">
        {toasts.map((toast) => {
          const Icon = ICONS[toast.tone] || Info
          return (
            <div key={toast.id} className="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-card border border-line bg-surface px-4 py-3 text-sm text-ink shadow-pop">
              <Icon className={cx('size-5 shrink-0', STYLES[toast.tone])} aria-hidden="true" />
              <span className="flex-1">{toast.message}</span>
              <button type="button" onClick={() => dismiss(toast.id)} className="rounded p-0.5 text-ink-3 hover:text-ink" aria-label="Fermer la notification">
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
