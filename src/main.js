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
  applyGear,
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
let landT = 0
let strapOn = 0
let nodT = 0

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
let hookCable
let pilotLight
let pilotPhys
let packPhys
let shadow

function currentPlace() {
  return PLACE_ORDER[placeIndex % PLACE_ORDER.length]
}

function refreshTitle() {
  bestEl.textContent = save.bestHeight == null ? 'Best height —' : `Best height ${save.bestHeight.toFixed(0)} m`
  gearLine.textContent = `${save.gear.suit} suit · ${save.gear.visor} visor`
  if (pilotMesh) applyGear(pilotMesh, save.gear)
}

function setMode(next) {
  mode = next
  document.body.dataset.mode = next === 'title' ? 'title' : next === 'crash' ? 'crash' : 'fly'
  titleEl.hidden = next !== 'title'
  scoreEl.hidden = !(next === 'score' || (packed && (next === 'fly' || next === 'canopy' || next === 'score')))
  whiteEl.hidden = next !== 'crash'
}

async function boot() {
  physics = await createPhysics()
  bootEl.hidden = true
  reduceMotion = !!save.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches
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
  landT = 0
  strapOn = 0
  nodT = 0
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
  hookCable = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 1, 6),
    new THREE.MeshStandardMaterial({ color: 0x555550 }),
  )
  hookCable.visible = false
  pilotLight = new THREE.PointLight(0xffe2c4, 2.1, 22)
  shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.1, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 }),
  )
  shadow.rotation.x = -Math.PI / 2
  applyGear(pilotMesh, save.gear)
  scene.add(pilotMesh, packMesh, canopy, plane, hookPlane, hookCable, pilotLight, shadow)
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

function difficulty() {
  return placeState?.spec?.difficulty || 0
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
  if (pilotLight) pilotLight.position.set(pilotBody.x - 1.2, pilotBody.y + 1.6, pilotBody.z - 2.2)
  if (mode === 'land') {
    pilotMesh.rotation.set(-Math.PI / 2 + 0.06, pilotBody.heading, 0)
  } else if (mode === 'hook') {
    pilotMesh.rotation.set(-0.55, pilotBody.heading, 0)
  } else {
    pilotMesh.rotation.set(pilotBody.pitch, pilotBody.heading, -pilotBody.bank + pilotBody.roll)
  }
  if (packed) {
    packMesh.visible = true
    packMesh.userData.body.visible = true
    packMesh.userData.flap.visible = true
    packMesh.userData.strap.visible = true
    if (packMesh.userData.handle) packMesh.userData.handle.visible = true
    packMesh.position.set(pilotBody.x, pilotBody.y + 0.08, pilotBody.z - 0.28)
    packMesh.scale.setScalar(0.92)
    packMesh.rotation.set(pilotBody.pitch, pilotBody.heading, -pilotBody.bank)
  } else {
    packMesh.position.set(packState.x, packState.y, packState.z)
    packMesh.scale.setScalar(catchPhase !== 'none' ? 0.92 : 1.55)
    packMesh.rotation.set(0.15, time * 0.7, 0.08)
  }
  const ground = heightAt(currentPlace(), pilotBody.x, pilotBody.z)
  const agl = Math.max(0.2, pilotBody.y - ground)
  shadow.position.set(pilotBody.x, ground + 0.08, pilotBody.z)
  const s = clamp(1.2 + (40 / agl) * 0.15, 1.1, 8)
  shadow.scale.setScalar(s * (1 + (12 / agl)))
  shadow.material.opacity = clamp(0.45 - agl / 180, 0.08, 0.4)
  canopy.position.copy(pilotMesh.position)
  canopy.rotation.y = pilotBody.heading
  if (mode === 'land') {
    canopy.position.y += 0.25
    canopy.position.z -= 1.4 + landT * 1.8
    updateCanopy(canopy, Math.max(0, 1 - landT * 2.4))
    if (landT > 0.7) canopy.visible = false
  } else if (mode === 'hook') {
    canopy.visible = false
  } else {
    canopy.position.y += 2.4
    updateCanopy(canopy, chute)
  }
  if (mode === 'hook' && hookCable) {
    hookCable.visible = true
    const from = hookPlane.position
    const dx = pilotBody.x - from.x
    const dy = pilotBody.y + 0.3 - from.y
    const dz = pilotBody.z - from.z
    const len = Math.max(0.5, Math.hypot(dx, dy, dz))
    hookCable.scale.set(1, len, 1)
    hookCable.position.set(from.x + dx * 0.5, from.y + dy * 0.5, from.z + dz * 0.5)
    hookCable.lookAt(pilotBody.x, pilotBody.y + 0.3, pilotBody.z)
    hookCable.rotateX(Math.PI / 2)
  } else if (hookCable) hookCable.visible = false
  posePilot(pilotMesh, {
    dive: lastInput?.dive || 0,
    flare: lastInput?.flare || 0,
    bank: pilotBody.bank,
    reach: lastInput?.reach ? 1 : 0,
    speed: pilotBody.speed,
    packed,
    catchPhase,
    running: mode === 'land' || mode === 'hook' ? Math.max(landT, 0.01) : 0,
    lookGround: packed && agl < 80,
    chute,
    strapOn,
    nod: nodT > 0,
  }, time)
  if (!packed) {
    packState.history.unshift({ x: packState.x, y: packState.y, z: packState.z })
    if (packState.history.length > 180) packState.history.pop()
    packMesh.userData.ribbon.visible = true
    updatePackVisual(packMesh, time, packState.history)
  } else {
    packMesh.userData.ribbon.visible = false
    packMesh.userData.light.visible = false
    if (packMesh.userData.glow) packMesh.userData.glow.intensity = 0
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
  const near = dist < 16
  const wait = far ? 0.96 : 1
  const run = near && !lastInput.reach ? 1.026 : near ? 1.006 : 1
  const assist = wait * run
  const cruise = (42.05 + difficulty() * 0.12) * assist
  const sink = 8.85
  const weave = Math.sin(time * (0.55 + difficulty() * 0.12)) * (0.35 + difficulty() * 0.28)
  packState.vel.z = mix(packState.vel.z, cruise, 1 - Math.exp(-1.8 * dt))
  packState.vel.y = mix(packState.vel.y, -sink + (pilotBody.y - 3.1 - packState.y) * 0.28, 1 - Math.exp(-1.5 * dt))
  packState.vel.x = mix(packState.vel.x, (pilotBody.x + 0.35 + weave - packState.x) * 0.55, 1 - Math.exp(-1.2 * dt))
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
  if (spec.packEscape === 'waterfall' && jumpClock > 16 && packState.z > 920 && packState.z < 1080) {
    packState.vel.y -= 8 * dt
    packState.x = mix(packState.x, -22, 0.04)
  } else if (spec.packEscape === 'waterfall' && packState.z >= 1080 && packState.y < pilotBody.y - 7) {
    packState.vel.y += 5 * dt
  }
  if (spec.packEscape === 'roof' && jumpClock > 28 && packState.z > 1280 && packState.z < 1500) {
    packState.y = Math.max(packState.y, 50 - (packState.z - 1280) * 0.18)
    packState.vel.z += 5 * dt
    packState.x = mix(packState.x, 18, 0.04)
  }
  if (spec.packEscape === 'avalanche' && jumpClock > 28 && packState.z > 1100) {
    packState.vel.z += 12 * dt
    packState.x += Math.sin(time * 3) * 2 * dt
    packState.vel.y -= 3 * dt
  }
  if (spec.packEscape === 'hole' && jumpClock > 26 && packState.z > spec.length * 0.52) {
    packState.vel.y -= 10 * dt
    packState.x = mix(packState.x, 0, 0.03)
  }
  if (spec.packEscape === 'lightning' && pilotBody.y > 80) {
    packState.vel.y += 3.5 * dt
  }
  packMesh.visible = !packed
}

function tryCatch() {
  if (packed || catchPhase !== 'none' || jumpClock < 1.4) return
  gloveWorld(pilotMesh, glove)
  const dx = glove.x - packState.x
  const dy = glove.y - packState.y
  const dz = glove.z - packState.z
  const d = Math.hypot(dx, dy, dz)
  const bodyGap = Math.hypot(pilotBody.x - packState.x, pilotBody.y - packState.y, pilotBody.z - packState.z)
  const reach = lastInput.reach ? 2.2 : 0.7
  if (d < reach || (lastInput.reach && bodyGap < 3.35)) {
    catchPhase = 'slow'
    catchT = 0
    slow = 0.22
  }
}

function updateCatch(dt) {
  if (catchPhase === 'none') return
  catchT += dt
  if (catchT >= CATCH_SLOW_S) slow = 1
  if (catchPhase === 'slow' && catchT > 0.12) catchPhase = 'slip'
  if (catchPhase === 'slip' && catchT > 0.32) catchPhase = 'grip'
  if (catchPhase === 'grip' && catchT > CATCH_SLOW_S) catchPhase = 'swing'
  if (catchPhase === 'swing') {
    packState.x = mix(packState.x, pilotBody.x, 0.16)
    packState.y = mix(packState.y, pilotBody.y + 0.08, 0.16)
    packState.z = mix(packState.z, pilotBody.z - 0.28, 0.16)
    if (catchT > 0.92) catchPhase = 'strap'
  }
  if (catchPhase === 'strap') {
    strapOn = Math.min(2, strapOn + dt * 2.4)
    if (strapOn >= 1 && strapOn - dt * 2.4 < 1) audio.click()
    if (strapOn >= 2) {
      catchPhase = 'stow'
      packed = true
      pilotBody.packed = true
      audio.stopMusic()
      audio.click()
      slow = 1
      setMode('score')
    }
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
  landT = 0
  save = recordLanding(save, openHeight)
  refreshTitle()
  setMode('land')
  chute = 1
}

function beginHook() {
  setMode('hook')
  hookPlane.visible = true
  hookPlane.position.set(pilotBody.x + 0.4, pilotBody.y + 8.5, pilotBody.z - 24)
  running = 0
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
      packState.x = pilotBody.x + 0.4
      packState.y = pilotBody.y - 3.4
      packState.z = pilotBody.z + 46
      packState.vel = { x: 0.15, y: -9, z: 40 }
      packState.history = []
      plane.visible = false
      camera.position.set(pilotBody.x, pilotBody.y + 1.45, pilotBody.z - 5.2)
    }
    syncMeshes()
    updateCamera(dt, false)
    return
  }

  jumpClock += dt
  if (plane.visible) {
    plane.position.z += 62 * dt
    plane.position.y += 4 * dt
    if (plane.position.z > pilotBody.z + 40) plane.visible = false
  }
  const ground = heightAt(currentPlace(), pilotBody.x, pilotBody.z)
  const wallGap = currentPlace() === 'canyon' || currentPlace() === 'ice' || currentPlace() === 'fjord'
    ? Math.max(0.6, 30 - Math.abs(pilotBody.x))
    : currentPlace() === 'city'
      ? Math.max(1.2, Math.abs(pilotBody.x) - 18)
      : 80
  const treeGap = currentPlace() === 'sinkhole' || currentPlace() === 'canyon' || currentPlace() === 'fjord'
    ? Math.max(0.8, Math.abs(Math.abs(pilotBody.x) - 22) + 1.4)
    : 80
  const waterGap = currentPlace() === 'fjord' || currentPlace() === 'storm' || currentPlace() === 'sinkhole'
    ? Math.max(0.4, pilotBody.y - (currentPlace() === 'sinkhole' ? 4 : 2.4))
    : 80
  const clearance = Math.min(pilotBody.y - ground, wallGap, treeGap, waterGap)
  const pose = poseFromInput(inputNow, pilotBody)

  if (mode === 'land') {
    landT += dt
    const step = Math.floor(landT * 3.2)
    const phase = (landT * 3.2) % 1
    if (phase < 0.55) pilotBody.z += 3.4 * dt
    pilotBody.y = heightAt(currentPlace(), pilotBody.x, pilotBody.z) + 0.98
    pilotBody.pitch = 0.04
    pilotBody.bank = 0
    pilotBody.vel = { x: 0, y: 0, z: phase < 0.55 ? 3.4 : 0 }
    if (landT > 1.55 || step >= 4) beginHook()
    syncMeshes()
    updateCamera(dt, false)
    return
  }

  if (mode === 'hook') {
    hookPlane.position.z += 40 * dt
    hookPlane.position.y = mix(hookPlane.position.y, pilotBody.y + 6, 0.04)
    pilotBody.z += 18 * dt
    pilotBody.y += 6 * dt
    running = 0
    if (hookPlane.position.z > pilotBody.z + 22) {
      placeIndex = (placeIndex + 1) % PLACE_ORDER.length
      save.lastPlace = placeIndex
      writeSave(save)
      loadPlace(currentPlace(), false)
      audio.unlock()
      setMode('intro')
    }
    syncMeshes()
    updateCamera(dt, false)
    return
  }

  if (chute > 0) {
    chute = Math.min(1, chute + dt / 0.45)
    canopyStep(pilotBody, pose, dt)
  } else {
    integrateFlight(pilotBody, pose, dt, clearance)
    if (packed && currentPlace() === 'fjord') {
      pilotBody.vel.y = Math.min(pilotBody.vel.y, -19.2)
    }
  }

  if (currentPlace() === 'storm' && chute === 0) {
    pilotBody.vel.y += 2.8 * dt
  }

  if (!packed && catchPhase === 'none') {
    chasePack(dt, Math.hypot(pilotBody.x - packState.x, pilotBody.y - packState.y, pilotBody.z - packState.z))
  } else if (!packed && catchPhase !== 'none') {
    gloveWorld(pilotMesh, glove)
    if (catchPhase === 'slip') {
      packState.x = mix(packState.x, glove.x + 0.42, 0.1)
      packState.y = mix(packState.y, glove.y - 0.62, 0.14)
      packState.z = mix(packState.z, glove.z + 0.18, 0.1)
    } else {
      packState.x = mix(packState.x, glove.x, 0.25)
      packState.y = mix(packState.y, glove.y, 0.25)
      packState.z = mix(packState.z, glove.z, 0.25)
    }
  }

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
  if (packed && mode !== 'hook' && mode !== 'land') {
    scoreEl.hidden = false
    scoreEl.textContent = `${Math.max(0, agl).toFixed(0)}`
  } else if (mode === 'land' || mode === 'hook') {
    scoreEl.hidden = true
  }
  nodT = Math.max(0, nodT - dt)
  if (!packed && Math.sin(time * 0.35) > 0.995) nodT = 0.4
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
  const portrait = camera.aspect < 0.85
  const back = (mode === 'land' ? 3.4 : mode === 'canopy' ? 5.4 : packed ? 4.1 : 3.55) + (portrait ? 1.8 : 0)
  const up = mode === 'land' ? 1.45 : 1.15
  const hx = Math.sin(pilotBody.heading)
  const hz = Math.cos(pilotBody.heading)
  const lean = reduceMotion ? 0 : pilotBody.bank * 0.33
  camPos.set(
    pilotBody.x - hx * back + Math.cos(pilotBody.heading) * lean,
    pilotBody.y + up,
    pilotBody.z - hz * back,
  )
  if (camera.position.y < heightAt(currentPlace(), camera.position.x, camera.position.z) + 1.4) {
    camPos.y = heightAt(currentPlace(), pilotBody.x, pilotBody.z) + 2.4
  }
  camera.position.lerp(camPos, 1 - Math.exp(-12 * dt))
  camLook.set(pilotBody.x + hx * 5.2, pilotBody.y - (mode === 'land' ? 0.15 : 0.55), pilotBody.z + hz * 5.2)
  if (!packed && mode === 'fly' && packState.z > pilotBody.z) {
    camLook.x = mix(camLook.x, packState.x, portrait ? 0.48 : 0.34)
    camLook.y = mix(camLook.y, packState.y, portrait ? 0.42 : 0.28)
    camLook.z = mix(camLook.z, packState.z, 0.45)
  }
  if (catchPhase !== 'none' && catchPhase !== 'stow') {
    camera.position.set(pilotBody.x + 2.4, pilotBody.y + 1.45, pilotBody.z - 5.1)
    camLook.set(pilotBody.x + 0.2, pilotBody.y - 0.15, pilotBody.z + 1.4)
  }
  if (mode === 'canopy') {
    camera.position.set(pilotBody.x + 0.6, pilotBody.y + 0.4, pilotBody.z - 7.2)
    camLook.set(pilotBody.x, pilotBody.y + 2.8, pilotBody.z + 0.4)
    camera.lookAt(camLook)
  }
  if (currentPlace() === 'canyon' || currentPlace() === 'fjord' || currentPlace() === 'ice') {
    camera.position.x = clamp(camera.position.x, -16, 16)
  }
  camera.lookAt(camLook)
  const fov = mix(50, 68, clamp((pilotBody.speed - 30) / 50))
  camera.fov = mix(camera.fov, catchPhase !== 'none' && catchPhase !== 'stow' ? 46 : fov, 0.1)
  camera.updateProjectionMatrix()
  if (attract) {
    const side = camera.aspect < 0.85 ? 9.5 : 6
    camera.position.set(pilotBody.x + side, pilotBody.y + 2.4, pilotBody.z - 7)
    camera.lookAt(pilotBody.x + (camera.aspect < 0.85 ? 2.4 : 0), pilotBody.y, pilotBody.z + 6)
  }
  if (mode === 'intro') {
    camera.position.set(plane.position.x + 9.2, plane.position.y + 1.6, plane.position.z - 6.4)
    camera.lookAt(pilotBody.x + 0.4, pilotBody.y - 0.3, packState.z + 2.2)
  }
  if (mode === 'land') {
    const ground = heightAt(currentPlace(), pilotBody.x, pilotBody.z)
    camera.position.set(pilotBody.x + 2.8, ground + 1.85, pilotBody.z - 3.8)
    camera.lookAt(pilotBody.x, ground + 1.15, pilotBody.z + 0.4)
  }
  if (mode === 'hook') {
    camera.position.set(pilotBody.x + 8.2, pilotBody.y + 3.6, pilotBody.z - 9)
    camera.lookAt(
      mix(pilotBody.x, hookPlane.position.x, 0.4),
      mix(pilotBody.y + 1.1, hookPlane.position.y, 0.4),
      mix(pilotBody.z, hookPlane.position.z, 0.45),
    )
  }
}

function frame(now) {
  const raw = Math.min(0.05, (now - last) / 1000)
  last = now
  acc += raw * slow
  let steps = 0
  while (acc >= DT && steps < 8) {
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
  tune: 'pack-v7',
  get mode() { return mode },
  get packed() { return packed },
  get agl() { return pilotBody.y - heightAt(currentPlace(), pilotBody.x, pilotBody.z) },
  get speed() { return pilotBody.speed },
  get place() { return currentPlace() },
  get pack() { return { ...packState, vel: { ...packState.vel }, ticks: window.__PACK_TICKS || 0 } },
  get pilot() { return { ...pilotBody } },
  get cam() { return { x: camera.position.x, y: camera.position.y, z: camera.position.z, fov: camera.fov } },
  get catchPhase() { return catchPhase },
  get chute() { return chute },
  get jumpClock() { return jumpClock },
  start: startJump,
  setPlace(i) { placeIndex = i },
}

boot().catch((err) => {
  bootEl.textContent = String(err)
  console.error(err)
})
