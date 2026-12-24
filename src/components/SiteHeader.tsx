import { translate as translateUi, useLanguage } from '@/lib/i18n/index.ts'
import { Link, NavLink } from 'react-router-dom'
import { ArrowUpRight, FolderOpen } from 'lucide-react'
import { ButtonLink } from './ui/Button.tsx'
import { AccountMenu } from './AccountMenu.tsx'
import { SaveDesignButton } from './SaveDesignButton.tsx'
import { LanguageSelector } from './LanguageSelector.tsx'
import { useAuth } from '@/state/auth.ts'
import { Capacitor } from '@capacitor/core'


const NAV = [
  { label: 'Studio', to: '/workspace' },
  { label: 'Drawing set', to: '/workspace' },
  { label: 'Evidence', to: '/workspace' },
  { label: 'My designs', to: '/designs' },
  { label: 'How it works', to: '/' },
]

function SignInButton({ label }: { label: string }) {
  useLanguage(s => s.language);

  const configured = useAuth((s) => s.configured)
  const status = useAuth((s) => s.status)
  const openDialog = useAuth((s) => s.openDialog)

  if (!configured) {
    return (
      <span
        title={translateUi("Accounts are not configured for this deployment")}
        className="font-mono text-[0.7rem] uppercase tracking-[0.14em] text-ink-faint"
      >
        {translateUi(label)} {translateUi(" · off")}</span>
    )
  }
  return (
    <button
      type="button"
      onClick={openDialog}
      disabled={status === 'loading'}
      className="font-mono text-[0.7rem] font-medium uppercase tracking-[0.14em] text-ink-dim transition-colors hover:text-ink disabled:opacity-40"
    >
      {translateUi(label)}
    </button>
  )
}

export function SiteHeader({ variant }: { variant: 'marketing' | 'workspace' }) {
  useLanguage(s => s.language);

  const user = useAuth((s) => s.user)
  const configured = useAuth((s) => s.configured)

  return (
    <header className="site-header relative z-20 border-b border-line bg-bg-raised">
      <div className="mx-auto flex min-h-16 max-w-[1400px] flex-wrap items-center gap-x-1 gap-y-2 px-2 py-2 sm:px-4 md:gap-x-4 md:px-10">
        <Link to={Capacitor.isNativePlatform() ? '/start' : '/'} className="flex min-h-11 items-center gap-2">
          <svg aria-hidden="true" className="size-7 sm:size-8" viewBox="0 0 32 32" fill="none">
            <path d="M2 29V11L16 3l14 8v18H2Z" fill="#304e45" />
            <path d="M9 29V15l10-5.5 6 3.5M9 20l10-5.5V29" stroke="white" strokeWidth="1.6" />
          </svg>
          <span className="font-display text-xl sm:text-[1.65rem] tracking-tight leading-none text-accent">{translateUi("Formstead")}</span>

        </Link>

        {variant === 'marketing' && (
          <nav className="hidden flex-1 items-center justify-center gap-9 lg:flex">
            {NAV.map((item) => (
              <NavLink
                key={item.label}
                to={item.to}
                className="font-mono text-[0.7rem] font-medium uppercase tracking-[0.14em] text-ink-dim transition-colors hover:text-ink"
              >
                {translateUi(item.label)}
              </NavLink>
            ))}
          </nav>
        )}



        <div className="ml-auto flex flex-wrap items-center gap-1 sm:gap-3">
          <LanguageSelector />
          {variant === 'marketing' ? (
            user ? (
              <>
                <AccountMenu />
                <ButtonLink to="/workspace" size="sm">
                  {translateUi("Open studio")}<ArrowUpRight size={13} strokeWidth={2.5} />
                </ButtonLink>
              </>
            ) : (
              <>
                {configured && <SignInButton label="Sign in" />}
                <ButtonLink to="/start" className="max-sm:hidden" size="sm">
                  {translateUi("Get started")}<ArrowUpRight size={13} strokeWidth={2.5} />
                </ButtonLink>
              </>
            )
          ) : (
            <>
              <Link to="/designs" className="hidden items-center gap-2 rounded-md px-2 py-2 text-[13px] font-medium text-ink-dim hover:bg-bg-inset hover:text-ink sm:flex"><FolderOpen size={16} aria-hidden />{translateUi("My designs")}</Link>
              <SaveDesignButton />
              {user ? <AccountMenu /> : configured && <SignInButton label="Sign in" />}
            </>
          )}
        </div>
      </div>
    </header>
  )
}
