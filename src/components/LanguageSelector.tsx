import { Globe2 } from 'lucide-react'
import { LANGUAGES, useLanguage } from '@/lib/i18n/index.ts'

export function LanguageSelector() {
  const { language, setLanguage } = useLanguage()
  return <label className="relative flex shrink-0 items-center text-xs focus-within:outline-2" translate="no">
    <span className="sr-only">Language / भाषा</span>
    <Globe2 aria-hidden className="pointer-events-none absolute left-3" size={16} />
    <select aria-label="Language / भाषा" value={language} onChange={event => setLanguage(event.target.value as typeof language)}
      className="min-h-11 w-11 cursor-pointer opacity-0 sm:w-auto sm:max-w-32 sm:rounded-md sm:bg-transparent sm:pl-9 sm:pr-1 sm:text-[13px] sm:opacity-100 sm:hover:bg-bg-inset md:min-h-9">
      {LANGUAGES.map(item => <option key={item.code} value={item.code} lang={item.code}>{item.label}</option>)}
    </select>
  </label>
}
