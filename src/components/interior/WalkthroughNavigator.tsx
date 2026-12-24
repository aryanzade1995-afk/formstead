import {useCallback,useEffect,useMemo,useState} from 'react'
import type {NavigationMetadata} from '@/lib/walkthrough/navigation.ts'
import {unlockRoomNarration} from '@/lib/walkthrough/roomAudio.ts'
import {useNarrationPreferences} from '@/state/narrationPreferences.ts'
import type {WalkingControls,WalkingHud} from './FirstPersonController.tsx'

export function WalkthroughNavigator({metadata,controls,hud,voiceBusy,onTour,editing}:{
  editing:boolean;metadata:NavigationMetadata;controls:WalkingControls;hud:WalkingHud;voiceBusy:boolean;onTour:(active:boolean)=>void
}){
  const [level,setLevel]=useState(hud.floor)
  const [map,setMap]=useState(false)
  const [index,setIndex]=useState(-1)
  const [message,setMessage]=useState('')
  const [elapsed,setElapsed]=useState(0)
  const rooms=useMemo(()=>metadata.rooms.filter(r=>r.supportedRegionsMm.length)
    .sort((a,b)=>a.elevationM-b.elevationM||a.rectMm.y-b.rectMm.y||a.rectMm.x-b.rectMm.x),[metadata])
  const route=useMemo(()=>rooms.filter(r=>!r.outdoor && !/stair|shaft|corridor|duct/i.test(r.name)),[rooms])
  const shown=rooms.filter(r=>r.floorId===metadata.floors.find(f=>f.level===level)?.sourceId)
  const width=Math.max(1,...shown.map(r=>r.rectMm.x+r.rectMm.w)),height=Math.max(1,...shown.map(r=>r.rectMm.y+r.rectMm.h))
  const stop=useCallback(()=>{
    controls.stopShot();setIndex(-1);onTour(false)
  },[controls,onTour])
  useEffect(()=>{if(editing){stop();setMap(false)}},[editing,stop])
  const show=useCallback((from:number)=>{
    setMap(false)
    for(let i=from;i<route.length;i++){
      if(!controls.visit(route[i].id,true))continue
      setMessage('');setElapsed(0);setIndex(i);onTour(true)
      return
    }
    stop();setMessage(from===0?'No clear camera position found.':'Tour complete')
  },[controls,route,onTour,stop])
  const toggleTour=useCallback(()=>{
    if(index>=0){stop();return}
    unlockRoomNarration()
    useNarrationPreferences.getState().setEnabled(true)
    show(0)
  },[index,show,stop])
  const toggleMap=useCallback(()=>{
    stop();controls.free();setLevel(hud.floor);setMap(v=>!v);setMessage('')
  },[controls,hud.floor,stop])
  useEffect(()=>{
    if(index<0)return
    const id=setInterval(()=>setElapsed(n=>n+1),1000)
    return ()=>clearInterval(id)
  },[index])
  useEffect(()=>{
    if(index>=0 && elapsed>=9 && (!voiceBusy || elapsed>=40))show(index+1)
  },[elapsed,index,voiceBusy,show])
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||/INPUT|TEXTAREA/.test((e.target as HTMLElement)?.tagName))return
      if(e.code==='KeyM'){e.preventDefault();toggleMap()}
      if(e.code==='KeyT'){e.preventDefault();toggleTour()}
      if(['KeyW','KeyA','KeyS','KeyD','KeyF'].includes(e.code)){stop();setMap(false);setMessage('')}
    }
    document.addEventListener('keydown',key)
    return ()=>document.removeEventListener('keydown',key)
  },[toggleMap,toggleTour,stop])
  useEffect(()=>()=>{controls.stopShot();onTour(false)},[controls,onTour])
  const button='min-h-10 border border-line bg-bg px-3 text-xs text-ink shadow-sm'
  return <div className="absolute bottom-32 left-3 z-40 max-w-[calc(100%-1.5rem)] cursor-auto text-ink">
    {map&&<section className="mb-2 max-h-[50dvh] w-80 max-w-full overflow-auto border border-line bg-bg/95 p-3 text-xs shadow-lg">
      <div className="mb-2 flex items-center justify-between"><h3 className="font-display text-base">Jump to a room</h3>
        <select aria-label="Map floor" className="min-h-9 border border-line bg-bg" value={level} onChange={e=>setLevel(+e.target.value)}>
          {metadata.floors.map(f=><option key={f.sourceId} value={f.level}>Floor {f.level}</option>)}
        </select></div>
      <div className="relative h-52 bg-bg-inset">
        {shown.map((r,i)=>{
          const a=r.rectMm
          return <button key={r.id} type="button" title={r.name} aria-label={'Visit '+r.name} aria-current={hud.roomId===r.id}
            className="absolute overflow-hidden border border-bg bg-[#dce5df] text-[11px] leading-tight hover:bg-[#bfd2c7] aria-current:bg-[#405b50] aria-current:text-white"
            style={{left:a.x/width*100+'%',top:a.y/height*100+'%',width:a.w/width*100+'%',height:a.h/height*100+'%'}}
            onClick={()=>{if(controls.visit(r.id)){setMap(false);setMessage('')}else setMessage('No clear standing space in '+r.name)}}>{i+1}</button>
        })}
        {level===hud.floor&&<span className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-orange-400 ring-2 ring-white" style={{left:hud.feet[0]*100000/width+'%',top:-hud.feet[2]*100000/height+'%'}}/>}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1">{shown.map((r,i)=><button type="button" key={r.id} className="min-h-9 border border-line px-1 text-left" onClick={()=>{if(controls.visit(r.id)){setMap(false);setMessage('')}else setMessage('No clear standing space in '+r.name)}}>{i+1} · {r.name}</button>)}</div>
    </section>}
    {message&&<p role="status" className="mb-2 bg-bg p-2 text-xs">{message}</p>}
    {index>=0&&<div className="mb-2 w-56 bg-bg/95 p-2 text-xs">{index+1} / {route.length} · {route[index]?.name}
      <progress className="block w-full accent-[#405b50]" max={9} value={elapsed}/></div>}
    <div className="flex gap-1"><button className={button} type="button" onClick={toggleMap}>{map?'Close map':'Room map'} · M</button>
    <button className={button} type="button" onClick={toggleTour}>{index>=0?'Stop tour':'Start tour'} · T</button>
    {index>=0&&<button className={button} type="button" onClick={()=>show(index+1)}>Next</button>}</div>
  </div>
}
