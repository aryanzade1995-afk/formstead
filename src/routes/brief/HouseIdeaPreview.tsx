import {stylePreset} from '@/lib/model/stylePresets.ts'
import {isModernStyle} from '@/lib/model/facadeDesign.ts'
import { useState } from 'react'
import { Download } from 'lucide-react'
import { translate as t, useLanguage } from '@/lib/i18n/index.ts'
import { useStudio } from '@/state/studio.ts'
import { houseIdeaKey, houseIdeaSelection } from '@/lib/gallery/houseIdeas.ts'
import { modernCompositionTitle, type ModernComposition } from '@/lib/model/modernCompositions.ts'

const legacyDrawings: Record<string,string> = {
  'modern-kerala':'kerala-contemporary',
  'contemporary-classical':'neo-classical',
  'tropical-indian':'tropical-beach-villa',
}
const STYLE_LABELS: Record<string, string> = { 'coastal-bungalow':'Coastal Bungalow','tropical-beach-villa':'Tropical Beach Villa', 'modern-box': 'Modern Box', 'contemporary-indian': 'Contemporary', 'courtyard-indian': 'Courtyard' }
const LAYOUT_LABELS: Record<string, string> = { auto: 'Auto', 'twin-wing': 'Twin wings', 'u-wing': 'U wings', 'courtyard-ring': 'Courtyard wings', pavilion: 'Pavilion' }

export function HouseIdeaPreview() {
  useLanguage(s => s.language)
  const brief = useStudio(s => s.brief)
  const [collapsed, setCollapsed] = useState(false)
  const selection = houseIdeaSelection(brief), key = houseIdeaKey(selection)
  const preset=stylePreset(selection.style)
  const facade=brief.facadeDesign?.facadeStyle
  const drawing=selection.style==='modern-box' && isModernStyle(facade)?facade:(legacyDrawings[selection.style] ?? selection.style)
  const image='/house-ideas/styles/'+drawing+'.svg'
  const caption='Elevation study · illustrative'
  const level = selection.storeys === 0 ? 'Ground only' : `G+${selection.storeys}`
  const type = selection.type === 'large-villa' ? 'Large villa' : 'Villa / bungalow'
  return <aside aria-label={t('Basic House Idea Preview')} className="brief-house-preview z-[5] max-h-[calc(100dvh-var(--brief-rail-height)-32px)] overflow-y-auto border border-line bg-bg p-4 text-ink">
    <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
      <div><p className="label">{t('House ideas')}</p><h2 className="mt-1 font-display text-xl">{t('Style preview')}</h2>
        <p className="mt-1 text-xs text-ink-dim">{t(type)} · {t(level)}</p></div>
      <button type="button" onClick={() => setCollapsed(v => !v)} aria-expanded={!collapsed} className="min-h-11 border border-line px-3 text-xs">{t(collapsed ? 'Expand' : 'Collapse')}</button>
    </div>
    {!collapsed && <div className="mt-3 space-y-3">
      <p className="text-sm text-ink-dim">{t(preset?.title ?? STYLE_LABELS[selection.style] ?? selection.style)} · {t(LAYOUT_LABELS[selection.layout] ?? selection.layout)}{selection.composition !== 'auto' && ` · ${t(modernCompositionTitle(selection.composition as ModernComposition))}`}</p>

      <div className="house-preview aspect-[4/3] overflow-hidden border border-line bg-bg-inset" data-house-idea={key}>
        <img key={image} src={image} alt={t(caption)+` · ${t(preset?.title ?? STYLE_LABELS[selection.style] ?? selection.style)} · ${t(LAYOUT_LABELS[selection.layout] ?? selection.layout)} · ${t(level)}`} width={768} height={576} decoding="async" className="h-full w-full object-contain" />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-ink-dim"><span>{t(caption)}</span>{image && <a href={image} download className="inline-flex min-h-11 items-center gap-2 text-ink underline underline-offset-4"><Download size={14} aria-hidden="true" />{t('Download image')}</a>}</div>

    </div>}
  </aside>
}
