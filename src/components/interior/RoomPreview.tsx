import { estimateProjectBoq } from '@/lib/cost/index.ts'
import { geometryCostKey } from '@/lib/cost/quantities.ts'
import { specsCatalogue } from '@/lib/cost/catalogue.ts'
import { applicableRooms, applySpecification, effectiveSpec } from '@/lib/cost/workspace.ts'
import { useFinishes } from '@/state/finishes.ts'
import { useStudio } from '@/state/studio.ts'
import { formatINR } from '@/lib/format.ts'
import { interiorFinishes } from '@/lib/interior/finishes.ts'
import { surfaceLook } from '@/lib/three/dressRoom.ts'
import type { Design } from '@/lib/engine/types.ts'
import type { Brief } from '@/lib/model/brief.ts'
import { useLayoutEffect, useRef, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { type Mesh, Box3, Box3Helper, Plane, Raycaster, Vector2, Vector3 } from 'three'
import type { InteriorModelInstance as Piece } from '@/lib/interior-assets/placements.ts'
import { interiorAsset } from '@/lib/interior-assets/catalogue.ts'
import type { WalkthroughAppearancePayload as Appearance } from '@/lib/walkthrough/delivery.ts'
import { changeSurface, movableCategory, swapModel, type PreviewRoom } from '@/lib/walkthrough/roomPreview.ts'

export function FurnitureDrag({ items, pick, drop, room, editing }: { room:PreviewRoom;editing:boolean;items:Piece[]; pick:(kind:'wall'|'floor'|'furniture',id?:string)=>void; drop:(p:Piece)=>void }) {
  const { gl, camera, scene }=useThree()
  const latest=useRef({items,pick,drop,room,editing})
  useLayoutEffect(()=>{ latest.current={items,pick,drop,room,editing} },[items,pick,drop,room,editing])
  useLayoutEffect(()=>{
    const canvas=gl.domElement, ray=new Raycaster(), plane=new Plane(new Vector3(0,1,0))
    const bounds=new Box3(), outline=new Box3Helper(bounds,0xf5c98c)
    const start=new Vector3(), end=new Vector3()
    let drag:Piece|undefined, pointer=-1
    function aim(e:PointerEvent){
      const rect=canvas.getBoundingClientRect()
      ray.setFromCamera(document.pointerLockElement===canvas?new Vector2():new Vector2(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height),camera)
    }
    function box(piece:Piece){
      const [x,y,z]=piece.position,[w,h,d]=piece.size
      const c=Math.abs(Math.cos(piece.rotation)),s=Math.abs(Math.sin(piece.rotation))
      return bounds.setFromCenterAndSize(new Vector3(x,y+h/2,z),new Vector3(w*c+d*s,h,w*s+d*c))
    }
    let press:PointerEvent|undefined
    function surface(){
      const meshes:Mesh[]=[]
      scene.traverseVisible(o=>{if((o as Mesh).isMesh)meshes.push(o as Mesh)})
      const hit=ray.intersectObjects(meshes,false)[0]
      if(!hit?.face)return
      const {rectMm:r,elevationM}=latest.current.room
      const {x,y,z}=hit.point
      const edge=Math.min(x-r.x/1000,(r.x+r.w)/1000-x,-z-r.y/1000,(r.y+r.h)/1000+z)
      if(edge<-.2)return
      const ny=Math.abs(hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y)
      if(ny>.9 && Math.abs(y-elevationM)<.12)latest.current.pick('floor')
      else if(ny<.15 && edge<.23 && y>elevationM && y<elevationM+3.6)latest.current.pick('wall')
    }
    function down(e:PointerEvent){
      if(e.button!==0||drag) return
      press=e
      aim(e)
      let distance=Infinity
      for(const item of latest.current.items){
        const hit=ray.ray.intersectBox(box(item),new Vector3())
        if(!hit || box(item).containsPoint(camera.position)) continue
        const d=hit.distanceTo(camera.position)
        if(d<distance){ distance=d;drag=item;start.copy(hit) }
      }
      if(!drag) return
      if(!latest.current.editing)return
      e.preventDefault();pointer=e.pointerId;canvas.setPointerCapture(pointer)
      latest.current.pick('furniture',drag.id)
      plane.constant=-start.y
      box(drag);scene.add(outline)
    }
    function move(e:PointerEvent){
      if(!drag||pointer!==e.pointerId) return
      aim(e)
      if(!ray.ray.intersectPlane(plane,end)) return
      const position:Piece['position']=[drag.position[0]+end.x-start.x,drag.position[1],drag.position[2]+end.z-start.z]
      box({...drag,position})
      return position
    }
    function clear(){ press=undefined;drag=undefined;pointer=-1;outline.removeFromParent() }
    function up(e:PointerEvent){
      if(press?.pointerId===e.pointerId && !latest.current.editing){
        if(Math.hypot(e.clientX-press.clientX,e.clientY-press.clientY)<6){
          if(drag)latest.current.pick('furniture',drag.id)
          else surface()
        }
        clear();return
      }
      if(!drag && press?.pointerId===e.pointerId && Math.hypot(e.clientX-press.clientX,e.clientY-press.clientY)<6)surface()
      press=undefined
      if(!drag||pointer!==e.pointerId) return
      const position=move(e)
      if(position && Math.hypot(position[0]-drag.position[0],position[2]-drag.position[2])>.02) latest.current.drop({...drag,position})
      clear()
    }
    canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move)
    canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',clear);canvas.addEventListener('lostpointercapture',clear)
    return ()=>{
      clear();outline.dispose()
      canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move)
      canvas.removeEventListener('pointerup',up);canvas.removeEventListener('pointercancel',clear);canvas.removeEventListener('lostpointercapture',clear)
    }
  },[gl,camera,scene])
  return null
}

const paints = { Chalk:'#f4f0e8', Clay:'#d3a889', Sage:'#aab8a6', Mist:'#a6bac9', Ink:'#465365' }

const furniture = { Linen:'#eee3d0', Moss:'#647966', Rust:'#ac6147', Navy:'#334764' }
function Swatches({title,values,apply}:{title:string;values:Record<string,string>;apply:(color:string,name:string)=>void}){
  return <fieldset className="mt-3"><legend className="mb-1">{title}</legend>
    <div className="flex gap-1">{Object.entries(values).map(([name,color])=>
      <button type="button" key={name} aria-label={title+' · '+name} title={name} onClick={()=>apply(color,name)}
        className="size-9 rounded-sm border border-black/15 hover:ring-2 focus-visible:ring-2" style={{backgroundColor:color}}/>)}</div>
  </fieldset>
}

export function RoomPreview({ quotes,quote,focus,clearFocus,design,level,draft,setDraft,app,room,items,selected,select,apply,drop,reset,message }:{
  quotes:Record<string,string>;quote:(id:string,value:string)=>void
  focus?:'wall'|'floor'|'furniture';clearFocus:()=>void
  design:Design;level:number;draft:Brief;setDraft:(value:Brief)=>void
  app:Appearance;room:PreviewRoom;items:Piece[];selected:string;select:(id:string)=>void;apply:(app:Appearance)=>void
  drop:(p:Piece)=>void;reset:()=>void;message:string
}){
  const result=useStudio(s=>s.result)
  const costKey=useMemo(()=>geometryCostKey(design),[design])
  const saved=useFinishes(s=>s.entries[costKey])
  const baseline=useMemo(()=>estimateProjectBoq(design,design.model.brief,saved,result??undefined),[design,saved,result])
  const estimate=useMemo(()=>draft===design.model.brief?baseline:estimateProjectBoq(design,draft,saved,result??undefined),[design,draft,saved,result,baseline])
  const delta=estimate.expected-baseline.expected
  const roomKey=level+':'+(room.semanticId||room.sourceId)
  const categories=useMemo(()=>specsCatalogue.items.filter(item=>
    (item.id.startsWith('floor-')||item.id==='interior-paint') && item.scope==='perRoom' &&
    applicableRooms(estimate,item).some(r=>r.id===roomKey)),[estimate,roomKey])
  function choose(item:typeof categories[number],id:string){
    const next=applySpecification(draft,estimate,item,id,[roomKey])
    const finishes=interiorFinishes({...design,model:{...design.model,brief:next}},level,room.sourceId)
    if(!finishes)return
    setDraft(next)
    if(item.id==='interior-paint'){
      const key=JSON.stringify([room.floorId,room.id,'wall'])
      apply(changeSurface(app,room,'wall',{color:app.bindings[key]?.color??finishes.walls.color,rough:finishes.walls.rough,metal:finishes.walls.metallic?.35:0}))
    }else apply(changeSurface(app,room,'floor',surfaceLook(finishes.floor)))
  }
  const current=items.find(p=>p.id===selected)??items[0]
  const quoteKey=(p:Piece)=>JSON.stringify([p.roomId,p.id,p.assetId,p.color])
  const subtotal=items.reduce((sum,p)=>sum+Number(quotes[quoteKey(p)]||0),0)
  const options=current && movableCategory(current)?.assets
  return <aside className="absolute bottom-3 right-3 z-30 max-h-[calc(100dvh-10rem)] w-80 max-w-[64vw] cursor-auto overflow-auto border border-line bg-bg/95 p-4 text-xs text-ink shadow-lg">
    <p className="font-mono uppercase tracking-wider text-ink-dim">Finishes &amp; Cost</p>
    <h3 className="my-2 font-display text-xl">{room.name}</h3>
    <div className="mb-3 border-y border-line py-3">
      Project estimate
      <div className="flex flex-wrap items-center justify-between gap-1">
        <strong className="font-display text-xl">{formatINR(estimate.expected)}</strong>
        <span className="tabular-nums">{delta>0?'+':''}{formatINR(delta)} change</span>
      </div>
      <p className="text-ink-dim">Preview only · Furniture styling excluded</p>
    </div>
    {focus && <button type="button" onClick={clearFocus} className="mb-3 underline">Editing {focus} · Show all finishes</button>}
    {categories.filter(item=>!focus || (focus==='wall'?item.id==='interior-paint':focus==='floor' && item.id.startsWith('floor-'))).map(item=><label className="mb-3 block" key={item.id}>{item.label}
      <select className="mt-1 min-h-10 w-full border border-line bg-bg px-2" value={effectiveSpec(draft,item.id,roomKey).id} onChange={e=>choose(item,e.target.value)}>
        {item.options.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    </label>)}
    <p className="my-2 text-ink-dim">WASD to walk · Drag empty space to look</p>
    {(!focus||focus==='furniture') && (current ? <>
      <p>Drag furniture in the room to move it.</p>
      <select className="my-2 min-h-10 w-full border border-line bg-bg px-2" aria-label="Select furniture" value={current.id} onChange={e=>select(e.target.value)}>
        {items.map((p,i)=><option value={p.id} key={p.id}>{i+1} · {interiorAsset(p.assetId)?.label}</option>)}
      </select>
      <div className="flex flex-wrap gap-1">
        <button className="min-h-10 border border-line px-3" type="button" onClick={()=>drop({...current,rotation:current.rotation+Math.PI/2})}>Rotate 90°</button>
        {options && options.length>1 && <button className="min-h-10 border border-line px-3" type="button" onClick={()=>drop(swapModel(current,options.find(id=>id!==current.assetId)!))}>Replace</button>}
      </div>
      <Swatches title="Furniture" values={furniture} apply={color=>drop({...current,color,materialColors:{...current.materialColors,'*':color}})}/>
      <label className="mt-3 block">Your quote for this finish (₹)
        <input className="mt-1 min-h-10 w-full border border-line bg-bg px-2" type="number" min="0" placeholder="Enter supplier price" value={quotes[quoteKey(current)]??''} onChange={e=>{if(+e.target.value>=0)quote(quoteKey(current),e.target.value)}}/>
      </label>
      <p className="mt-1 text-ink-dim">Room furniture quotes · {formatINR(subtotal)} · Separate from estimate</p>
    </> : <p>No movable models in this room.</p>)}
    {message && <p role="status" className="mt-2 text-[#974327]">{message}</p>}
    {(!focus||focus==='wall') && <Swatches title="Wall paint"  values={paints} apply={color=>apply(changeSurface(app,room,'wall',{color,rough:.82}))}/> }

    <button className="mt-3 min-h-9 underline" type="button" onClick={reset}>Reset all room previews</button>
  </aside>
}
