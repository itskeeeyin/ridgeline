import * as THREE from 'three'
import { AudioBus } from './audio.js'
import { CATCH_SLOW_S, DT, PLACES, RETRY_MS } from './constants.js'
import { canopyStep, integrateFlight, poseFromInput } from './flight.js'
import { Input } from './input.js'
import { clamp, mix } from './math.js'
import {
  gloveWorld,
  makeCanopy,
  makeHookPlane,
  makePack,
  makePilot,
  makePlane,
  posePilot,
  updateCanopy,
  updatePackVisual,
} from './models.js'
import { createPhysics } from './physics.js'
import { PLACE_ORDER, buildPlace, heightAt, spawnFor, updatePlace } from './places.js'
import { loadSave, recordLanding, writeSave } from './save.js'

const canvas = document.getElementById('view')
const titleEl = document.getElementById('title')
const scoreEl = document.getElementById('score')
const whiteEl = document.getElementById('white')
const bootEl = document.getElementById('boot')
const bestEl = document.getElementById('best')
const gearLine = document.getElementById('gearline')

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
renderer.setSize(innerWidth, innerHeight)
renderer.shadowMap.enabled = true
renderer.outputColorSpace = THREE.SRGBColorSpace

const scene = new THREE.Scene()
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.12, 6000)
const input = new Input()
const audio = new AudioBus()
const glove = new THREE.Vector3()
const camPos = new THREE.Vector3()
const camLook = new THREE.Vector3()

let physics
let save = loadSave()
let placeIndex = 0
let placeState = null
let mode = 'title'
let time = 0
let acc = 0
let last = performance.now()
let slow = 1
let jumpClock = 0
let openHeight = null
let packed = false
let chute = 0
let catchPhase = 'none'
let catchT = 0
let running = 0
let crashAt = 0
let introT = 0
let reduceMotion = false

const pilotBody = {
  x: 0, y: 200, z: 40,
  vel: { x: 0, y: -8, z: 42 },
  heading: 0, bank: 0, pitch: -0.3, roll: 0,
  speed: 42, energy: 80, packed: false,
}
const packState = {
  x: 0, y: 202, z: 52,
  vel: { x: 0, y: -6, z: 38 },
  ride: null,
  history: [],
}

let pilotMesh
let packMesh
let canopy
let plane
let hookPlane
let pilotPhys
let packPhys
let shadow

function currentPlace() {
  return PLACE_ORDER[placeIndex % PLACE_ORDER.length]
}

function refreshTitle() {
  bestEl.textContent = save.bestHeight == null ? 'Best height —' : `Best height ${save.bestHeight.toFixed(0)} m`
  gearLine.textContent = `${save.gear.suit} suit · ${save.gear.visor} visor`
}

function setMode(next) {
  mode = next
  document.body.dataset.mode = next === 'title' ? 'title' : next === 'crash' ? 'crash' : 'fly'
  titleEl.hidden = next !== 'title'
  scoreEl.hidden = !(next === 'score' || (packed && (next === 'fly' || next === 'canopy')))
  whiteEl.hidden = next !== 'crash'
}

async function boot() {
  physics = await createPhysics()
  bootEl.hidden = true
  refreshTitle()
  await loadPlace(currentPlace(), true)
  setMode('title')
  requestAnimationFrame(frame)
}

async function loadPlace(id, attract) {
  if (placeState) {
    scene.remove(placeState.group)
    physics.clearWorld()
    scene.clear()
  }
  placeState = buildPlace(id, scene, physics)
  const spawn = spawnFor(id)
  resetActors(spawn, attract)
  addActors()
}

function resetActors(spawn, attract) {
  packed = false
  chute = 0
  catchPhase = 'none'
  catchT = 0
  running = 0
  openHeight = null
  jumpClock = 0
  introT = 0
  slow = 1
  Object.assign(pilotBody, {
    x: spawn.pilot.x,
    y: spawn.pilot.y,
    z: spawn.pilot.z,
    vel: { x: 0, y: attract ? -2 : -8, z: attract ? 36 : 58 },
    heading: 0,
    bank: 0,
    pitch: -0.25,
    roll: 0,
    speed: 46,
    energy: 80,
    packed: false,
  })
  Object.assign(packState, {
    x: spawn.pack.x,
    y: spawn.pack.y,
    z: spawn.pack.z,
    vel: { x: 0.2, y: -8, z: 46 },
    ride: null,
    history: [],
  })
}

function addActors() {
  pilotMesh = makePilot(false)
  packMesh = makePack()
  canopy = makeCanopy()
  plane = makePlane()
  hookPlane = makeHookPlane()
  hookPlane.visible = false
  shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.1, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 }),
  )
  shadow.rotation.x = -Math.PI / 2
  scene.add(pilotMesh, packMesh, canopy, plane, hookPlane, shadow)
  const spawn = spawnFor(currentPlace())
  plane.position.set(spawn.plane.x, spawn.plane.y, spawn.plane.z)
  pilotPhys = physics.addCapsule(0.45, 0.28, pilotBody.x, pilotBody.y, pilotBody.z)
  packPhys = physics.addSphere(0.22, packState.x, packState.y, packState.z)
}

function startJump() {
  audio.unlock()
  setMode('intro')
  introT = 0
  loadPlace(currentPlace(), false)
}

function crash() {
  if (mode === 'crash') return
  setMode('crash')
  crashAt = performance.now()
  setTimeout(() => {
    loadPlace(currentPlace(), false)
    setMode('intro')
    introT = 0
  }, RETRY_MS)
}

function syncMeshes() {
  pilotMesh.position.set(pilotBody.x, pilotBody.y, pilotBody.z)
  pilotMesh.rotation.set(pilotBody.pitch, pilotBody.heading, -pilotBody.bank + pilotBody.roll)
  if (packed) {
    packMesh.visible = true
    packMesh.position.set(pilotBody.x, pilotBody.y + 0.08, pilotBody.z - 0.28)
    packMesh.scale.setScalar(1.05)
    packMesh.rotation.set(pilotBody.pitch, pilotBody.heading, -pilotBody.bank)
  } else {
    packMesh.position.set(packState.x, packState.y, packState.z)
    packMesh.scale.setScalar(1.55)
    packMesh.rotation.x += 0.04
    packMesh.rotation.z += 0.03
  }
  const ground = heightAt(currentPlace(), pilotBody.x, pilotBody.z)
  const agl = Math.max(0.2, pilotBody.y - ground)
  shadow.position.set(pilotBody.x, ground + 0.08, pilotBody.z)
  const s = clamp(1.2 + (40 / agl) * 0.15, 1.1, 8)
  shadow.scale.setScalar(s * (1 + (12 / agl)))
  shadow.material.opacity = clamp(0.45 - agl / 180, 0.08, 0.4)
  canopy.position.copy(pilotMesh.position)
  canopy.position.y += 2.4
  canopy.rotation.y = pilotBody.heading
  updateCanopy(canopy, chute)
  posePilot(pilotMesh, {
    dive: lastInput?.dive || 0,
    flare: lastInput?.flare || 0,
    bank: pilotBody.bank,
    reach: lastInput?.reach ? 1 : 0,
    speed: pilotBody.speed,
    packed,
    catchPhase,
    running,
    lookGround: packed && agl < 80,
  }, time)
  if (!packed) {
    packState.history.unshift({ x: packState.x, y: packState.y, z: packState.z })
    if (packState.history.length > 60) packState.history.pop()
    packMesh.userData.ribbon.visible = true
    updatePackVisual(packMesh, time, packState.history)
  } else {
    packMesh.userData.ribbon.visible = false
    packMesh.userData.light.visible = false
  }
}

let lastInput = { dive: 0, flare: 0, bank: 0, reach: false, roll: false, chute: false }

function chasePack(dt, dist) {
  window.__PACK_TICKS = (window.__PACK_TICKS || 0) + 1
  const spec = placeState.spec
  if (packState.ride) {
    packState.x = packState.ride.position.x
    packState.y = packState.ride.position.y + 3.6
    packState.z = packState.ride.position.z + 4
    packState.vel.z = 18
    return
  }
  const far = dist > 55
  const near = dist < 18
  const wait = far ? 0.97 : 1
  const run = near ? 1.03 : 1
  const assist = wait * run
  const cruise = 41.2 * assist
  const sink = 8.85
  packState.vel.z = mix(packState.vel.z, cruise, 1 - Math.exp(-1.8 * dt))
  packState.vel.y = mix(packState.vel.y, -sink + (pilotBody.y - 3.1 - packState.y) * 0.22, 1 - Math.exp(-1.5 * dt))
  packState.vel.x = mix(packState.vel.x, (pilotBody.x + 0.35 - packState.x) * 0.45, 1 - Math.exp(-1.2 * dt))
  const floor = heightAt(currentPlace(), packState.x, packState.z) + 1.2
  packState.x += packState.vel.x * dt
  packState.y += packState.vel.y * dt
  packState.z += packState.vel.z * dt
  if (packState.y > pilotBody.y + 14) packState.vel.y -= 3.2 * dt
  if (packState.y < pilotBody.y - 16) packState.vel.y += 2.4 * dt
  if (packState.y < floor) {
    packState.y = floor
    packState.vel.y *= -0.18
    packState.vel.x *= 0.8
    packState.vel.z *= 0.86
    if (spec.packEscape === 'train' && jumpClock > 22 && packState.z > 820 && packState.z < 1400) {
      packState.ride = placeState.group.userData.train
    }
  }
  if (spec.packEscape === 'waterfall' && packState.z > 940 && packState.z < 1040) {
    packState.vel.y -= 12 * dt
    packState.x = mix(packState.x, -78, 0.04)
  }
  if (spec.packEscape === 'roof' && packState.z > 1360 && packState.z < 1480) {
    packState.y = Math.max(packState.y, 50 - (packState.z - 1360) * 0.2)
    packState.vel.z += 4 * dt
  }
  if (spec.packEscape === 'avalanche' && packState.z > 1200) {
    packState.vel.z += 10 * dt
    packState.x += Math.sin(time * 3) * 2 * dt
  }
  if (spec.packEscape === 'hole' && packState.z > spec.length * 0.55) {
    packState.vel.y -= 8 * dt
  }
  if (spec.packEscape === 'lightning') {
    packMesh.visible = placeState.flash > 0.5 || dist < 22
  } else packMesh.visible = !packed
}

function tryCatch() {
  if (packed || catchPhase !== 'none') return
  gloveWorld(pilotMesh, glove)
  const dx = glove.x - packState.x
  const dy = glove.y - packState.y
  const dz = glove.z - packState.z
  const d = Math.hypot(dx, dy, dz)
  const bodyGap = Math.hypot(pilotBody.x - packState.x, pilotBody.y - packState.y, pilotBody.z - packState.z)
  const reach = lastInput.reach ? 1.7 : 0.55
  if (d < reach || (lastInput.reach && bodyGap < 3.6)) {
    catchPhase = 'slow'
    catchT = 0
    slow = 0.22
  }
}

function updateCatch(dt) {
  if (catchPhase === 'none') return
  catchT += dt / Math.max(slow, 0.05)
  if (catchPhase === 'slow' && catchT > 0.12) catchPhase = 'slip'
  if (catchPhase === 'slip' && catchT > 0.28) catchPhase = 'grip'
  if (catchPhase === 'grip' && catchT > CATCH_SLOW_S) {
    catchPhase = 'stow'
    packed = true
    pilotBody.packed = true
    packMesh.visible = false
    audio.stopMusic()
    audio.click()
    slow = 1
    setMode('score')
  }
  if (catchPhase === 'stow') {
    packMesh.visible = false
  }
}

function openChute() {
  if (!packed || chute > 0) return
  const ground = heightAt(currentPlace(), pilotBody.x, pilotBody.z)
  openHeight = Math.max(0, pilotBody.y - ground)
  chute = 0.02
  audio.canopyChord()
  setMode('canopy')
}

function land() {
  running = 1
  save = recordLanding(save, openHeight)
  refreshTitle()
  setMode('hook')
  hookPlane.visible = true
  hookPlane.position.set(pilotBody.x, pilotBody.y + 8, pilotBody.z - 30)
}

function step(dt) {
  time += dt
  const inputNow = input.sample()
  lastInput = inputNow
  updatePlace(placeState, dt, time, packState)

  if (mode === 'title') {
    introT += dt
    plane.position.z += 22 * dt
    packState.z += 18 * dt
    packState.y -= 3 * dt
    pilotBody.z += 20 * dt
    if (plane.position.z > 400) {
      const spawn = spawnFor(currentPlace())
      plane.position.set(spawn.plane.x, spawn.plane.y, spawn.plane.z)
      packState.z = spawn.pack.z
      packState.y = spawn.pack.y
      pilotBody.z = spawn.pilot.z
      pilotBody.y = spawn.pilot.y
    }
    syncMeshes()
    updateCamera(dt, true)
    return
  }

  if (mode === 'crash') return

  if (mode === 'intro') {
    introT += dt
    plane.position.z += 36 * dt
    plane.position.y -= 1.2 * dt
    if (introT < 1.1) {
      packState.z = plane.position.z + 2
      packState.y = plane.position.y - 1.2
      packState.x = plane.position.x + 1.6
      pilotBody.x = plane.position.x + 2.3
      pilotBody.y = plane.position.y - 0.8
      pilotBody.z = plane.position.z + 1.4
    } else if (introT < 1.6) {
      packState.x += 2.4 * dt
      packState.y -= 7 * dt
      packState.z += 32 * dt
      pilotBody.x += 1.6 * dt
      pilotBody.y -= 4 * dt
      pilotBody.z += 28 * dt
      lastInput.reach = true
    } else {
      setMode('fly')
      pilotBody.vel = { x: 0.2, y: -10, z: 52 }
      packState.vel = { x: 0.15, y: -9, z: 50 }
      plane.visible = false
    }
    syncMeshes()
    updateCamera(dt, false)
    return
  }

  jumpClock += dt
  if (plane.visible) {
    plane.position.z += 62 * dt
    plane.position.y += 4 * dt
    if (plane.position.z > pilotBody.z + 90) plane.visible = false
  }
  const ground = heightAt(currentPlace(), pilotBody.x, pilotBody.z)
  const wallGap = currentPlace() === 'canyon' || currentPlace() === 'ice' || currentPlace() === 'fjord'
    ? Math.max(0.6, 30 - Math.abs(pilotBody.x))
    : 80
  const clearance = Math.min(pilotBody.y - ground, wallGap)
  const pose = poseFromInput(inputNow, pilotBody)

  if (mode === 'hook') {
    hookPlane.position.z += 40 * dt
    hookPlane.position.y = mix(hookPlane.position.y, pilotBody.y + 6, 0.04)
    pilotBody.z += 18 * dt
    pilotBody.y += 6 * dt
    running = 0
    if (hookPlane.position.z > pilotBody.z + 8) {
      placeIndex = (placeIndex + 1) % PLACE_ORDER.length
      save.lastPlace = placeIndex
      writeSave(save)
      loadPlace(currentPlace(), false)
      setMode('intro')
    }
    syncMeshes()
    updateCamera(dt, false)
    return
  }

  if (chute > 0) {
    chute = Math.min(1, chute + dt / 0.45)
    canopyStep(pilotBody, pose, dt)
  } else if (catchPhase === 'none' || catchPhase === 'stow' || packed) {
    integrateFlight(pilotBody, pose, dt, clearance)
  }

  if (!packed) chasePack(dt, Math.hypot(pilotBody.x - packState.x, pilotBody.y - packState.y, pilotBody.z - packState.z))

  pilotBody.x += pilotBody.vel.x * dt
  pilotBody.y += pilotBody.vel.y * dt
  pilotBody.z += pilotBody.vel.z * dt

  physics.writePose(pilotPhys, pilotBody.x, pilotBody.y, pilotBody.z, yawQuat(pilotBody.heading))
  physics.writeVel(pilotPhys, 0, 0, 0)
  if (!packed && !packState.ride) {
    physics.writePose(packPhys, packState.x, packState.y, packState.z, { x: 0, y: 0, z: 0, w: 1 })
    physics.writeVel(packPhys, 0, 0, 0)
  }
  physics.step(DT)
  const pr = physics.read(pilotPhys)
  if (Math.hypot(pr.x - pilotBody.x, pr.y - pilotBody.y, pr.z - pilotBody.z) > 0.28) {
    pilotBody.x = pr.x
    pilotBody.y = pr.y
    pilotBody.z = pr.z
    pilotBody.speed *= 0.7
    pilotBody.vel.x *= 0.45
    pilotBody.vel.y *= 0.45
    pilotBody.vel.z *= 0.45
  }

  tryCatch()
  updateCatch(dt)
  if (inputNow.chute) openChute()

  const agl = pilotBody.y - heightAt(currentPlace(), pilotBody.x, pilotBody.z)
  if (packed) {
    scoreEl.hidden = false
    scoreEl.textContent = `${Math.max(0, agl).toFixed(0)}`
  }
  audio.setFlight(pilotBody.speed, agl, packed ? null : Math.hypot(pilotBody.x - packState.x, pilotBody.y - packState.y, pilotBody.z - packState.z), agl < 40)

  if (mode !== 'intro' && (agl < (chute > 0.8 ? 1.3 : 1.6) || pilotBody.y < heightAt(currentPlace(), pilotBody.x, pilotBody.z) + 0.6)) {
    if (chute > 0.85 && packed) land()
    else crash()
  }
  if (pilotBody.z > placeState.spec.length + 40) crash()

  syncMeshes()
  updateCamera(dt, false)
}

function yawQuat(heading) {
  const h = heading * 0.5
  return { x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) }
}

function updateCamera(dt, attract) {
  const back = 5.4
  const up = 1.35
  const hx = Math.sin(pilotBody.heading)
  const hz = Math.cos(pilotBody.heading)
  const lean = reduceMotion ? 0 : pilotBody.bank * 0.33
  camPos.set(
    pilotBody.x - hx * back + Math.cos(pilotBody.heading) * lean,
    pilotBody.y + up,
    pilotBody.z - hz * back,
  )
  camera.position.lerp(camPos, 1 - Math.exp(-12 * dt))
  camLook.set(pilotBody.x + hx * 10, pilotBody.y - 1.4, pilotBody.z + hz * 10)
  if (!packed && mode === 'fly' && packState.z > pilotBody.z) {
    camLook.x = mix(camLook.x, packState.x, 0.22)
    camLook.y = mix(camLook.y, packState.y, 0.18)
    camLook.z = Math.max(camLook.z, packState.z)
  }
  camera.lookAt(camLook)
  const fov = mix(55, 80, clamp((pilotBody.speed - 30) / 50))
  camera.fov = mix(camera.fov, fov, 0.08)
  camera.updateProjectionMatrix()
  if (attract) {
    camera.position.set(pilotBody.x + 6, pilotBody.y + 2.4, pilotBody.z - 7)
    camera.lookAt(pilotBody.x, pilotBody.y, pilotBody.z + 6)
  }
  if (mode === 'intro') {
    camera.position.set(plane.position.x + 9.2, plane.position.y + 1.6, plane.position.z - 6.4)
    camera.lookAt(pilotBody.x + 0.4, pilotBody.y - 0.3, packState.z + 2.2)
  }
}

function frame(now) {
  const raw = Math.min(0.05, (now - last) / 1000)
  last = now
  acc += raw * slow
  let steps = 0
  while (acc >= DT && steps < 4) {
    step(DT)
    acc -= DT
    steps++
  }
  renderer.render(scene, camera)
  requestAnimationFrame(frame)
}

window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(innerWidth, innerHeight)
})

document.getElementById('play').addEventListener('click', () => startJump())
document.getElementById('gear').addEventListener('click', () => {
  const unlocked = save.gear.unlocked
  const i = unlocked.indexOf(save.gear.suit)
  save.gear.suit = unlocked[(i + 1) % unlocked.length]
  writeSave(save)
  refreshTitle()
})
window.addEventListener('keydown', (e) => {
  if (mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) startJump()
  if (e.code === 'KeyM') audio.setMuted(!audio.muted)
  if (e.code === 'KeyR' && mode !== 'title') {
    loadPlace(currentPlace(), false)
    setMode('intro')
  }
})

window.__RIDGELINE = {
  tune: 'pack-v5',
  get mode() { return mode },
  get packed() { return packed },
  get agl() { return pilotBody.y - heightAt(currentPlace(), pilotBody.x, pilotBody.z) },
  get speed() { return pilotBody.speed },
  get place() { return currentPlace() },
  get pack() { return { ...packState, vel: { ...packState.vel }, ticks: window.__PACK_TICKS || 0 } },
  get pilot() { return { ...pilotBody } },
  get cam() { return { x: camera.position.x, y: camera.position.y, z: camera.position.z, fov: camera.fov } },
  start: startJump,
}

boot().catch((err) => {
  bootEl.textContent = String(err)
  console.error(err)
})
