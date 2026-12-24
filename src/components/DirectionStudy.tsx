import {memo} from 'react'
import type {Design} from '@/lib/engine/types.ts'

// Project source floor plates directly while Blender works. No WebGL context or asset fetch.
export const DirectionStudy=memo(function DirectionStudy({plan}:{plan:Design}){
 const blocks=plan.floors.flatMap((floor,i)=>floor.footprint.map(r=>({...r,z:plan.model.brief.levels.floorToFloor*1000*i})))
 if(!blocks.length)return null
 const project=(x:number,y:number,z:number)=>[(x-y)*.87,(x+y)*.42-z]
 const faces=blocks.sort((a,b)=>a.z-b.z||a.x+a.y-b.x-b.y).flatMap(({x,y,w,h,z})=>{
  const corners=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]
  const low=corners.map(([u,v])=>project(u,v,z)),top=corners.map(([u,v])=>project(u,v,z+plan.model.brief.levels.floorToFloor*1000-80))
  return [[low[1],low[2],top[2],top[1]],[low[2],low[3],top[3],top[2]],top]
 })
 const points=faces.flat(), xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
 const x=Math.min(...xs),y=Math.min(...ys)
 return <svg role="img" aria-label="Floor volumes · schematic" className="mx-auto mb-2 max-h-52 w-full" viewBox={[x-600,y-600,Math.max(...xs)-x+1200,Math.max(...ys)-y+1200].join(' ')}>
 {faces.map((points,i)=><polygon key={i} points={points.map(p=>p.join(',')).join(' ')} fill={['#657d74','#a5b5a9','#ece9dd'][i%3]} stroke="#364a42" strokeWidth=".65" vectorEffect="non-scaling-stroke"/>)}
 </svg>
})
