import { Menu as MenuIcon, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cx } from '../ui'
import { Logo } from './Logo'
import { NAV_ITEMS } from './navigation'

function NavList({ tab, onSelect, alertsCount, compact = false }) {
  return (
    <nav aria-label="Navigation principale" className="flex flex-col gap-1">
      {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
        const active = tab === key
        const badge = key === 'alerts' && alertsCount > 0
        return (
          <button
            key={key}
            type="button"
            onClick={() => onSelect(key)}
            aria-current={active ? 'page' : undefined}
            title={compact ? label : undefined}
            className={cx(
              'group relative flex items-center rounded-control text-sm font-medium transition-colors duration-150',
              compact ? 'size-11 justify-center' : 'h-10 gap-3 px-3',
              active ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5 hover:text-white',
            )}
          >
            {/* Indicateur actif : trait couleur soleil, en plus du fond (pas la couleur seule). */}
            {active && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-accent" aria-hidden="true" />}
            <Icon className={cx('size-[18px] shrink-0', active ? 'text-accent' : 'text-slate-400 group-hover:text-white')} aria-hidden="true" />
            {compact ? <span className="sr-only">{label}</span> : <span className="flex-1 text-left">{label}</span>}
            {badge && (
              <span
                className={cx(
                  'num grid min-w-5 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white',
                  compact ? 'absolute -right-0.5 -top-0.5 h-4.5' : 'h-5',
                )}
                aria-label={`${alertsCount} alertes actives`}
              >
                {alertsCount > 99 ? '99+' : alertsCount}
              </span>
            )}
          </button>
        )
      })}
    </nav>
  )
}

/**
 * Menu latéral sombre (encre) : complet ≥ 1024 px, rail d'icônes entre 768 et
 * 1024 px, tiroir avec bouton hamburger sous 768 px.
 */
export function Sidebar({ tab, onSelect, alertsCount }) {
  const [drawerOpen, setDrawerOpen] = useState(false)

  useEffect(() => {
    if (!drawerOpen) return undefined
    const onKey = (event) => { if (event.key === 'Escape') setDrawerOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [drawerOpen])

  const select = (key) => {
    onSelect(key)
    setDrawerOpen(false)
  }

  return (
    <>
      {/* ≥ 1024 px : menu complet */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-brand px-4 py-5 lg:flex">
        <div className="px-1"><Logo /></div>
        <p className="mb-2 mt-8 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Menu</p>
        <NavList tab={tab} onSelect={select} alertsCount={alertsCount} />
        <p className="mt-auto px-3 text-xs leading-relaxed text-slate-400">
          Données issues d’une maison simulée (PV 5 kWc, batterie 10 kWh).
        </p>
      </aside>

      {/* 768–1023 px : rail d'icônes */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[4.5rem] flex-col items-center gap-8 bg-brand py-5 md:flex lg:hidden">
        <Logo compact />
        <NavList tab={tab} onSelect={select} alertsCount={alertsCount} compact />
      </aside>

      {/* < 768 px : barre supérieure + tiroir */}
      <div className="sticky top-0 z-40 flex items-center justify-between bg-brand px-4 py-3 md:hidden" style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
        <Logo />
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Ouvrir le menu"
          aria-expanded={drawerOpen}
          aria-controls="mobile-drawer"
          className="relative grid size-10 place-items-center rounded-control text-white hover:bg-white/10"
        >
          <MenuIcon className="size-5" aria-hidden="true" />
          {alertsCount > 0 && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-danger" aria-hidden="true" />}
        </button>
      </div>
      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-ink/50" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
          <aside id="mobile-drawer" className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-brand px-4 py-5 shadow-pop">
            <div className="mb-8 flex items-center justify-between px-1">
              <Logo />
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Fermer le menu" className="grid size-9 place-items-center rounded-control text-white hover:bg-white/10">
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            <NavList tab={tab} onSelect={select} alertsCount={alertsCount} />
          </aside>
        </div>
      )}
    </>
  )
}
