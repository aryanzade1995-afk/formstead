import { walkthroughLocation } from '@/lib/walkthrough/location.ts'
import type {CurtainMotion,CurtainTarget} from '@/lib/curtains/motion.ts'
/* eslint-disable react/immutability -- This imperative R3F bridge owns camera, canvas and loaded Three object transforms; no React data props are mutated. */
import { useEffect, useLayoutEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Matrix4, Quaternion, Vector3, type Group, type Object3D, type PerspectiveCamera } from 'three'
import type { HouseWalkingSimulation } from '@/lib/walkthrough/navigation.ts'
import { DEFAULT_LOOK_SPEED, walkthroughLook } from '@/lib/walkthrough/look.ts'

export type WalkingControls = { visit:(id:string, cinematic?:boolean)=>boolean; free:()=>void; stopShot:()=>void; edit: () => void; enter: () => void; enterDrag: () => void; exit: () => void;
  move: (direction: 'forward' | 'back' | 'left' | 'right', pressed: boolean) => void; interact: () => void; curtain:()=>void }
export type WalkingHud = { room: string; roomId?: string; floor: number; door: { id: string; open: boolean; blocked?: boolean } | null; blocked: string | null;
  feet: [number, number, number]; grounded: boolean; look: [number, number]; curtain?:CurtainTarget|null }
type Orbit = { enabled: boolean; target: Vector3; update: () => void }

/** One R3F camera and one Rapier world. The orbit viewer and its loaded geometry
 * survive mode changes. Only active walking drives continuous frames.
 */
export function FirstPersonController({ simulation, model, curtains, onControls, onActive, onHud, onError, onEditing, eyeHeight = 1.5, lookSpeed = DEFAULT_LOOK_SPEED }: {
  curtains?:CurtainMotion; onEditing: (editing:boolean)=>void; eyeHeight?: number;
  simulation: HouseWalkingSimulation; model: Group; onControls: (controls: WalkingControls | null) => void;
  onActive: (active: boolean, mode?: 'locked' | 'drag') => void; onHud: (hud: WalkingHud) => void; onError: (message: string) => void; lookSpeed?: number
}) {
  const { camera, gl, invalidate, get } = useThree(), keys = useRef(new Set<string>())
  const active = useRef(false), yaw = useRef(simulation.spawn.yaw), pitch = useRef(0), clock = useRef(0), callbacks = useRef({ onActive, onHud, onError })
  const inputMode = useRef<'locked' | 'drag' | 'edit' | null>(null), dragging = useRef(false)
  const shot = useRef<{yaw:number;time:number}|null>(null)
  const speed = useRef(lookSpeed), buttonKeys = useRef(new Set<string>())
  useLayoutEffect(() => { speed.current = lookSpeed }, [lookSpeed])
  useLayoutEffect(() => { callbacks.current = { onActive, onHud, onError } }, [onActive, onHud, onError])
  const saved = useRef<{ position: Vector3; quaternion: Quaternion; near: number; far: number; fov: number; target?: Vector3 } | null>(null)
  const doorMeshes = useRef(new Map<string, { id: string; mesh: Object3D; originalWorld: Matrix4; originalLocal: Matrix4; centre: Vector3; progress: number }>())
  const previousHud=useRef<WalkingHud|null>(null)
  const direction = useRef(new Vector3()), translation = useRef(new Matrix4()), rotation = useRef(new Matrix4()), delta = useRef(new Matrix4()), parentInverse = useRef(new Matrix4())
  useEffect(() => {
    model.updateMatrixWorld(true)
    const found = doorMeshes.current
    for (const id of simulation.doors.keys()) model.traverse(mesh => {
      if (mesh.userData.walkthroughDoorId === id || mesh.userData.partIds?.includes(`${id}:leaf`)) {
        mesh.updateMatrixWorld(true)
        const centre = simulation.doors.get(id)!.centre
        found.set(mesh.uuid, { id, mesh, originalWorld: mesh.matrixWorld.clone(), originalLocal: mesh.matrix.clone(), centre: new Vector3(centre.x, centre.y, centre.z), progress: NaN })
      }
    })
    return () => { for (const item of found.values()) { item.mesh.matrix.copy(item.originalLocal); item.mesh.matrixAutoUpdate = true; item.mesh.matrix.decompose(item.mesh.position, item.mesh.quaternion, item.mesh.scale); item.mesh.visible = true } found.clear() }
  }, [model, simulation])
  const syncDoors = () => {
    for (const item of doorMeshes.current.values()) {
      const id = item.id, door = simulation.doors.get(id)!
      if (item.progress === door.progress) continue
      item.progress = door.progress
      gl.shadowMap.needsUpdate = true
      const pose = simulation.getDoorPose(id)!
      rotation.current.makeRotationY(pose.angle)
      // The source leaf vertices are already global. Conjugate the world-space
      // operation through its actual GLB parent; never assume identity roots.
      delta.current.makeTranslation(pose.centre.x, pose.centre.y, pose.centre.z).multiply(rotation.current)
      translation.current.makeTranslation(-item.centre.x, -item.centre.y, -item.centre.z); delta.current.multiply(translation.current)
      parentInverse.current.copy(item.mesh.parent?.matrixWorld ?? new Matrix4()).invert()
      item.mesh.matrixAutoUpdate = false; item.mesh.matrix.copy(parentInverse.current).multiply(delta.current).multiply(item.originalWorld)
      item.mesh.matrixWorldNeedsUpdate = true; item.mesh.visible = pose.visible
    }
  }
  useEffect(() => {
    const canvas = gl.domElement, doc = canvas.ownerDocument, view = doc.defaultView!, perspective = camera as PerspectiveCamera
    canvas.tabIndex = 0
    let requestEpoch = 0, previousCursor = canvas.style.cursor
    const release = () => {
      requestEpoch++
      if (!active.current) return
      active.current = false; keys.current.clear(); buttonKeys.current.clear(); simulation.pause(); canvas.style.cursor = previousCursor
      shot.current=null; onEditing(false); inputMode.current = null; dragging.current = false
      const orbit = get().controls as unknown as Orbit | null, previous = saved.current
      if (previous) { camera.position.copy(previous.position); camera.quaternion.copy(previous.quaternion); perspective.near = previous.near; perspective.far = previous.far; perspective.fov = previous.fov; perspective.updateProjectionMatrix(); if (previous.target && orbit) orbit.target.copy(previous.target) }
      if (orbit) { orbit.enabled = true; orbit.update() }
      saved.current = null; callbacks.current.onActive(false); invalidate()
    }
    const start = (mode: 'locked' | 'drag') => {
      const orbit = get().controls as unknown as Orbit | null
      if (!saved.current) saved.current = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), near: perspective.near, far: perspective.far, fov: perspective.fov, target: orbit?.target.clone() }
      if (orbit) orbit.enabled = false
      if (!active.current) { previousCursor = canvas.style.cursor; keys.current.clear(); buttonKeys.current.clear(); simulation.pause() }
      onEditing(false); active.current = true; inputMode.current = mode; canvas.style.cursor = 'none'
      perspective.near = .025; perspective.far = 160; perspective.fov = 72; perspective.updateProjectionMatrix()
      camera.position.set(simulation.eye.x, simulation.eye.y, simulation.eye.z); camera.rotation.order = 'YXZ'; camera.rotation.set(pitch.current, yaw.current, 0)
      callbacks.current.onActive(true, mode); invalidate()
    }
    const lockChange = () => { if (doc.pointerLockElement === canvas) { if (active.current && inputMode.current === 'locked') start('locked'); else doc.exitPointerLock() }; if (doc.pointerLockElement !== canvas && inputMode.current === 'locked') release() }
    const enter = () => {
      start('locked')
      const epoch = ++requestEpoch
      // Called synchronously from the user's button/keyboard gesture.
      const denied = (error: unknown) => {
        if (epoch !== requestEpoch || !active.current || inputMode.current !== 'locked') return
        console.warn('[walkthrough] Mouse capture request rejected', error instanceof Error ? `${error.name}: ${error.message}` : String(error), { focused: doc.hasFocus(), visibility: doc.visibilityState })
        start('drag'); callbacks.current.onError('Mouse capture is unavailable here. Drag to look; Escape returns to the page.')
      }
      try { canvas.focus({ preventScroll: true }); if (!canvas.requestPointerLock) { denied(new Error('Pointer lock unavailable')); return }; const request = canvas.requestPointerLock(); request?.catch(denied) } catch (error) { denied(error) }
    }
    const exit = () => { release(); if (doc.pointerLockElement === canvas) doc.exitPointerLock() }
    const enterDrag = () => { canvas.focus({ preventScroll: true }); start('drag') }
    const stopShot = () => { shot.current=null }
    const free = () => {
      if(!active.current)return
      stopShot()
      inputMode.current='drag'; dragging.current=false
      canvas.style.cursor='grab'
      if(doc.pointerLockElement===canvas)doc.exitPointerLock()
      onEditing(false);callbacks.current.onActive(true,'drag')
    }
    const visit = (id:string,cinematic=false) => {
      if(!active.current) return false
      const target=simulation.visitRoom(id)
      if(!target)return false
      free()
      keys.current.clear();buttonKeys.current.clear()
      yaw.current=target.yaw;pitch.current=-.12
      if(cinematic)shot.current={yaw:target.yaw,time:0}
      clock.current=1; previousHud.current=null; invalidate()
      return true
    }
    const edit = () => {
      if (!active.current) return
      stopShot();inputMode.current = 'edit'
      dragging.current = false
      canvas.style.cursor = 'grab'
      if (doc.pointerLockElement === canvas) doc.exitPointerLock()
      onEditing(true)
    }
    const mouse = (event: MouseEvent) => { if (!active.current || inputMode.current !== 'locked' && !dragging.current) return;
      [yaw.current, pitch.current] = walkthroughLook(yaw.current, pitch.current, event.movementX, event.movementY, speed.current); invalidate() }
    const mouseDown = (event: MouseEvent) => { if (active.current && inputMode.current !== 'locked' && event.button === 0) dragging.current = true }
    const mouseUp = () => { dragging.current = false }
    const keyDown = (event: KeyboardEvent) => {
      if (!active.current || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.code === 'Escape') { event.preventDefault(); exit(); return }
      if (event.target instanceof HTMLElement && /INPUT|SELECT|TEXTAREA/.test(event.target.tagName) && !['KeyF','KeyW','KeyA','KeyS','KeyD'].includes(event.code)) return
      if (event.code === 'KeyF') {
        event.preventDefault()
        if (event.repeat) return
        if (inputMode.current === 'edit') enter()
        else edit()
        return
      }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE','KeyC'].includes(event.code)) event.preventDefault()
      if (event.code === 'KeyE' && !event.repeat) interact()
      if (event.code === 'KeyC' && !event.repeat) curtain()
      keys.current.add(event.code)
    }
    const keyUp = (event: KeyboardEvent) => keys.current.delete(event.code)
    const blur = () => { keys.current.clear(); buttonKeys.current.clear(); simulation.pause(); exit() }
    const visibility = () => { if (doc.hidden) blur() }
    const lockError = () => { if (active.current && inputMode.current === 'locked') { start('drag'); callbacks.current.onError('Mouse capture is unavailable here. Drag to look; Escape returns to the page.') } }
    const interact = () => { if (!active.current) return; camera.getWorldDirection(direction.current); const door = simulation.targetDoor(camera.position, direction.current); if (door) simulation.toggleDoor(door.id) }
    const curtain=()=>{if(!active.current||!curtains)return;camera.getWorldDirection(direction.current);const target=curtains.target(camera.position,direction.current);if(target){curtains.toggle(target.id);invalidate()}}
    doc.addEventListener('pointerlockchange', lockChange); doc.addEventListener('pointerlockerror', lockError)
    doc.addEventListener('mousemove', mouse); doc.addEventListener('keydown', keyDown); doc.addEventListener('keyup', keyUp)
    canvas.addEventListener('mousedown', mouseDown); doc.addEventListener('mouseup', mouseUp)
    view.addEventListener('blur', blur); doc.addEventListener('visibilitychange', visibility)
    const move = (direction: 'forward' | 'back' | 'left' | 'right', pressed: boolean) => {
      const code = { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD' }[direction]
      if (pressed && active.current) buttonKeys.current.add(code); else buttonKeys.current.delete(code)
    }
    onControls({ visit,free,stopShot,edit, enter, enterDrag, exit, move, interact,curtain })
    return () => {
      onControls(null); doc.removeEventListener('pointerlockchange', lockChange); doc.removeEventListener('pointerlockerror', lockError)
      doc.removeEventListener('mousemove', mouse); doc.removeEventListener('keydown', keyDown); doc.removeEventListener('keyup', keyUp)
      canvas.removeEventListener('mousedown', mouseDown); doc.removeEventListener('mouseup', mouseUp)
      view.removeEventListener('blur', blur); doc.removeEventListener('visibilitychange', visibility)
      if (doc.pointerLockElement === canvas) doc.exitPointerLock(); release()
    }
  }, [camera, gl, get, invalidate, simulation, curtains, onControls, onEditing])
  useFrame((_, elapsed) => {
    if (!active.current) return
    const k = { has: (code: string) => keys.current.has(code) || buttonKeys.current.has(code) }
    const take=shot.current
    if(take){
      take.time+=Math.min(.25,elapsed)
      const t=Math.min(1,take.time/9), ease=t*t*(3-2*t)
      yaw.current=take.yaw+(ease-.5)*1.24
      pitch.current=-.2+.13*ease
      // Ease into the room through the same collision controller used by WASD.
      simulation.advance({forward:take.time<3?.12*Math.sin(Math.PI*take.time/3):0,right:0,yaw:take.yaw},elapsed)
    } else simulation.advance({ forward: Number(k.has('KeyW')) - Number(k.has('KeyS')), right: Number(k.has('KeyD')) - Number(k.has('KeyA')), yaw: yaw.current }, elapsed)
    const eye = simulation.eye
    camera.position.set(eye.x, eye.y + eyeHeight - 1.5, eye.z); camera.rotation.set(pitch.current, yaw.current, 0, 'YXZ')
    syncDoors()
    clock.current += elapsed
    if (clock.current >= .2) {
      clock.current = 0; camera.getWorldDirection(direction.current)
      const location=walkthroughLocation(simulation.metadata,simulation.feet,simulation.floorId)
      const next:WalkingHud={ ...location, door: simulation.targetDoor(camera.position, direction.current),curtain:curtains?.target(camera.position,direction.current), blocked: simulation.blocked,
        feet: [simulation.feet.x, simulation.feet.y, simulation.feet.z], grounded: simulation.grounded, look: [yaw.current, pitch.current] }
      const old=previousHud.current
      if(!old||old.roomId!==next.roomId||old.floor!==next.floor||old.curtain?.id!==next.curtain?.id||old.curtain?.open!==next.curtain?.open||old.door?.id!==next.door?.id||old.door?.open!==next.door?.open||old.door?.blocked!==next.door?.blocked||old.blocked!==next.blocked||old.grounded!==next.grounded||next.feet.some((v,i)=>Math.abs(v-old.feet[i])>.03)||next.look.some((v,i)=>Math.abs(v-old.look[i])>.02)){previousHud.current=next;callbacks.current.onHud(next)}
    }
    // Demand rendering resumes its idle behaviour immediately on Escape/blur.
    invalidate()
  })
  return null
}
