import { translate as translateUi, useLanguage } from '@/lib/i18n/index.ts'
import { HouseIdeaPreview } from './brief/HouseIdeaPreview.tsx'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ChevronDown, RotateCcw, Sparkles } from 'lucide-react'
import { BRIEF_STEPS } from '@/lib/model/brief.ts'
import { useStudio } from '@/state/studio.ts'
import { Button } from '@/components/ui/Button.tsx'
import { cx } from '@/lib/cx.ts'
import { CAPACITY_GUIDANCE } from '@/lib/engine/planner/fit.ts'
import { useBriefValidation } from '@/state/briefValidation.ts'
import { FitMeter } from '@/routes/brief/FitMeter.tsx'
import {
  EntryStep,
  FamilyStep,
  LevelsStep,
  LifestyleStep,
  ProjectStep,
  ReviewStep,
  RoomsStep,
  SiteStep,
  StyleStep,
} from './brief/steps.tsx'

const STEP_BODIES = [
  ProjectStep,
  SiteStep,
  FamilyStep,
  LevelsStep,
  RoomsStep,
  StyleStep,
  EntryStep,
  ReviewStep,
]

const STEP_TITLES = [
  'What are we planning?',
  'What controls the plot?',
  'Who lives here?',
  'How should the house stack?',
  'Which rooms, and what matters most?',
  'What character should shape it?',
  'How do you arrive?',
  'Review the brief',
]

type SubStep = { label: string; title: string; Body: () => React.JSX.Element; isNew?: boolean }

/** sub-tabs inside a top-level step — walked in order by Confirm / Back */
const SUBSTEPS: Partial<Record<number, SubStep[]>> = {
  2: [
    { label: 'Family', title: 'Who lives here?', Body: FamilyStep },
    { label: 'Lifestyle', title: 'How do you live day to day?', Body: LifestyleStep, isNew: true },
  ],
}

export function Brief() {
  useLanguage(s => s.language);

  const rail = useRef<HTMLDivElement>(null)
  const [railHeight,setRailHeight] = useState(150)
  useEffect(() => {
    if (!rail.current || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setRailHeight(entry.contentRect.height))
    observer.observe(rail.current)
    return () => observer.disconnect()
  }, [])
  const [searchParams, setSearchParams] = useSearchParams()
  const rawStep = Number(searchParams.get('step') ?? 0)
  const rawSub = Number(searchParams.get('sub') ?? 0)
  const step = Number.isInteger(rawStep) && rawStep >= 0 && rawStep < BRIEF_STEPS.length ? rawStep : 0
  const sub = Number.isInteger(rawSub) && rawSub >= 0 ? rawSub : 0
  useLayoutEffect(()=>{window.scrollTo({top:0,behavior:'instant'})},[step,sub])
  /** changing the top-level step always starts at its first sub-step */
  const setStep = (s: number, subStep = 0) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('step', String(s))
      next.set('sub', String(subStep))
      return next
    })
  }
  const setSub = (subStep: number) => setStep(step, subStep)
  const reset = useStudio((s) => s.reset)
  const brief = useStudio((s) => s.brief)
  const briefChoiceIssue = useStudio(s => s.briefChoiceIssue)
  const [formError, setFormError] = useState<string | null>(null)
  const navigate = useNavigate()

  const validation=useBriefValidation(brief)
  const {checking,fit}=validation
  const last = step === BRIEF_STEPS.length - 1
  const subs = SUBSTEPS[step]
  const active = subs?.[sub]
  const Body = active?.Body ?? STEP_BODIES[step]
  const title = active?.title ?? STEP_TITLES[step]
  const atStart = step === 0 && sub === 0

  const next = () => {
    if (subs && sub < subs.length - 1) {
      setSub(sub + 1)
    } else if (last) {
      // The worker result is keyed to these exact geometry inputs.
      if(!fit||validation.error)return
      const issues = fit.fits ? [] : [CAPACITY_GUIDANCE, ...fit.issues.slice(0, 2)]
      if (checking || issues.length) { setFormError(issues.join(' ')); return }
      setFormError(null)
      // A fresh brief leaves any Existing Structure Mode project behind.
      useStudio.getState().clearExisting()
      void useStudio.getState().exploreInBackground()
      navigate('/workspace/directions')
    } else {
      setStep(step + 1)
    }
  }

  const back = () => {
    if (sub > 0) setSub(sub - 1)
    else if (step > 0) setStep(step - 1, Math.max(0, (SUBSTEPS[step - 1]?.length ?? 1) - 1))
  }

  return (
    <div className="pb-16 md:pb-0" style={{ "--brief-rail-height": `${railHeight}px` } as CSSProperties}>
      {briefChoiceIssue && <p role="status" className="mx-auto max-w-[1400px] px-6 py-3 text-sm text-ink-dim md:px-10">{translateUi(briefChoiceIssue)}</p>}
      {/* wizard rail */}
      <div ref={rail} className="brief-bar sticky top-0 z-10 border-b border-line bg-bg-raised shadow-sm">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-3 px-4 py-2 md:px-10 md:py-3">
          <span className="sr-only">{translateUi("Guided Residential Brief")}</span>

          <label className="relative min-w-0 flex-1 xl:hidden">
            <span className="sr-only">{translateUi('Brief step')}</span>
            <select value={step} onChange={event => setStep(Number(event.target.value))}
              className="min-h-11 w-full appearance-none rounded-md border border-line bg-bg-raised px-3 pr-9 text-sm text-ink">
              {BRIEF_STEPS.map((item, index) => <option key={item.key} value={index}>
                {translateUi(index + 1)}/{translateUi(BRIEF_STEPS.length)} · {translateUi(item.label)}
              </option>)}
            </select>
            <ChevronDown size={16} className="pointer-events-none absolute right-3 top-3.5" aria-hidden />
          </label>

          <div className="hidden min-w-0 flex-1 items-center justify-between gap-1 overflow-x-auto xl:flex">
            {BRIEF_STEPS.map((s, i) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setStep(i)}
                aria-current={i===step?'step':undefined}
                className={cx(
                  'flex flex-none items-center gap-2 rounded-md px-2 py-2 text-[13px] font-medium transition-colors hover:bg-bg-inset',
                  i === step
                    ? 'bg-[#e7efeb] text-[#284c40]'
                    : i < step
                      ? 'text-[#395c50]'
                      : 'text-ink-dim',
                )}
              >
                <span className={cx('grid size-5 place-items-center rounded-full font-mono text-[11px]',i===step?'bg-[#315447] text-white':i<step?'bg-[#e7efeb]':'border border-line-strong')}>
                  {translateUi(i+1)}
                </span>
                <span>{translateUi(s.label)}</span>
              </button>
            ))}
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-3 xl:border-l xl:border-line xl:pl-4">
            <button
              type="button"
              onClick={() => {
                reset()
                setStep(0)
              }}
              className="inline-flex min-h-11 items-center gap-1.5 px-2 text-[13px] text-ink-dim hover:text-ink md:px-0"
            >
              <RotateCcw size={12} />
              {translateUi("Reset")}</button>
            <span className="hidden md:inline-flex"><Button size="sm" className="rounded-md normal-case! tracking-normal! text-[13px]! min-h-9" onClick={next} disabled={last && (checking || !fit?.fits)}>
              {last ? (
                <>
                  {translateUi("Generate concept")}<Sparkles size={13} />
                </>
              ) : (
                <>
                  {translateUi("Confirm & continue")}<ArrowRight size={13} />
                </>
              )}
            </Button></span>
          </div>
        </div>
      </div>

      {/* step body */}
      <div className="mx-auto max-w-[1400px] px-4 py-6 md:px-10 md:py-16">
        {formError && <p role="alert" className="mb-6 border-l-2 border-bad bg-bad/5 px-4 py-3 text-sm text-bad">{translateUi(formError)}</p>}
        <p className="label hidden md:block">{translateUi("Step ")}{translateUi(step + 1)} {translateUi(" of ")}{translateUi(BRIEF_STEPS.length)}</p>
        <h1 className="font-display text-[clamp(1.8rem,4vw,3rem)] leading-tight md:mt-3">{translateUi(title)}</h1>
        <FitMeter validation={validation} visible={step!==0}/>

        {subs && (
          <div className="mt-6 flex gap-1 overflow-x-auto border-b border-line pb-px">
            {subs.map((s, i) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setSub(i)}
                className={cx(
                  'flex flex-none items-center gap-2 border-b-2 px-3 py-2.5 font-mono text-[0.7rem] uppercase tracking-[0.1em] transition-colors',
                  i === sub ? 'bg-[#e7efeb] text-[#284c40]' : 'border-transparent text-ink-faint hover:text-ink-dim',
                )}
              >
                <span>{translateUi(String(step + 1).padStart(2, '0'))}.{translateUi(i + 1)}</span>
                {translateUi(s.label)}
                {s.isNew && (
                  <span className="border border-accent px-1 py-px text-[0.55rem] leading-none text-accent">{translateUi("New")}</span>
                )}
              </button>
            ))}
          </div>
        )}

        <div className={cx("mt-6 brief-step-content md:mt-10", [4,5,7].includes(step) && "grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]")}><section className="order-2 min-w-0 lg:order-1">
          <div key={`${step}:${sub}`} className="brief-step-enter"><Body /></div>

        <div className="mt-14 hidden items-center justify-between border-t border-line pt-6 md:flex">
          <button
            type="button"
            onClick={back}
            disabled={atStart}
            className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.12em] text-ink-dim hover:text-ink disabled:opacity-30"
          >
            <ArrowLeft size={13} />
            {translateUi("Back")}</button>
          <Button onClick={next} disabled={last && (checking || !fit?.fits)}>
            {last ? (
              <>
                {translateUi("Generate verified concept")}<Sparkles size={14} />
              </>
            ) : (
              <>
                {translateUi("Confirm & continue")}<ArrowRight size={14} />
              </>
            )}
          </Button>
        </div>
        </section>{[5,7].includes(step) && <div className="order-1 z-[5] min-w-0 self-start lg:sticky lg:top-[calc(var(--brief-rail-height)+16px)] lg:order-2">{step === 5 ? <HouseIdeaPreview /> : null}</div>}
        </div>
      </div>
      <div className="mobile-brief-actions fixed inset-x-0 bottom-[var(--workspace-tabs-height)] z-30 flex items-center gap-3 border-t border-line bg-bg px-4 py-2 md:hidden">
        {!atStart && <button type="button" onClick={back} className="inline-flex min-h-11 items-center gap-2 px-2 text-sm text-ink-dim"><ArrowLeft size={16} />{translateUi('Back')}</button>}
        <Button className="min-h-11 flex-1 justify-center" onClick={next} disabled={last && (checking || !fit?.fits)}>
          {translateUi(last ? 'Generate concept' : 'Confirm & continue')}{last ? <Sparkles size={15} /> : <ArrowRight size={15} />}
        </Button>
      </div>
    </div>
  )
}
