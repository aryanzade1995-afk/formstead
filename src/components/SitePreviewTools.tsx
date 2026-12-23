import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import type { BufferAttribute } from 'three'
import { defaultSite, type SitePreview } from '@/lib/three/sitePreview.ts'

export function SitePreviewTools({ value, change }: { value: SitePreview; change: (s:SitePreview)=>void }) {
  return <>
    <label className="flex min-h-10 items-center gap-2 tabular-nums">
      {String(Math.floor(value.hour)).padStart(2,'0')}:{value.hour % 1 ? '30' : '00'}
      <input className="w-28 accent-[#476557]" type="range" min="0" max="23.5" step=".5" value={value.hour} aria-label="Time of day" onChange={e=>change({...value,hour:+e.target.value})}/>
    </label>
    <select aria-label="Weather" value={value.weather} className="min-h-10 border border-line bg-bg px-2" onChange={e=>change({...value,weather:e.target.value as SitePreview['weather']})}>
      {['Clear','Summer','Rain','Winter'].map(v=><option key={v}>{v}</option>)}
    </select>
    <select aria-label="Neighbourhood" value={value.area} className="min-h-10 border border-line bg-bg px-2" onChange={e=>change({...value,area:e.target.value as SitePreview['area']})}>
      {['Urban','Rural','Coastal','Hillside'].map(v=><option key={v}>{v}</option>)}
    </select>
    <button type="button" className="min-h-10 px-2 underline" onClick={()=>change(defaultSite)}>Reset scene</button>
  </>
}

export function Rain({ width, depth, grade, roof }: {width:number;depth:number;grade:number;roof:number}) {
  const ref = useRef<BufferAttribute>(null)
  const drops = useMemo(()=>{
    const points:number[] = [], limits:number[] = []
    for (let i=1;i<=7600;i++) {
      const x=(i*.754877666%1)*(width+38)-19, z=19-(i*.569840296%1)*(depth+38)
      const bottom=x>=0&&x<=width&&z>=-depth&&z<=0 ? roof : grade
      const y=bottom+(i*.381966%1)*(roof+16-bottom)
      limits.push(bottom)
      points.push(x,y,z,x-.035,y+.24,z)
    }
    return { positions:new Float32Array(points), limits }
  },[width,depth,grade,roof])
  useFrame(({invalidate},dt)=>{
    const attribute=ref.current
    if (!attribute || document.hidden) return
    const step=Math.min(dt,.08)*12
    for(let i=0;i<drops.limits.length;i++){
      const j=i*6+1
      const next=attribute.array[j]-step
      attribute.array[j]=next<drops.limits[i]?roof+16:next
      attribute.array[j+3]=attribute.array[j]+.24
    }
    attribute.needsUpdate=true
    invalidate()
  })
  return <lineSegments>
    <bufferGeometry><bufferAttribute ref={ref} attach="attributes-position" args={[drops.positions,3]}/></bufferGeometry>
    <lineBasicMaterial color="#e2efff" transparent opacity={.34} depthWrite={false}/>
  </lineSegments>
}
