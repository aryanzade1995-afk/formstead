import test,{mock} from 'node:test'
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import {defaultBrief, SELECTABLE_CHARACTERS} from '../src/lib/model/brief.ts'
import {compile} from '../src/lib/model/canonical.ts'
import {distinctDirectionPlans,generate,livingPattern} from '../src/lib/engine/generate.ts'
import {SITE_FORM_VERSION as formVersion} from '../src/lib/engine/siteForm.ts'
import {buildingShape,buildingShapeDifference} from '../src/lib/engine/buildingShapes.ts'
import {planFingerprint} from '../src/lib/engine/planner/planFingerprint.ts'
import {planDistance} from '../src/lib/engine/planner/planDiversity.ts'
import {generateAlternativeDesign} from '../src/lib/engine/generateAlternativeDesign.ts'
import {stylePreset} from '../src/lib/model/stylePresets.ts'
import {automaticFacadeDesign} from '../src/lib/model/facadeDesign.ts'
import {validate} from '../src/lib/rules/index.ts'
for(const style of SELECTABLE_CHARACTERS)test(style+' four source geometries',()=>{
 const b=defaultBrief()
 b.style.character=style
 const preset=stylePreset(style)
 if(preset)b.facadeDesign={...automaticFacadeDesign(41),accent:preset.accent,materialPalette:preset.materialPalette}
 b.site.plotWidth=18;b.site.plotDepth=24
 const model=compile(b),plans=distinctDirectionPlans(model,4,formVersion)
 assert.equal(plans.length,4)
 const patterns=new Set(plans.map(({plan})=>livingPattern(plan)).filter(Boolean))
 assert.ok(patterns.size>=3,style+' needs more distinct room relationships')
 const ids=new Set(),volumes=new Set()
 plans.forEach(({plan:p,planSeed:seed,massing},i)=>{
  assert.equal(p.model.brief.style.character,style)
  assert.ok(validate(p).hardChecksPass)
  const model3d=generateAlternativeDesign(p,41)
  assert.equal(model3d.facadeGrammar.status,'valid')
  ids.add(model3d.buildingModel.planId)
  volumes.add(JSON.stringify(model3d.massingModel.masses.map(m=>[m.x,m.y,m.width,m.depth,m.height])))
  const replay=generate(model,{seed,massing,formVersion,recipe:p.planRecipe})
  assert.equal(planFingerprint(p).key,planFingerprint(replay).key)
  for(const {plan:q} of plans.slice(0,i)){
   assert.ok(planDistance(p,q)>.1)
   assert.ok(buildingShapeDifference(buildingShape(p),buildingShape(q))>=.12)
  }
 })
 assert.equal(ids.size,4)
 assert.equal(volumes.size,4)
})

test('new starter brief delivers four directions and can pin every design',async()=>{
  registerHooks({ resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) return { url: new URL(`../src/${specifier.slice(2)}`, import.meta.url).href, shortCircuit: true }
    return nextResolve(specifier, context)
  } })
  const storage = new Map()
  globalThis.localStorage = { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: (k) => storage.delete(k) }
  globalThis.window = { localStorage: globalThis.localStorage }
  mock.method(console, 'debug', () => {})
  const { useStudio } = await import('../src/state/studio.ts')

  const start=useStudio.getState()
  const dirs=start.explore()
  assert.equal(dirs.length,4)
  assert.equal(new Set(dirs.map(d=>d.buildingModel.planId)).size,4)
  for (const d of dirs){
    const result=useStudio.getState().pin({seed:d.seed,massing:d.massing,planSeed:d.planSeed})
    assert.equal(result.buildingModel.planId,d.buildingModel.planId)
    assert.deepEqual(result.massingModel.masses,d.massingModel.masses)
  }
})
