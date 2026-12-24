import {COASTAL_ROOF_REVISION} from '@/lib/engine/massing/coastalRoof.ts'
import { EntryRampLayer } from './EntryRampLayer.tsx'
import {ServiceClosureLayer} from './ServiceClosureLayer.tsx'
import {PlinthEnclosureLayer} from './PlinthEnclosureLayer.tsx'
import {ParkedCarsLayer} from './ParkedCarsLayer.tsx'
import {VEHICLES,parkedVehicleChoice} from '@/lib/three/vehicleGeometry.ts'
import { BalconyShadeLayer } from './BalconyShadeLayer.tsx'
import { SHADE_CHOICES, SHADE_CONTROL, shadeChoice } from '@/lib/three/shadeVariants.ts'
import {useReference} from '@/state/reference.ts'
import {reconstructFacade} from '@/lib/reference/reconstruct.ts'
import {ReferenceLayer} from './reference/ReferenceLayer.tsx'
import {Link} from 'react-router-dom'
import { WALKTHROUGH_ACCESS_REVISION } from '@/lib/walkthrough/access.ts'
import { plumbingExportScene } from '@/lib/plumbing/pipeGeometry.ts'
import { selectedPipeSizes } from '@/lib/plumbing/villaPlumbing.ts'
import { ProjectPipelineLayer } from './water/ProjectPipelineLayer.tsx'
import { useProjectPipelines } from './water/useProjectPipelines.ts'
import { ResizableRoofTanks } from './water/ResizableRoofTanks.tsx'
import type { Group } from 'three'
import { exportThreeSceneToGlb } from '@/lib/export/index.ts'
import { translate as translateUi, useLanguage } from '@/lib/i18n/index.ts'
import { useStudio } from '@/state/studio.ts'
import { finishSignature } from '@/lib/cost/finishAssignments.ts'
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Maximize, Minimize } from 'lucide-react'
import {useProgress} from '@react-three/drei'
import type { Design } from '@/lib/engine/types.ts'
import { createBuildingModel } from '@/lib/engine/buildingModel.ts'
import {generateFacadeVariation} from '@/lib/engine/facade/variations.ts'
import {automaticFacadeDesign,isModernStyle,MODERN_DESIGNS,type FacadeDesign} from '@/lib/model/facadeDesign.ts'
import {buildFacadeZones} from '@/lib/engine/facade/FacadeGrammar.ts'
import type {MassingModel} from '@/lib/engine/massing/model.ts'
import {MODERN_COMPOSITION_CHOICES,type ModernComposition} from '@/lib/model/modernCompositions.ts'
import {FacadeDesignControls} from './FacadeDesignControls.tsx'
import {FacadeDesignLayer} from './FacadeDesignLayer.tsx'
import { useBlender, directionRenderKey } from '@/state/blender.ts'
import { RenderProgress } from './RenderProgress.tsx'
import { defaultSite, siteLight } from '@/lib/three/sitePreview.ts'
import { SitePreviewTools } from './SitePreviewTools.tsx'
import { useStore } from 'zustand'
import { InspectParts, InspectionTools, initialInspection, createInspection } from './VillaInspection.tsx'
import { VillaSceneCanvas, AcceptedVillaModel } from './VillaSceneCanvas.tsx'
import { useSolarVillaEditor } from './solar/useSolarVillaEditor.ts'
import { SolarVillaControls } from './solar/SolarVillaControls.tsx'
import { SolarLayer } from '@/lib/three/SolarLayer.tsx'
import { SolarCamera } from '@/lib/three/SolarCamera.tsx'
import { useSolarArtifacts, solarArtifactKey, isCurrentSolarArtifact } from '@/state/solarArtifacts.ts'
import { ExportDropdown } from '@/components/export/ExportDropdown.tsx'
import { villaCadExportItems, VILLA_CAD_HELP } from '@/components/export/villaCadExports.ts'
import { captureCanvasPng } from '@/lib/export/index.ts'
import { downloadUrl } from '@/lib/export/fileSaver.ts'
import {RAYTRACE_SAMPLES,type RaytraceQuality,type RaytraceStatus} from '@/lib/three/raytraceScene.ts'
import {gpuLabel} from '@/lib/walkthrough/quality.ts'
import { MASSING_TARGET_FPS } from '@/lib/three/raytracePerformance.ts'
import type { MassingMetrics } from './MassingPerformance.tsx'
const RealisticSiteEnvironment=lazy(()=>import('./RealisticSiteEnvironment.tsx'))
const PhotoExteriorSurfaces=lazy(()=>import('./PhotoExteriorSurfaces.tsx'))
const MassingRoomLife=lazy(()=>import('./MassingRoomLife.tsx'))
function SiteLoading(){const {active,progress}=useProgress();return <div role="status" className="absolute inset-0 z-10 flex items-center justify-center bg-bg/85"><div className="w-64 border border-line bg-bg p-5 shadow-lg"><p className="font-display text-xl">Preparing the surroundings</p><progress aria-label="Loading realistic house view" max={100} value={active?Math.max(10,progress):10} className="mt-4 h-2 w-full accent-emerald-800"/><p className="mt-2 text-xs text-ink-dim">Loading the villa, trees and road traffic…</p></div></div>}

export function BlenderVillaPanel({ plan, autoGenerate = false, selectedSeed }: { plan: Design; autoGenerate?: boolean; selectedSeed?: number }) {
  useLanguage(s => s.language);
  const villaContainerRef = useRef<HTMLDivElement>(null)
  const [fullscreen, setFullscreen] = useState(false)
  const [settledModel, setSettledModel] = useState<string>()
  useEffect(() => {
    if (!fullscreen) return
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFullscreen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = overflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [fullscreen])
  const [contextMode,setContextMode]=useState(false),[siteReady,setSiteReady]=useState(false)
  const [sitePreview,setSitePreview] = useState(defaultSite)
  const light = siteLight(sitePreview)
  const golden = light.dusk
  const [traffic,setTraffic]=useState(false)
  const liveLighting = traffic || sitePreview.weather === 'Rain'
  const [liveMetrics,setLiveMetrics]=useState<MassingMetrics|null>(null)
  const [photoAngle, setPhotoAngle] = useState<"hero" | "front" | "aerial">("hero")
  const [rayQuality,setRayQuality]=useState<RaytraceQuality>('balanced'),[rayStatus,setRayStatus]=useState<RaytraceStatus|null>(null)
  const [photoRevision,setPhotoRevision]=useState(0)
  const [photoLoaded,setPhotoLoaded]=useState({surfaces:false,rooms:false})
  const photoReady=useCallback((part:'surfaces'|'rooms')=>{setPhotoLoaded(value=>value[part]?value:{...value,[part]:true});setPhotoRevision(value=>value+1)},[])
  const surfacesReady=useCallback(()=>photoReady('surfaces'),[photoReady]),roomsReady=useCallback(()=>photoReady('rooms'),[photoReady])
  const assetsLoading=useProgress(s=>s.active)
  const refineLight=contextMode&&siteReady&&photoLoaded.surfaces&&photoLoaded.rooms&&!assetsLoading&&!liveLighting
  const siteLoaded=useCallback(()=>setSiteReady(true),[])

  const brief = useStudio(s => s.result?.design === plan ? s.brief : plan.model.brief)
  const edit=useStudio(s=>s.edit),shade=shadeChoice(brief.specs?.overrides[SHADE_CONTROL])
  const setFacadeDesign=useStudio(s=>s.setFacadeDesign)
  const facadeSettings=useMemo(()=>automaticFacadeDesign(selectedSeed??plan.dna.seed,brief.facadeDesign),[selectedSeed,plan.dna.seed,brief.facadeDesign])
  const [facadePreview, setFacadePreview] = useState<{plan: Design; base: FacadeDesign; next: FacadeDesign} | null>(null)
  const [facadeUndo, setFacadeUndo] = useState<{plan: Design; before: FacadeDesign; after: FacadeDesign} | null>(null)
  const activePreview = facadePreview?.plan === plan && facadePreview.base === facadeSettings ? facadePreview.next : null
  const validUndo = facadeUndo?.plan === plan && JSON.stringify(facadeUndo.after) === JSON.stringify(facadeSettings) ? facadeUndo : null
  const viewFacade = activePreview ?? facadeSettings
  const changeFacade = (next: FacadeDesign) => {
    if (next.facadeStyle !== facadeSettings.facadeStyle && [next.facadeStyle, facadeSettings.facadeStyle].includes('asymmetric_roof_modern')) {
      setFacadePreview({plan,base:facadeSettings,next})
      return
    }
    setFacadePreview(null)
    setFacadeUndo({plan,before:facadeSettings,after:next})
    setFacadeDesign(next)
  }
  useEffect(()=>{if(brief.facadeDesign?.facadeStyle!==facadeSettings.facadeStyle&&useStudio.getState().result?.design===plan)setFacadeDesign(facadeSettings)},[brief.facadeDesign,plan,facadeSettings,setFacadeDesign])
  const parkedCar=parkedVehicleChoice(brief.specs?.overrides['visual-model-parked-car'])
  // Solar is a sibling scene layer, never an input to the prepared building or its render effect.
  const finishedPlan = useMemo(() => ({ ...plan, model: { ...plan.model, brief: { ...plan.model.brief, finish: brief.finish, specs: brief.specs,facadeDesign:facadeSettings } } }), [plan, brief.finish, brief.specs,facadeSettings])
  const building = useMemo(() => createBuildingModel(plan), [plan])
  const coveredFacade=useStudio(s=>s.result?.design===plan?s.result.facadeModel?.coveredOutdoor:undefined)
  const facadeZones=useMemo(() => buildFacadeZones(building,{masses:[]} as unknown as MassingModel),[building])
  const savedFacade=useMemo(() => generateFacadeVariation(building,facadeZones,facadeSettings,brief,coveredFacade),[building,facadeZones,facadeSettings,brief,coveredFacade])
  const facadeDesign=useMemo(() => activePreview ? generateFacadeVariation(building,facadeZones,activePreview,brief,coveredFacade) : savedFacade,[building,facadeZones,activePreview,brief,coveredFacade,savedFacade])
  const referenceDocument = useReference(s=>s.document)
  const referenceFacade = useMemo(()=>{const d=referenceDocument;if(!d?.enabled||d.sourcePlanId!==building.planId||!d.accepted||(d.accepted.settings.mode!=='preserve-plan'&&d.accepted.settings.operation!=='style-transfer'))return null;try{const geometry=reconstructFacade(building,d.accepted.spec,d.accepted.settings);return geometry.status==='rejected'?null:{geometry,operation:d.accepted.settings.operation}}catch{return null}},[referenceDocument,building])
  const pipelines = useProjectPipelines(finishedPlan, building, brief)
  const [inspection] = useState(createInspection)
  const inspecting = useStore(inspection,s=>s.mode!=='whole')
  const [warmModel,setWarmModel] = useState<string>()
  useEffect(()=>{
    if(!settledModel || contextMode) return
    const timer=window.setTimeout(()=>setWarmModel(settledModel),450)
    return ()=>window.clearTimeout(timer)
  },[settledModel,contextMode])
  const inspectionRoot = useRef<Group>(null)
  const liveExport = useRef<Group>(null)
  const [waterPipes, setWaterPipes] = useState(false), [drainPipes, setDrainPipes] = useState(false), [pipeXray, setPipeXray] = useState(false)
  const [rainVisibility, setRainVisibility] = useState<{planId: string; visible: boolean} | null>(null)
  const rainPipes = rainVisibility?.planId === building.planId ? rainVisibility.visible : (pipelines?.options.rainwater ?? false)
  const setRainPipes = (visible: boolean) => setRainVisibility({planId: building.planId, visible})
  const signature = finishSignature(brief)
  const id = building.planId
  const acceptedRender = useBlender((s) => s.accepted[id])
  const baseRender=useBlender(s=>s.baseModels[id])
  const matchingBase=baseRender?.seed===(selectedSeed??acceptedRender?.seed)&&baseRender?.finishSignature===signature?baseRender:undefined
  const accepted=!brief.facadeDesign&&matchingBase?matchingBase:acceptedRender
  const job = useBlender((s) => s.job)
  const sourcePlanId = useBlender((s) => s.sourcePlanId)
  const previewKey = selectedSeed === undefined ? '' : directionRenderKey(id, selectedSeed)
  const result = accepted?.planId === id && (selectedSeed === undefined || accepted.seed === selectedSeed) ? accepted : undefined
  const matchingFacade = result?.facadeSignature === savedFacade.signature
  const coastalRoofOutdated = !!result && brief.style.character === 'coastal-bungalow' && result.roofRevision !== COASTAL_ROOF_REVISION
  const attemptedRoofUpgrade = useRef<string | null>(null)
  const solar = useSolarVillaEditor(plan, result?.seed)
  const preview = useBlender((s) => s.previews[previewKey])
  const error = useBlender((s) => s.error)
  const generate = useBlender((s) => s.generate)
  const resume = useBlender((s) => s.resume)
  const ensureForPlan = useBlender((s) => s.ensureForPlan)
  const quality = result?.quality ?? 'preview'
  const solarKey = solarArtifactKey(result, solar.solar, quality)
  const solarArtifact = useSolarArtifacts(s => s.renders[solarKey])
  const solarJob = useSolarArtifacts(s => s.jobs[solarKey])
  const renderSolar = useSolarArtifacts(s => s.render), resumeSolar = useSolarArtifacts(s => s.resume)
  const currentSolar = isCurrentSolarArtifact(solarArtifact, result, solar.solar) ? solarArtifact : undefined
  const solarBusy = !!solarJob && !['complete', 'failed'].includes(solarJob.status)
  const changeShape=useStudio(s=>s.newBuildingShape)
  const canChangeShape=useStudio(s=>s.result?.design===plan&&!s.existing)
  const [preferredShape,setPreferredShape]=useState<ModernComposition|'auto'|'keep'>('keep')
  const [reshaping,setReshaping]=useState(false)
  const shapeNotice = useStudio(s => s.generationNotice)
  const jobBusy = Boolean(job && !['complete', 'failed'].includes(job.status))
  const previewBusy = Boolean(preview && ['queued', 'generating', 'rendering'].includes(preview.status))
  const busy = jobBusy || previewBusy
  const currentJob = sourcePlanId === id ? job : null
  const displayJob = currentJob
  const renderUrl = result?.files.glb
  const sceneRevision = useMemo(() => JSON.stringify([renderUrl,signature,facadeDesign.signature,shade,parkedCar,waterPipes,drainPipes,rainPipes,
    pipeXray,pipelines?.options,solar.displayConfiguration,solar.draft,photoRevision,sitePreview]), [renderUrl,signature,facadeDesign.signature,shade,parkedCar,
    waterPipes,drainPipes,rainPipes,pipeXray,pipelines?.options,solar.displayConfiguration,solar.draft,photoRevision,sitePreview])
  useEffect(() => { void resume() }, [resume])
  useEffect(() => { void resumeSolar() }, [resumeSolar])
  useEffect(() => {
    if (!autoGenerate) return
    // Opening a viewer exports the selected plan; it must not alter balconies
    // or replace the geometry pinned in Directions / the 2D plan.
    void ensureForPlan(finishedPlan, selectedSeed)
  }, [autoGenerate, jobBusy, job?.id, job?.status, previewBusy, finishedPlan, selectedSeed, ensureForPlan])
  useEffect(() => {
    if (!autoGenerate || !result || !coastalRoofOutdated || busy ||
        attemptedRoofUpgrade.current === result.files.glb || (sourcePlanId === id && error)) return
    attemptedRoofUpgrade.current = result.files.glb
    void generate(finishedPlan, result.seed, result.quality, true)
  }, [autoGenerate, result, coastalRoofOutdated, busy, sourcePlanId, id, error, generate, finishedPlan])
  return <section className="mt-4 min-w-0 border-y border-line py-4 md:mt-5 md:border md:p-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div><h2 className="font-display text-xl">{translateUi("Blender architectural design")}</h2></div>
    </div>
    {previewBusy && <RenderProgress progress={preview!.progress} label={preview!.phase} />}
    {previewBusy && !preview!.phase.includes('Set BLENDER_BIN') && <p role="status" className="mt-4 text-sm text-ink-dim">{translateUi("Preparing your selected direction: ")}{translateUi(preview!.phase)}{translateUi(". The same villa will appear here when ready.")}</p>}
    {displayJob && jobBusy && !previewBusy && <RenderProgress progress={displayJob.progress} label={displayJob.phase} />}
    {displayJob && jobBusy && !displayJob.phase.includes('Set BLENDER_BIN') && <p role="status" className="mt-4 text-sm text-ink-dim">{translateUi(displayJob.phase)}{translateUi(displayJob.attempt ? ` · candidate ${displayJob.attempt}` : '')}{translateUi(". Rendering can take a few minutes.")}</p>}
    {jobBusy && !currentJob && !previewBusy && <p role="status" className="mt-4 text-sm text-ink-dim">{translateUi("Another plan is being generated. This plan will start when it finishes.")}</p>}
    {shapeNotice && !shapeNotice.includes('Valid directions are shown') && <p role="status" className="mt-3 text-sm text-ink-dim">{translateUi(shapeNotice)}</p>}
    {!result && <div className="mt-4 flex min-h-44 items-center justify-center border border-line bg-bg-inset p-6 text-center text-sm text-ink-dim md:aspect-[4/3]">
      <div role="status" className="space-y-3">
        {(busy || autoGenerate && !error) && <div aria-hidden="true" className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-line border-t-ink motion-reduce:animate-none" />}
        <p>{translateUi(error && sourcePlanId === id ? 'Your 3D model could not be loaded. Retry below.' : 'Preparing your selected 3D model…')}</p>
      </div>
    </div>}
    {sourcePlanId === id && error && <p role="alert" className="mt-4 text-sm text-bad">{translateUi(error)}</p>}
    {!busy && (!result || sourcePlanId === id && error) && <button type="button" onClick={() => void generate(finishedPlan, result?.seed ?? selectedSeed ?? plan.dna.seed, quality, true)}
      className="mt-3 border border-line px-4 py-2 text-sm">{translateUi('Retry 3D model')}</button>}
    {result && <>
      {(result.geometryRevision !== WALKTHROUGH_ACCESS_REVISION || coastalRoofOutdated) && <div className="mt-4 flex flex-wrap items-center gap-3 border border-line bg-bg-inset p-3"><p className="flex-1 text-xs text-ink-dim">{translateUi(brief.style.character==='coastal-bungalow'?'Update this villa with a tiled coastal hip roof.':'Update terrace walls and floor edges on this same villa.')}</p><button type="button" disabled={busy} onClick={() => void generate(finishedPlan, result.seed, quality, true)} className="min-h-11 border border-line bg-accent px-4 text-xs text-bg disabled:opacity-50">{translateUi(busy ? 'Updating Blender villa…' : 'Update 3D model')}</button></div>}
      {result.finishSignature !== signature && <p className="mt-3 text-sm text-ink-dim">{translateUi("Updating selected finishes on this same design…")}</p>}
      <p className="mt-4 font-mono text-xs text-ink-dim">{translateUi("Visualisation · Blender · Seed ")}{translateUi(result.seed)} · {translateUi(result.family.replaceAll('_', ' '))} · {translateUi(result.quality === 'final' ? 'Final render' : 'Preview')}</p>
      <div className="relative mt-3 min-w-0">
        <div id="villa-interactive-view" ref={villaContainerRef} role="region" aria-label={translateUi('Interactive villa with rooftop solar')} data-expanded={fullscreen || undefined}
          className={`house-viewer w-full min-w-0 border border-line bg-bg-inset ${fullscreen ? 'inset-0 z-[100] h-dvh' : 'h-[clamp(18rem,50dvh,29rem)] md:h-[clamp(420px,75vh,900px)]'}`}>
          <button type="button" aria-label={translateUi(fullscreen ? 'Exit fullscreen' : 'Expand view')}
            aria-expanded={fullscreen} data-exit-villa-view={fullscreen || undefined} onClick={() => setFullscreen(value => !value)}
            className="absolute bottom-2 right-2 z-30 grid size-11 place-items-center border border-line bg-bg/95 shadow-sm">{fullscreen ? <Minimize size={16} /> : <Maximize size={16} />}</button>
          <div className="absolute left-2 top-2 z-20 flex flex-wrap gap-1"><button type="button" aria-pressed={contextMode} onClick={()=>{setSiteReady(false);setPhotoLoaded({surfaces:false,rooms:false});setRayStatus(null);setLiveMetrics(null);inspection.setState(initialInspection);setContextMode(v=>!v)}} className="min-h-11 border border-line bg-bg/95 px-3 text-xs shadow-sm">{contextMode?'Studio view':'Realistic house view'}</button>
          {contextMode&&<span className="hidden min-h-11 md:flex items-center gap-2 border border-line bg-bg/95 px-3 text-xs shadow-sm"><span className="h-1.5 w-1.5 rounded-full bg-[#657e72]"/>Interactive <span className="font-mono" data-testid="realistic-motion-fps">{liveMetrics?`${liveMetrics.fps} FPS`:`${MASSING_TARGET_FPS} FPS target`}</span></span>}</div>
          {contextMode&&!siteReady&&<SiteLoading/>}
          {!contextMode && settledModel !== result.files.glb && <div role="status" className="pointer-events-none absolute inset-0 z-[5] grid place-items-end bg-bg-inset">
            <img src={result.files.hero} alt="" className="absolute inset-0 h-full w-full object-contain" />
            <span className="relative mb-3 mr-16 bg-bg/95 px-3 py-2 text-xs text-ink">{translateUi('Opening interactive villa…')}</span>
          </div>}
          {contextMode&&<details className="absolute left-2 top-16 z-20 w-[min(17rem,calc(100%-1rem))] border border-line bg-bg/95 p-3 shadow-sm" aria-label="Interactive view quality">
            <summary className="cursor-pointer text-xs">View quality{!liveLighting&&rayStatus?.phase==='complete'?' · Refined':''}</summary>
            <div className="mt-3 flex items-center justify-between gap-3"><span className="text-xs text-ink-dim">Detail</span><select aria-label="View detail" value={rayQuality} onChange={e=>{setRayStatus(null);setRayQuality(e.target.value as RaytraceQuality)}} className="min-h-8 border border-line bg-bg px-2 text-xs"><option value="balanced">Balanced · faster</option><option value="fine">Fine</option><option value="photo">Photo · full resolution</option></select></div>
            <p role={!liveLighting&&rayStatus?.phase==='error'?'alert':'status'} className="mt-2 text-xs">{liveLighting?'Live scene · real-time lighting':rayStatus?.phase==='error'?rayStatus.message:rayStatus?.phase==='complete'?`Lighting refined${rayStatus.elapsedMs?` · ${(rayStatus.elapsedMs/1000).toFixed(1)} s`:''}`:rayStatus?.phase==='moving'?'Moving · real-time lighting':rayStatus?.phase==='rendering'?`Refining light · ${rayStatus.samples} / ${rayStatus.target}`:'Preparing enhanced lighting…'}</p>
            {!liveLighting&&rayStatus?.phase!=='error'&&<progress aria-label="Lighting refinement" max={rayStatus?.phase==='preparing'?1:RAYTRACE_SAMPLES[rayQuality]} value={rayStatus?.phase==='preparing'?rayStatus.progress:rayStatus?.samples??0} className="mt-2 h-1 w-full accent-[#657e72]"/>}
            <p className="mt-2 text-[10px] leading-relaxed text-ink-dim">{liveMetrics||rayStatus?`${gpuLabel((liveMetrics?.gpu??rayStatus?.gpu)!)} · `:''}Live motion targets {MASSING_TARGET_FPS} FPS. Lighting refines when the view and traffic are still.</p>
            <p className="mt-2 text-[10px] leading-relaxed text-ink-dim">Balanced adapts resolution for speed. Photo keeps full resolution.</p>
            {(rayStatus?.renderWidth||liveMetrics)&&<p className="mt-2 font-mono text-[10px] text-ink-dim">{rayStatus?.renderWidth?`Still ${rayStatus.renderWidth} × ${rayStatus.renderHeight}`:''}{liveMetrics?` · Motion ${liveMetrics.fps} FPS · ${liveMetrics.dpr}× pixels`:''}</p>}
          </details>}
          {contextMode&&<div className="absolute bottom-2 left-2 right-14 z-20 max-h-[38%] overflow-auto flex flex-wrap items-center gap-2 border border-line bg-bg/95 p-2 text-xs"><button type="button" aria-pressed={traffic} onClick={()=>{setRayStatus(null);setTraffic(v=>!v)}} className="min-h-11 border border-line px-3 disabled:opacity-50">{traffic?'Pause traffic':'Play traffic'}</button><SitePreviewTools value={sitePreview} change={s=>{setRayStatus(null);setSitePreview(s)}}/><span className="text-ink-dim">Illustrative surroundings · not a site survey</span><a className="underline" href="/exterior-assets/site-context/ATTRIBUTION.md" target="_blank" rel="noreferrer">Model credits</a></div>}
          <div hidden={inspecting} className="absolute top-2 right-2 z-20 pointer-events-auto">
            <ExportDropdown
              label="Download Villa"
              title="Download Interactive Villa"
              description={VILLA_CAD_HELP}
              size="sm"
              floating
              items={[
                ...villaCadExportItems(currentSolar ?? result).map(item => matchingFacade ? item : { ...item, label: `Previous export · ${item.label}` }),
                { id: 'villa-live-pipelines', label: 'Live villa + visible pipelines GLB', ext: '.glb', onExport: async () => { if(liveExport.current) { const exported=plumbingExportScene(liveExport.current); try { await exportThreeSceneToGlb(exported.root, 'villa-live-pipelines.glb') } finally { exported.dispose() } } } },
                {
                  id: 'villa-viewport-png',
                  label: solar.draft ? 'Live view · draft preview' : 'Live view snapshot',
                  ext: '.png',
                  onExport: async () => {
                    const canvas = villaContainerRef.current?.querySelector('canvas')
                    if (canvas) {
                      await captureCanvasPng(canvas, solar.draft ? 'villa-live-draft-preview.png' : 'villa-live-view.png')
                    }
                  },
                },
                {
                  id: 'villa-model-glb',
                  label: !matchingFacade ? 'Previous export · GLB' : currentSolar ? 'Building + solar GLB' : 'Building-only GLB',
                  ext: '.glb',
                  onExport: async () => {
                    const fileUrl = (currentSolar ?? result).files.glb
                    if (fileUrl) await downloadUrl(fileUrl, currentSolar ? 'villa-building-plus-solar.glb' : 'villa-building-only.glb')
                  },
                },
                {
                  id: 'villa-scene-blend',
                  label: !matchingFacade ? 'Previous export · Blender scene' : currentSolar ? 'Building + solar Blender scene' : 'Building-only Blender scene',
                  ext: '.blend',
                  onExport: async () => {
                    const fileUrl = (currentSolar ?? result).files.blend
                    if (fileUrl) await downloadUrl(fileUrl, currentSolar ? 'villa-building-plus-solar.blend' : 'villa-building-only.blend')
                  },
                },
              ]}
            />
          </div>
          {referenceFacade&&<p className="absolute bottom-2 left-2 right-2 z-10 bg-bg/90 px-3 py-2 text-xs text-ink-dim">Accepted reference facade overlay · source building retained. <Link className="underline" to="/workspace/plan#reference-facade">Edit / return to original</Link></p>}
          <VillaSceneCanvas key={`${result.files.glb}:${contextMode}`} realistic={contextMode} golden={contextMode&&golden} sun={contextMode?light:undefined} dynamicShadows={traffic} massingSpan={Math.max(building.plot.widthMm,building.plot.depthMm)/1000} sceneRevision={sceneRevision} onMetrics={setLiveMetrics} onError={() => setSettledModel(result.files.glb)} raytrace={refineLight?{quality:rayQuality,onStatus:setRayStatus,revision:sceneRevision}:undefined}>
            <Suspense fallback={null}><group ref={inspectionRoot}><group ref={liveExport}><AcceptedVillaModel inspectionFloors={contextMode?undefined:building.floors} fit={!contextMode} exteriorPalette={viewFacade.exteriorPalette} url={result.files.glb} onReady={setSettledModel} facadeDesign={!!facadeDesign} replaceParkedCars gardenShade={brief.rooms.priorities.garden && brief.rooms.priorities.gardenShade} separateRoofTanks={!!pipelines} style={referenceFacade?.operation==='style-transfer'?referenceFacade.geometry.style:undefined}/><PlinthEnclosureLayer building={building} url={result.files.glb}/>{facadeDesign&&<FacadeDesignLayer model={facadeDesign} url={result.files.glb}/>}<group name="parking_car"><ParkedCarsLayer url={result.files.glb} choice={parkedCar} building={building}/></group>{referenceFacade&&<ReferenceLayer geometry={referenceFacade.geometry}/>}
              <ServiceClosureLayer building={building} design={finishedPlan} url={result.files.glb}/>
              {building.entryRamp&&<EntryRampLayer ramp={building.entryRamp}/>}
              {shade!=='original'&&<BalconyShadeLayer url={result.files.glb} choice={shade}/>}
              <group name="solar_services"><SolarLayer layout={solar.displayLayout} roof={solar.displayRoof} reservedAreas={solar.displayConfiguration.inputs.reservedAreas} selectedIds={solar.selectedIds} onSelect={solar.pickPanel}/></group>
              {pipelines&&<group name="services_layer"><ResizableRoofTanks url={result.files.glb} ports={pipelines.originalPorts} diameterScale={pipelines.options.roofDiameterScale??1} heightScale={pipelines.options.roofHeightScale??1} xray={false} onSelect={()=>{}}/><ProjectPipelineLayer network={pipelines} water={waterPipes} drain={drainPipes} rainwater={rainPipes} xray={pipeXray}/></group>}
            </group>
            {!contextMode && pipelines && warmModel===result.files.glb && <group name="services_layer" visible={inspecting}>
              <ProjectPipelineLayer network={pipelines} water={!waterPipes} drain={!drainPipes} rainwater={false} xray={pipeXray}/>
            </group>}
            {!contextMode && warmModel===result.files.glb && <group name="inspection_furnishings" visible={inspecting}>
              <Suspense fallback={null}><MassingRoomLife allRooms design={finishedPlan} golden={false} onReady={roomsReady}/></Suspense>
            </group>}
            </group>
            {!contextMode && <InspectParts root={inspectionRoot} floors={building.floors} store={inspection} revision={sceneRevision+String(warmModel)}/>}
            <SolarCamera request={solar.camera} roof={solar.displayRoof} layout={solar.displayLayout} selectedIds={solar.selectedIds}/></Suspense>
            {contextMode&&<Suspense fallback={null}><RealisticSiteEnvironment key={result.files.glb} house={liveExport} building={building} traffic={traffic} preview={sitePreview} onReady={siteLoaded}/><MassingRoomLife design={finishedPlan} lamps={light.lamps} golden={golden} onReady={roomsReady}/><PhotoExteriorSurfaces root={liveExport} revision={signature+facadeDesign.signature} onReady={surfacesReady}/></Suspense>}
          </VillaSceneCanvas>
        </div>
        {!contextMode && <div className={`border border-line bg-bg/95 p-2 shadow-sm ${fullscreen
          ? 'fixed bottom-2 left-2 right-14 z-[101] max-h-[42dvh] overflow-auto'
          : 'scroll-mb-20 md:absolute md:bottom-2 md:left-2 md:right-14 md:z-20 md:max-h-[38%] md:overflow-auto'}`}>
          <InspectionTools store={inspection}/>
        </div>}
        <p className="mt-2 text-xs text-ink-dim md:hidden">{translateUi('Drag to rotate. Pinch to zoom.')}</p>
      </div>
      <details className="mt-4 border border-line bg-bg-raised p-4">
        <summary className="cursor-pointer font-medium">Photo renders</summary>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-xs">View angle
            <select value={result.files[photoAngle] ? photoAngle : 'hero'} onChange={e => setPhotoAngle(e.target.value as typeof photoAngle)} className="min-h-11 border border-line bg-bg px-3 text-sm">
              <option value="hero">Three-quarter exterior</option>{result.files.front && <option value="front">Front elevation</option>}{result.files.aerial && <option value="aerial">Aerial</option>}
            </select>
          </label>
          <button type="button" disabled={busy || !!activePreview}
            className="min-h-11 border border-line-strong px-4 text-sm disabled:opacity-50" onClick={() => void generate(finishedPlan, result.seed, 'final', true, result.jobId)}>
            {busy ? 'Rendering in the background…' : 'Render high quality'}
          </button>
          <a className="py-3 text-xs underline" href="#villa-interactive-view">Keep exploring in 3D</a>
        </div>
        <figure className="mt-3">
          <a href={result.files[photoAngle] ?? result.files.hero} target="_blank" rel="noreferrer"><img src={result.files[photoAngle] ?? result.files.hero} loading="lazy" alt={`Villa · ${result.files[photoAngle] ? photoAngle : "hero"} view`} className="max-h-[65vh] w-full object-contain" /></a>
          <figcaption className="mt-1 text-xs text-ink-dim">{matchingFacade && result.finishSignature === signature ? (result.quality === 'final' ? 'High-quality render' : 'Preview render') : 'Previously rendered version'}</figcaption>
        </figure>
      </details>
    </>}
    {canChangeShape&&<details className="mt-3 border border-line p-3 text-sm">
      <summary className="cursor-pointer">Explore another building shape</summary>
      <p className="my-2 text-xs text-ink-dim">Replaces the current plan and estimate after a different shape passes checks and renders. Save your design first to keep this version.</p>
      {brief.style.character==='modern-box'&&<label className="mb-3 block text-xs">Building form
        <select value={preferredShape} className="mt-1 block min-h-11 w-full border border-line bg-bg px-2" onChange={e=>setPreferredShape(e.target.value as typeof preferredShape)}>
          <option value="keep">Keep current preference</option>
          <option value="auto">Choose for my site</option>
          {MODERN_COMPOSITION_CHOICES.map(c=><option key={c.value} value={c.value}>{c.title}</option>)}
        </select>
        <span className="mt-1 block text-ink-dim">{MODERN_COMPOSITION_CHOICES.find(c=>c.value===preferredShape)?.body}</span>
      </label>}
      <button type="button" className="min-h-11 border border-line px-3" disabled={busy||reshaping} onClick={async()=>{setReshaping(true);try{await changeShape('preview',brief.style.character==='modern-box'&&preferredShape!=='keep'?preferredShape:undefined)}finally{setReshaping(false)}}}>{reshaping?'Checking another shape…':'Generate another shape'}</button>
    </details>}
    <FacadeDesignControls modern={brief.style.character==='modern-box'} value={facadeSettings} model={savedFacade} onChange={changeFacade} onRender={()=>void generate(finishedPlan,result?.seed??selectedSeed??plan.dna.seed,quality,true,result?.jobId)} busy={busy || !!activePreview} rendered={matchingFacade}/>
    {activePreview && <section className="mt-3 space-y-2 border border-line bg-bg-raised p-4 text-sm" aria-label="Roof change preview">
      <h3 className="font-display text-lg">{isModernStyle(activePreview.facadeStyle) ? MODERN_DESIGNS[activePreview.facadeStyle].name : 'Automatic façade mix'} preview</h3>
      <p className="text-ink-dim">Plan · {building.floors.length} floor layouts used. 3D · {savedFacade.parts.filter(p=>p.zoneId.startsWith('roof:')).length} → {facadeDesign.parts.filter(p=>p.zoneId.startsWith('roof:')).length} added roof details.</p>
      <p className="text-ink-dim">Utilities use the source roof model. Review rooftop solar and rain collection for the proposed detail. The concept BOQ prices the source roof footprint.</p>
      <p className="text-xs text-ink-dim">{facadeDesign.notes[0]}</p>
      <div className="flex gap-2">
        <button type="button" className="border border-line-strong px-3 py-2" onClick={() => {
          setFacadeUndo({plan,before:facadeSettings,after:activePreview})
          setFacadeDesign(activePreview)
          setFacadePreview(null)
        }}>Apply exterior change</button>
        <button type="button" className="border border-line px-3 py-2" onClick={() => setFacadePreview(null)}>Discard preview</button>
      </div>
    </section>}
    {validUndo && !activePreview && <button type="button" className="mt-2 border border-line px-3 py-2 text-xs" onClick={() => {
      setFacadeDesign(validUndo.before)
      setFacadeUndo(null)
    }}>Undo exterior change</button>}
    {result && <>
      <label className="mt-4 flex flex-wrap items-center gap-3 text-xs">Parked car<select aria-label="Parked car" className="min-h-11 border border-line bg-bg px-3" value={parkedCar} onChange={e=>edit(b=>{b.specs??={overrides:{}};b.specs.overrides['visual-model-parked-car']=e.target.value})}>{Object.entries(VEHICLES).filter(([id])=>id!=='compact-hatch').map(([id,car])=><option key={id} value={id}>{car.label}</option>)}</select><a className="underline text-ink-dim" href="/exterior-assets/free-cars/SOURCE.md" target="_blank" rel="noreferrer">Car model credits</a></label>
      <section className="mt-4 border border-line bg-bg-raised p-4" aria-label={translateUi('Water & drainage pipelines')}>
        <label className="mb-4 flex flex-wrap items-center gap-3 text-xs">Balcony shade<select aria-label="Balcony shade" className="min-h-11 border border-line bg-bg px-3" value={shade} onChange={e=>edit(b=>{b.specs??={overrides:{}};b.specs.overrides[SHADE_CONTROL]=shadeChoice(e.target.value)})}>{SHADE_CHOICES.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select><span className="text-ink-dim">Existing framed balconies · live 3D / combined GLB only · saved images unchanged</span><a className="underline" href="https://kenney.nl/assets/city-kit-commercial" target="_blank" rel="noreferrer">Kenney · CC0</a></label>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2"><h3 className="mr-auto font-display text-lg">{translateUi('Water & drainage pipelines')}</h3>{([[waterPipes,setWaterPipes,'Tank water supply'],[drainPipes,setDrainPipes,'Drainage & vents'],[rainPipes,setRainPipes,'Collect rainwater'],[pipeXray,setPipeXray,'See pipes through walls']] as const).map(([value,setter,label])=><label key={label} className="flex min-h-11 items-center gap-2 text-xs"><input type="checkbox" className="accent-accent" checked={value} onChange={e=>setter(e.target.checked)}/>{translateUi(label)}</label>)}</div>
        <p className="mt-2 text-xs text-ink-dim">{translateUi('Ivory: water pipes. Charcoal: drainage stacks. Warm grey: vents. Existing shaft openings are preserved.')}</p>
        <p role="status" className="mt-2 text-xs text-ink-dim">{translateUi(`Tank-fed fixtures: ${pipelines?.supply.fixtures.filter(f=>f.connected).length??0}/${pipelines?.supply.fixtures.length??0} · connected drains: ${pipelines?.fixtureScene.fixtures.filter(f=>f.branch?.connected).length??0}/${pipelines?.fixtureScene.fixtures.length??0}`)}</p>
        <details className="mt-2 text-xs text-ink-dim"><summary className="min-h-11 cursor-pointer py-3">{translateUi('Pipeline details & connections to review')}</summary><p>{translateUi('Selected pipe sizes')}: {selectedPipeSizes(brief).waterMm} mm · {translateUi('Tank water supply')}; {selectedPipeSizes(brief).soilMm} / {selectedPipeSizes(brief).wasteMm} mm · {translateUi('Drainage & vents')}</p><p className="mt-2">{translateUi('Pipe sizes are concept envelopes. Structural openings, fixture branches, vent sizing, gradients and final discharge need professional review. The house and estimate stay unchanged.')}</p><ul className="mt-3 space-y-2">{[...new Set([...(pipelines?.issues??[]),...(pipelines?.supply.issues??[]),...(pipelines?.fixtureScene.issues??[]),...(pipelines?.continuity.issues??[]),...(pipelines?.drainNetwork.issues??[])])].map((issue,i)=><li key={i}>{translateUi(issue)}</li>)}</ul><p className="mt-3">{translateUi('Use Live villa + visible pipelines GLB to download the pipework shown here. Saved images and original downloads keep their previously generated contents.')}</p></details>
      </section>
      <p className="mt-2 text-xs text-ink-faint"><a href="https://polyhaven.com/a/modular_pipes" target="_blank" rel="noreferrer" className="underline">{translateUi('Pipe fittings · Poly Haven · CC0')}</a></p>
      {building.entryRamp&&<section className="mt-4 rounded-lg border border-line p-4" aria-label="Entry ramp"><h3 className="font-display text-lg">{translateUi('Wheelchair entry ramp')}</h3><p className="mt-2 text-xs text-ink-dim">{building.entryRamp.status==='ready'?`${building.entryRamp.riseMm} mm rise · 1:${building.entryRamp.gradientRatio} · ${building.entryRamp.clearWidthMm} mm clear width`:'Ramp needs a revised site layout.'}</p>{building.entryRamp.issues.map((issue,i)=><p key={i} className="mt-2 text-xs text-ink-dim">{translateUi(issue)}</p>)}</section>}
      <SolarVillaControls editor={solar}/>
      <div className="mt-4 border border-line p-4">
        <button type="button" disabled={busy || solarBusy || !!solar.draft || !!currentSolar || solar.solar.intention === 'install-now' && !solar.layout}
          onClick={() => void renderSolar(result, solar.solar, quality)} className="border border-line-strong px-4 py-2 text-sm disabled:opacity-50">
          {translateUi(solarBusy ? 'Rendering saved solar layout…' : currentSolar ? 'Solar exports are current' : 'Render applied solar layout')}
        </button>
        <p className="mt-2 text-xs text-ink-dim">{translateUi('Replays the accepted building and seed. Solar changes do not regenerate the architecture.')}</p>
        {solarBusy && <p role="status" className="mt-2 text-sm">{translateUi(solarJob.phase)}</p>}
        {solarJob?.error && <p role="alert" className="mt-2 text-sm text-bad">{translateUi(solarJob.error)}</p>}
        {currentSolar && <div className="mt-3 flex flex-wrap gap-4 text-sm">
          <a className="underline" href={currentSolar.files.glb} download>{translateUi('Building + solar GLB')}</a>
          <a className="underline" href={currentSolar.files.blend} download>{translateUi('Building + solar Blender scene')}</a>
          <a className="underline" href={currentSolar.files.solarLayout} download>{translateUi('Canonical solar layout JSON')}</a>
          {(['hero', 'front', 'aerial'] as const).filter(key => currentSolar.files[key]).map(key => <a key={key} className="underline" href={currentSolar.files[key]} download>{translateUi(`${key} image with applied solar`)}</a>)}
        </div>}
      </div>
      <div className="mt-4 flex flex-wrap gap-4 text-sm">{(['blend', 'glb', 'hero', 'front', 'aerial'] as const).filter(key => result.files[key]).map((key) =>
        <a key={key} href={result.files[key]} download className="underline underline-offset-4">{!matchingFacade?'Previous export · ':''}{translateUi(key === 'blend' ? 'Building-only Blender scene' : key === 'glb' ? 'Building-only GLB' : `${key} building-only image`)}</a>)}</div>
      <p className="mt-2 text-xs text-ink-dim">{translateUi('Building-only downloads. Rooftop PV and keep-free areas are shown in the live villa viewer.')}</p>
      <p className="mt-3 text-xs text-ink-faint">{translateUi("Car: ")}<a href="https://sketchfab.com/models/57bf6cc56931426e87494f554df1dab6" target="_blank" rel="noreferrer" className="underline">{translateUi("Ferrari 458 Italia by vicent091036")}</a>{translateUi(", adapted under ")}<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className="underline">{translateUi("CC BY 4.0")}</a>.</p>
    </>}
    {currentJob?.debug?.length ? <details className="mt-4 text-xs text-ink-dim"><summary>{translateUi("Design variation checks")}</summary>
      <ul className="mt-2 space-y-1">{currentJob.debug.map((entry, index) => <li key={index}>{translateUi("Seed ")}{translateUi(entry.seed)} · {translateUi(entry.family)} {translateUi(" · nearest seed ")}{translateUi(entry.nearestPreviousSeed ?? 'none')} · {translateUi(entry.similarityPercent ?? 0)}{translateUi("% similar · ")}{translateUi(entry.accepted ? 'Accepted' : 'Retried')}: {translateUi(entry.reason)}</li>)}</ul>
    </details> : null}
    <p className="mt-3 text-xs text-ink-faint">{translateUi("Geometry and architectural consistency checks; structural engineering review is still required.")}</p>
    <div className="mt-3 flex flex-wrap gap-4 text-xs">
      <a href="/output/wing-review/index.html" target="_blank" rel="noreferrer" className="underline underline-offset-4">{translateUi("View 100 designs per wing")}</a>
      <a href="/api/villas/gallery/" target="_blank" rel="noreferrer" className="underline underline-offset-4">{translateUi("Clay render gallery")}</a>
    </div>
  </section>
}
