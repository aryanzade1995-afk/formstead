import { furnitureColliders, type WalkthroughAppearancePayload as Appearance, type WalkthroughGeometryPayload } from './delivery.ts'
import { MODEL_CATEGORIES, interiorAsset } from '../interior-assets/catalogue.ts'
import type { InteriorModelInstance as Piece } from '../interior-assets/placements.ts'
import { subtractRegions } from '../solar/regions.ts'
import type { Look } from '../three/dressRoom.ts'

type Metadata = WalkthroughGeometryPayload['metadata']
export type PreviewRoom = Metadata['rooms'][number]
export const movableCategory = (p:Piece) => MODEL_CATEGORIES.find(c =>
  /^(sofa|bed|armchair|desk|office-chair|storage-cabinet|dining-chair|dining-table|coffee-table|wardrobe|nightstand)$/.test(c.id)
  && c.assets.some(id=>id===p.assetId))

export function swapModel(p:Piece, id:string):Piece {
  const asset=interiorAsset(id)
  if(!asset || !movableCategory(p)?.assets.some(key=>key===id)) return p
  return {...p,assetId:id,assetRevision:asset.sha256,
    scale:asset.sizeM.map((v,i)=>p.size[i]/v) as Piece['scale']}
}

export function changePiece(app:Appearance, next:Piece):Appearance {
  const previous=app.models!.find(p=>p.id===next.id)!
  const rotation=next.rotation-previous.rotation, c=Math.cos(rotation), s=Math.sin(rotation)
  // Keep the procedural fallback at the same location if the GLB is unavailable.
  const furniture=app.furniture.map(b=>{
    if(!previous.replaces.includes(b.id)) return b
    const dx=b.position[0]-previous.position[0], dz=b.position[2]-previous.position[2]
    return {...b, rotation:b.rotation+rotation,
      position:[next.position[0]+c*dx+s*dz,b.position[1],next.position[2]-s*dx+c*dz] as Piece['position']}
  })
  return {...app, furniture, models:app.models!.map(p=>p.id===next.id?next:p)}
}

export function placementIssue(app:Appearance, piece:Piece, room:PreviewRoom, metadata:Metadata, feet:number[]) {
  const boxes=furnitureColliders(app)
  const box=boxes.find(b=>b.id===piece.id)!
  const [x,y,z]=box.min, [right,top,back]=box.max
  const footprint={x:Math.round(x*1000),y:Math.round(-back*1000),w:Math.round((right-x)*1000),h:Math.round((back-z)*1000)}
  const r=room.rectMm
  if (x*1000<r.x+60 || right*1000>r.x+r.w-60 || -back*1000<r.y+60 || -z*1000>r.y+r.h-60 ||
      subtractRegions([footprint],room.supportedRegionsMm).length) return 'Keep the item on the room floor and clear of walls.'
  if(feet[0]>=x-.26 && feet[0]<=right+.26 && feet[2]>=z-.26 && feet[2]<=back+.26) return 'Leave space where you are standing.'
  if(metadata.openings.some(o=>{
    if(o.kind==='window'||o.floorId!==room.floorId) return false
    const a=o.apertureMm, clearance=o.operation==='door-leaf-unmodelled'?Math.max(a.w,a.d):350
    const mx=o.orient==='v'?clearance:50, my=o.orient==='h'?clearance:50
    return right*1000>a.x-mx && x*1000<a.x+a.w+mx && -z*1000>a.y-my && -back*1000<a.y+a.d+my
  })) return 'Keep the doorway clear.'
  if(boxes.some(b=>b.id!==piece.id && b.floorId===room.floorId && b.max[1]>y+.025 && b.min[1]<top-.025 &&
    b.max[0]>x+.005 && b.min[0]<right-.005 && b.max[2]>z+.005 && b.min[2]<back-.005)) return 'That space is already occupied.'
  return ''
}

export function changeSurface(app:Appearance, room:PreviewRoom, role:'floor'|'wall', look:Look) {
  const bindings={...app.bindings,[JSON.stringify([room.floorId,room.id,role])]:look}
  if(role==='floor'){
    for(const item of app.furniture) if(item.roomId===room.id && item.binding.includes('skirting:')) bindings[item.binding]=look
    bindings['shaft-cover-finish:'+room.id]=look
  }
  return {...app,bindings}
}
