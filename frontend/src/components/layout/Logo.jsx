import { Zap } from 'lucide-react'

export function Logo({ compact = false }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-ink" aria-hidden="true">
        <Zap className="size-5" strokeWidth={2.5} />
      </span>
      {!compact && (
        <span className="leading-tight">
          <span className="block text-base font-bold tracking-tight text-white">SmartWatt</span>
          <span className="block text-[11px] font-medium text-slate-400">Jumeau numérique</span>
        </span>
      )}
    </div>
  )
}
