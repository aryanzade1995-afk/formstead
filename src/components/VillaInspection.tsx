import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { createStore, useStore, type StoreApi } from 'zustand'
import { useThree } from '@react-three/fiber'
import { Plane, Vector3, MeshLambertMaterial, DoubleSide, type Group } from 'three'
import { indexVilla, phases } from '@/lib/three/villaInspection.ts'
import type { BuildingModel } from '@/lib/engine/buildingModel.ts'

const modes = { whole: 'Whole house', build: 'Construction', explode: 'Exploded', section: 'Section' }
export type Inspection = { mode: keyof typeof modes; percent: number; playing: boolean; hidden: number[]; axis: 'x'|'y'|'z' }
export const initialInspection: Inspection = { mode: 'whole', percent: 100, playing: false, hidden: [], axis: 'y' }
export const createInspection = () => createStore<Inspection>(()=>initialInspection)
export function InspectionTools({ store }: { store: StoreApi<Inspection> }) {
  const view = useStore(store)
  const change = store.setState
  const toolbar=useRef<HTMLDivElement>(null)
  function selectMode(mode:Inspection['mode']){
    change({ ...initialInspection, mode, percent: mode==='build'?0:55 })
    if(window.matchMedia('(max-width: 767px)').matches) requestAnimationFrame(()=>{
      const container=toolbar.current?.parentElement
      if(container && getComputedStyle(container).position!=='fixed') container.scrollIntoView({block:'nearest'})
    })
  }
  useEffect(() => {
    if (!view.playing) return
    const id = window.setInterval(() => change(v => v.playing ? { ...v, percent: v.percent + 1, playing: v.percent < 99 } : v), 120)
    return () => clearInterval(id)
  }, [view.playing, change])
  return <div ref={toolbar} className="flex flex-wrap items-center gap-2 text-xs">
    <select aria-label="Building view" className="min-h-11 min-w-32 flex-1 border border-line bg-bg px-2 md:hidden"
      value={view.mode} onChange={e=>selectMode(e.target.value as Inspection['mode'])}>
      {Object.entries(modes).map(([key,label])=><option key={key} value={key}>{label}</option>)}
    </select>
    {Object.entries(modes).map(([key,label]) => <button key={key} type="button" aria-pressed={key === view.mode}
      className="hidden md:block min-h-10 border border-line px-3 aria-pressed:bg-ink aria-pressed:text-bg"
      onClick={() => selectMode(key as Inspection['mode'])}>{label}</button>)}
    {view.mode === 'build' && <button type="button" className="min-h-10 px-2 underline" onClick={() => change({ ...view, playing: !view.playing, percent: view.percent === 100 ? 0 : view.percent })}>{view.playing ? 'Pause' : view.percent === 100 ? 'Replay' : 'Play'}</button>}
    {view.mode === 'explode' && <div className="order-last flex basis-full flex-wrap gap-x-4">
      {phases.map((name,i)=><label className="flex min-h-10 items-center gap-1.5" key={name}>
        <input type="checkbox" checked={!view.hidden.includes(i)} className="accent-[#476557]" onChange={e=>change({...view,hidden:e.target.checked?view.hidden.filter(n=>n!==i):[...view.hidden,i]})}/>
        {i===1?'Floors & structure':name}
      </label>)}
    </div>}
    {view.mode === 'section' && <select aria-label="Section direction" className="min-h-10 border border-line bg-bg px-2" value={view.axis} onChange={e => change({ ...view, axis: e.target.value as Inspection['axis'] })}>
      <option value="y">Height</option><option value="x">Width</option><option value="z">Depth</option></select>}
    {view.mode !== 'whole' && <><input type="range" className="min-h-11 min-w-[55%] basis-3/5 md:basis-0 md:min-w-24 grow shrink accent-[#476557]" aria-label={modes[view.mode]} value={view.percent} onChange={e => change({ ...view, playing:false, percent:+e.target.value })}/>
      <output className="tabular-nums">{view.mode === 'build' && (view.percent === 100 ? 'Complete' : phases[Math.floor(view.percent * phases.length / 100)])} {view.percent}%</output></>}
  </div>
}

export function InspectParts({ root, floors, store, revision }: { root: RefObject<Group|null>; floors: BuildingModel['floors']; store: StoreApi<Inspection>; revision: string }) {
  const view = useStore(store)
  const scene = useThree(s=>s.scene)
  const setDpr = useThree(s=>s.setDpr)
  const get = useThree(s=>s.get)
  const gl = useThree(s => s.gl), invalidate = useThree(s => s.invalidate)
  // Keep the same shader variant throughout studio inspection. A plane beyond
  // the plot is a no-op until the user moves the section control.
  const plane = useRef(new Plane(new Vector3(0,-1,0), 1e5))
  useLayoutEffect(()=>{
    const previous=gl.clippingPlanes
    gl.clippingPlanes=[...previous,plane.current]
    return ()=>{gl.clippingPlanes=previous;invalidate()}
  },[gl,invalidate])
  // While scrubbing, draw a lightweight architectural study using the same
  // geometry and section plane. Restore the original materials on idle.
  useLayoutEffect(()=>{
    const clay=new MeshLambertMaterial({color:0xe7e3d9,side:DoubleSide})
    let restore: (()=>void)|undefined
    let timer: number|undefined
    const finish=()=>{
      window.clearTimeout(timer)
      restore?.()
      restore=undefined
    }
    const unsubscribe=store.subscribe((next,prev)=>{
      // Whole house also needs a fast first frame before full shadows return.
      if(!restore){
        const original=scene.overrideMaterial
        const shadows=gl.shadowMap.autoUpdate
        const ratio=get().viewport.dpr
        const rooms=root.current?.getObjectByName('inspection_furnishings')
        const showRooms=rooms?.visible && next.mode===prev.mode
        scene.overrideMaterial=clay
        gl.shadowMap.autoUpdate=false
        if(rooms && showRooms && next.mode!=='build') rooms.visible=false
        setDpr(Math.min(.7,ratio))
        restore=()=>{
          scene.overrideMaterial=original
          if(rooms && showRooms) rooms.visible=store.getState().mode!=='whole'
          gl.shadowMap.autoUpdate=shadows
          gl.shadowMap.needsUpdate=true
          setDpr(ratio)
          invalidate()
        }
      }
      window.clearTimeout(timer)
      if(!next.playing) timer=window.setTimeout(finish,next.mode===prev.mode?220:320)
      invalidate()
    })
    return ()=>{unsubscribe();finish();clay.dispose()}
  },[gl,scene,get,setDpr,store,root,invalidate])
  const parts = useRef<ReturnType<typeof indexVilla> | null>(null)
  useLayoutEffect(() => {
    if (!root.current) return
    const snapshot = indexVilla(root.current, floors)
    parts.current = snapshot
    return () => { snapshot.apply('whole', 1); parts.current = null; invalidate() }
  }, [root, floors, revision, invalidate])
  useLayoutEffect(() => {
    if (!parts.current) return
    const { bounds, apply } = parts.current
    const clip=plane.current
    clip.constant=1e5
    if (view.mode === 'section') {
      const axis = view.axis
      clip.normal.set(0,0,0)
      clip.normal[axis] = -1
      clip.constant=bounds.min[axis] - .01 + (bounds.max[axis] - bounds.min[axis] + .02) * view.percent / 100
    }
    if(view.mode==='explode'||view.mode==='build'){
      apply(view.mode,view.percent/100,view.hidden)
    }
    invalidate()
  }, [gl, view, revision, floors, invalidate])
  useLayoutEffect(()=>{
    if(view.mode==='explode'||view.mode==='build'){
      return ()=>{parts.current?.apply('whole',1);invalidate()}
    }
  }, [view.mode, invalidate])
  return null
}
