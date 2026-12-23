import { Box3, Mesh, Vector3, type Object3D } from 'three'

export const phases = ['Foundation', 'Structure', 'Walls', 'Roof', 'Services', 'Interiors & landscape']
export function stageFor(name: string, y: number, roof: number) {
  if (/room_life|furniture|parking_car|garden|plant|tree|sofa|chair|cabinet|curtain|landscap/i.test(name)) return 5
  if (/services_layer|tank|pipe|solar|drain|gutter|conduit/i.test(name)) return 4
  if (/foundation|footing|ground|plinth|lawn|terrain|paving|site_base/i.test(name) || y < -.05) return 0
  if (/roof|parapet|terrace/i.test(name) || y >= roof - .18) return 3
  if (/slab|beam|column|structur|stair|floor|pier/i.test(name)) return 1
  return 2
}

// Keep deltas in parent space, even for parts exported with a rotated or scaled parent.
export function indexVilla(root: Object3D, floors: { elevationMm: number; heightMm: number }[]) {
  root.updateWorldMatrix(true, true)
  const roof = Math.max(...floors.map(f => (f.elevationMm + f.heightMm) / 1000))
  const all = new Box3().setFromObject(root), center = all.getCenter(new Vector3())
  const parts: Array<(mode: string, value: number, hidden: number[]) => void> = []
  root.traverse(o => {
    if (!(o instanceof Mesh) || !o.parent) return
    let name = String(o.userData.material_role ?? '')
    for (let p: Object3D | null = o; p && p !== root; p = p.parent) name += ' ' + p.name
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox()
    const point = o.geometry.boundingBox!.getCenter(new Vector3()).applyMatrix4(o.matrixWorld)
    const stage = o.userData.inspectionStage ?? stageFor(name, point.y, roof)
    const level = Math.max(0, floors.filter(f => point.y >= f.elevationMm / 1000 - .22).length - 1)
    const lift = stage === 0 ? 0 : stage === 3 ? floors.length * 1.8 + 1 : level * 1.8 + (stage === 1 ? .3 : 1)
    const delta = new Vector3(0, lift, 0)
    if (stage === 2 || stage === 4) {
      const dx = point.x - center.x, dz = point.z - center.z
      if (stage === 4) delta.x = 3.4
      else if (Math.abs(dx) > Math.abs(dz)) delta.x = Math.sign(dx) * 1.15
      else delta.z = Math.sign(dz) * 1.15
    }
    const inverse = o.parent.matrixWorld.clone().invert()
    const local = delta.applyMatrix4(inverse).sub(new Vector3().applyMatrix4(inverse))
    const pos = o.position.clone(), visible = o.visible
    const threshold = (stage + .85 * Math.min(1, Math.max(0, point.y / Math.max(1, roof)))) / phases.length
    let moved = false
    parts.push((mode, value, hidden) => {
      o.visible = visible && !hidden.includes(stage) && (mode !== 'build' || value >= threshold)
      if (!moved && mode !== "explode") return
      moved = mode === "explode"
      o.position.copy(pos)
      if (mode === 'explode') o.position.addScaledVector(local, value)
      o.updateMatrix()
    })
  })
  return { bounds: all, apply(mode: string, value: number, hidden: number[] = []) { for (const part of parts) part(mode, value, hidden) } }
}
