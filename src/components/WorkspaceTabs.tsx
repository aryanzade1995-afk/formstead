import { translate as translateUi, useLanguage } from '@/lib/i18n/index.ts'
import { NavLink, useLocation } from 'react-router-dom'
import { useEffect, useRef } from 'react'
import { Box, ClipboardList, Ellipsis, LayoutGrid, Map, X } from 'lucide-react'
import { cx } from '@/lib/cx.ts'
import { preloadWorkspacePage } from '@/lib/workspacePages.ts'

const TABS = [
  { to: '/workspace', label: 'Brief', n: '01', mobile: { label: 'Brief', Icon: ClipboardList } },
  { to: '/workspace/directions', label: 'Directions', n: '02', mobile: { label: 'Directions', Icon: LayoutGrid } },
  { to: '/workspace/plan', label: '2D plan', n: '03', mobile: { label: 'Plan', Icon: Map } },
  { to: '/workspace/massing', label: '3D massing', n: '04', mobile: { label: '3D', Icon: Box } },
  { to: '/workspace/utilities', label: 'Utilities', n: '05' },
  { to: '/workspace/finishes', label: 'Finishes & Cost', n: '06' },
  { to: '/workspace/interior', label: 'AI Interior', n: '07' },
  { to: '/workspace/report', label: 'Report', n: '08' },
  { to: '/workspace/impact', label: 'Social Impact', n: '09' },
]

export function WorkspaceTabs() {
  useLanguage(s => s.language);
  const tabsRef = useRef<HTMLDivElement>(null)
  const { pathname } = useLocation()
  useEffect(() => { tabsRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [pathname])

  return (
    <div ref={tabsRef} className="hidden min-w-0 max-w-full gap-1 overflow-x-auto border-b border-line md:flex">
      {TABS.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          onPointerEnter={() => preloadWorkspacePage(t.to)}
          onFocus={() => preloadWorkspacePage(t.to)}
          onTouchStart={() => preloadWorkspacePage(t.to)}
          end={t.to === '/workspace'}
          className={({ isActive, isPending }) =>
            cx(
              'flex min-h-11 flex-auto shrink-0 items-center justify-center whitespace-nowrap border-b-2 px-3 py-2 text-[13px] font-medium transition-colors',
              isActive || isPending
                ? 'border-[#315447] bg-[#e7efeb] text-[#284c40]'
                : 'border-transparent text-ink-dim hover:bg-bg-inset hover:text-ink',
            )
          }
        >
          {({ isPending }) => <><span className={isPending ? 'animate-pulse' : undefined}>{translateUi(t.label)}</span></>}
        </NavLink>
      ))}
    </div>
  )
}

export function MobileWorkspaceTabs({ onOpenVoice }: { onOpenVoice?: () => void }) {
  useLanguage(s => s.language)
  const more = useRef<HTMLDialogElement>(null)
  const { pathname } = useLocation()
  const moreTabs = [...TABS.filter(tab => !tab.mobile), { to: '/designs', label: 'My designs' }]
  const moreActive = moreTabs.some(tab => tab.to === pathname)
  const tabStyle = 'flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 px-1 text-center text-[11px] font-semibold leading-tight'

  return <>
    <nav aria-label={translateUi('Workspace')} className="mobile-workspace-tabs fixed inset-x-0 bottom-0 z-[45] grid grid-cols-5 border-t border-line bg-bg-raised md:hidden">
      {TABS.map(tab => {
        if (!tab.mobile) return null
        const { Icon, label } = tab.mobile
        return <NavLink key={tab.to} to={tab.to} end={tab.to === '/workspace'}
          onPointerDown={() => preloadWorkspacePage(tab.to)}
          className={({ isActive, isPending }) => cx(tabStyle, isActive || isPending ? 'bg-bg-inset text-ink' : 'text-ink-dim')}>
          <Icon size={20} aria-hidden />
          {translateUi(label)}
        </NavLink>
      })}
      <button type="button" aria-haspopup="dialog" aria-controls="mobile-workspace-more" onClick={() => more.current?.showModal()}
        className={cx(tabStyle, moreActive ? 'bg-bg-inset text-ink' : 'text-ink-dim')}>
        <Ellipsis size={20} aria-hidden />
        {translateUi('More')}
      </button>
    </nav>
    <dialog ref={more} id="mobile-workspace-more" aria-labelledby="mobile-workspace-more-title"
      className="mobile-workspace-more fixed inset-x-0 top-auto bottom-0 m-0 max-h-[80dvh] w-full max-w-none overflow-y-auto rounded-t-2xl border border-line bg-bg-raised px-4 pt-2 text-ink shadow-xl backdrop:bg-black/35 md:hidden"
      onClick={event => { if (event.target === event.currentTarget) more.current?.close() }}>
      <div className="flex items-center justify-between gap-4">
        <h2 id="mobile-workspace-more-title" className="font-display text-xl">{translateUi('Workspace')}</h2>
        <button type="button" aria-label={translateUi('Close')} className="grid size-11 place-items-center" onClick={() => more.current?.close()}><X size={20} /></button>
      </div>
      {moreTabs.map(tab => <NavLink key={tab.to} to={tab.to} onClick={() => more.current?.close()}
        className={({ isActive }) => cx('flex min-h-12 items-center border-t border-line px-2 text-sm', isActive && 'bg-bg-inset font-semibold')}>
        {translateUi(tab.label)}
      </NavLink>)}
      {onOpenVoice && <button type="button" onClick={() => { more.current?.close(); onOpenVoice() }}
        className="flex min-h-12 w-full items-center border-t border-line px-2 text-sm">{translateUi('Studio companion')}</button>}
    </dialog>
  </>
}
