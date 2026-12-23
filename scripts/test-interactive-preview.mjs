import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Mesh, BoxGeometry } from 'three'
import { indexVilla, stageFor } from '../src/lib/three/villaInspection.ts'
import { defaultSite, siteLight } from '../src/lib/three/sitePreview.ts'
import { changePiece, changeSurface, placementIssue, swapModel } from '../src/lib/walkthrough/roomPreview.ts'

test('construction, exploded layers and reset preserve source transforms and hidden meshes',()=>{
  const group=new Group()
  group.scale.setScalar(2)
  group.rotation.y=.5
  const pieces=['Foundation','Column','Wall','Roof','services_layer','Photographic_room_life'].map((name,i)=>{
    const mesh=new Mesh(new BoxGeometry())
    mesh.name=name
    mesh.position.set(i,.5,i)
    group.add(mesh)
    return mesh
  })
  const hidden=new Mesh()
  hidden.visible=false
  group.add(hidden)
  const poses=pieces.map(m=>m.position.clone())
  const index=indexVilla(group,[{elevationMm:0,heightMm:3000}])
  index.apply('build',.5)
  assert.deepEqual(pieces.map(m=>m.visible),[true,true,true,false,false,false])
  index.apply('build',1)
  assert.ok(pieces.every(m=>m.visible))
  index.apply('explode',1)
  assert.ok(pieces[3].position.y>pieces[1].position.y)
  index.apply('explode',1,[2,4])
  assert.equal(pieces[2].visible,false)
  assert.equal(pieces[4].visible,false)
  index.apply('whole',1)
  assert.deepEqual(pieces.map(m=>m.position),poses)
  assert.equal(hidden.visible,false)
  assert.equal(stageFor('Roof_WaterTank_01',5,4),4)
})

test('dusk, wet weather and seasons affect sun, sky, shadows and lamps',()=>{
  const at=(hour,weather='Clear')=>siteLight({...defaultSite,hour,weather})
  assert.ok(at(12).sun>at(0).sun)
  assert.ok(at(12).lamps<at(0).lamps)
  assert.ok(at(9).position[0]>0 && at(15).position[0]<0)
  assert.ok(at(12,'Rain').range<at(12).range)
  assert.ok(at(12,'Summer').position[1]>at(12,'Winter').position[1])
})

const piece={id:'item',assetId:'sofa',floorId:'g',roomId:'r',position:[2,0,-2],size:[1.4,1,.6],rotation:0,replaces:['fallback']}
const app={models:[piece],bindings:{},furniture:[{id:'fallback',size:[1,1,1],position:[2,.5,-2],rotation:0}]}
const rect={x:0,y:0,w:5000,h:5000}
const room={id:'r',floorId:'g',rectMm:rect,supportedRegionsMm:[rect]}
test('furniture moves carry the fallback, validate doors, feet and occupied space, and leave source intact',()=>{
  const check=(x,z,extra=[])=>{
    const moved={...piece,position:[x,0,z],rotation:Math.PI/2}
    const next=changePiece({...app,models:[piece,...extra]},moved)
    assert.equal(next.furniture[0].position[0],x)
    return placementIssue(next,moved,room,{openings:[{floorId:'g',orient:'h',kind:'door',operation:'door-leaf-unmodelled',apertureMm:{x:1000,y:0,w:900,d:100}}]},[4,0,-3])
  }
  assert.equal(check(2,-3),'')
  assert.match(check(4,-3),/standing/)
  assert.match(check(1.5,-1),/doorway/)
  assert.match(check(5,-2),/wall/)
  assert.match(check(2,-2),/^$/)
  assert.match(check(2,-2,[{...piece,id:'other'}]),/occupied/)
  assert.equal(swapModel(piece,'user-sofa').assetId,'user-sofa')
  assert.equal(swapModel(piece,'fan'),piece)
  assert.equal(app.furniture[0].position[0],2)
})
test('surface changes address a single room and role',()=>{
  const preview=changeSurface(app,room,'wall',{color:'#aaa',rough:.6})
  assert.equal(preview.bindings['["g","r","wall"]'].color,'#aaa')
  assert.deepEqual(app.bindings,{})
})
