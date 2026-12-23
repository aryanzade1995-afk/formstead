import { Box3, CylinderGeometry, Matrix4, Mesh, MeshStandardMaterial, SphereGeometry, type Object3D } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** All dimensions are in metres. Merge both faces into one moving mesh. */
export function addDoorKnobs(root: Object3D, box: Box3, horizontal: boolean, hinge: 'a' | 'b', doorId: string, sliding = false) {
  const along = horizontal ? 0 : 2
  const normal = horizontal ? 2 : 0
  const lo = box.min.toArray(), hi = box.max.toArray()
  // Plan Y maps to negative world Z. Match the pivot in navigation.ts.
  const latchAtMax = sliding ? !horizontal : (hinge === 'a') === horizontal
  const inset = Math.min(sliding ? .019 : .075, (hi[along] - lo[along]) / 3)
  const latch = latchAtMax ? hi[along] - inset : lo[along] + inset
  const height = Math.min(hi[1] - .18, lo[1] + 1)
  const parts: (CylinderGeometry | SphereGeometry)[] = []
  for (const sign of [-1, 1]) {
    const surface = sign < 0 ? lo[normal] : hi[normal]
    function mount(radius: number, length: number, offset: number, rise = 0) {
      const cylinder = new CylinderGeometry(radius, radius, length, 24)
      if (horizontal) cylinder.rotateX(Math.PI / 2)
      else cylinder.rotateZ(Math.PI / 2)
      const position = [0, height + rise, 0]
      position[along] = latch
      position[normal] = surface + sign * offset
      parts.push(cylinder.translate(position[0], position[1], position[2]))
    }
    const grip = sliding ? new CylinderGeometry(.009, .009, .26, 24) : new SphereGeometry(.026, 24, 16)
    const centre = [0, height, 0]
    centre[along] = latch
    centre[normal] = surface + sign * (sliding ? .039 : .048)
    if (sliding) {
      for (const rise of [-.103, .103]) mount(.009, .041, .0195, rise)
    } else {
      mount(.032, .006, .0025)
      mount(.022, .004, .007)
      mount(.011, .025, .020)
    }
    parts.push(grip.translate(centre[0], centre[1], centre[2]))
  }
  const geometry = mergeGeometries(parts, false)!
  parts.forEach(part => part.dispose())
  root.updateWorldMatrix(true, false)
  geometry.applyMatrix4(new Matrix4().copy(root.matrixWorld).invert())
  const knob = new Mesh(geometry, new MeshStandardMaterial({ color: '#a3a7aa', metalness: .65, roughness: .32 }))
  knob.name = `Walkthrough_Knobs_${doorId}`
  knob.userData = { walkthroughDoorId: doorId, doorHardware: true }
  knob.castShadow = knob.receiveShadow = true
  root.add(knob)
  return knob
}
