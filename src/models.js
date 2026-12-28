import * as THREE from 'three'
import { PURE_RED } from './constants.js'
import { clamp, fbm, mix } from './math.js'

const SUITS = {
  navy: { cloth: 0x16345c, panel: 0xd8d2c4, wing: 0x1a3c68 },
  dusk: { cloth: 0x3a2438, panel: 0xc8b8a4, wing: 0x4a3048 },
  ice: { cloth: 0x2a4a62, panel: 0xd0dce4, wing: 0x3a6080 },
}

export function makePilot(plain = false) {
  const root = new THREE.Group()
  root.name = 'pilot'
  const navy = new THREE.MeshStandardMaterial({ color: 0x1c4a86, roughness: 0.48 })
  const white = new THREE.MeshStandardMaterial({ color: 0xf0eadc, roughness: 0.55 })
  const skin = new THREE.MeshStandardMaterial({ color: 0xc49672, roughness: 0.7 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.38 })
  const visor = new THREE.MeshStandardMaterial({ color: 0xc5d8ea, metalness: 0.95, roughness: 0.08 })
  const boot = new THREE.MeshStandardMaterial({ color: 0x3a2a20, roughness: 0.86 })
  const buckle = new THREE.MeshStandardMaterial({ color: 0x8a8478, metalness: 0.55, roughness: 0.35 })

  const hips = new THREE.Group()
  root.add(hips)
  const spine = new THREE.Group()
  spine.position.set(0, 0.02, 0.02)
  hips.add(spine)

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.46, 5, 10), plain ? skin : navy)
  torso.rotation.x = Math.PI / 2
  torso.position.z = 0.04
  spine.add(torso)

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.22), plain ? skin : navy)
  chest.position.set(0, 0.02, 0.16)
  spine.add(chest)

  const head = new THREE.Group()
  head.position.set(0, 0.1, 0.44)
  spine.add(head)
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), plain ? skin : dark)
  head.add(skull)
  if (!plain) {
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.148, 14, 12), dark)
    head.add(helm)
    const glass = new THREE.Mesh(
      new THREE.SphereGeometry(0.126, 14, 10, 0, Math.PI * 1.15, 0.35, 1.15),
      visor,
    )
    glass.rotation.y = Math.PI
    glass.position.z = 0.02
    head.add(glass)
  }

  const armL = makeArm(plain ? skin : navy, white, plain, -1)
  const armR = makeArm(plain ? skin : navy, white, plain, 1)
  spine.add(armL.group, armR.group)

  const legL = makeLeg(plain ? skin : navy, boot, -1)
  const legR = makeLeg(plain ? skin : navy, boot, 1)
  hips.add(legL, legR)

  const wing = new THREE.Mesh(
    new THREE.PlaneGeometry(2.15, 0.92, 10, 4),
    new THREE.MeshStandardMaterial({
      color: plain ? 0x888888 : 0x2458a0,
      side: THREE.DoubleSide,
      roughness: 0.42,
    }),
  )
  wing.rotation.x = -Math.PI / 2
  wing.position.set(0, -0.03, 0.02)
  hips.add(wing)
  const wingEdge = new THREE.Mesh(
    new THREE.PlaneGeometry(2.15, 0.08, 8, 1),
    new THREE.MeshStandardMaterial({ color: plain ? 0xbbbbbb : 0xf0eadc, side: THREE.DoubleSide, roughness: 0.5 }),
  )
  wingEdge.rotation.x = -Math.PI / 2
  wingEdge.position.set(0, -0.02, 0.44)
  hips.add(wingEdge)
  root.scale.setScalar(plain ? 1 : 1.18)

  const harness = new THREE.Group()
  const straps = []
  if (!plain) {
    for (const side of [-1, 1]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.34, 0.018), dark)
      strap.position.set(side * 0.11, 0.02, -0.18)
      const buckleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.03), buckle)
      buckleMesh.position.set(side * 0.11, -0.12, -0.2)
      harness.add(strap, buckleMesh)
      straps.push(strap)
    }
    const empty = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.22, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x0e1c30, roughness: 0.7 }),
    )
    empty.position.set(0, 0.02, -0.2)
    harness.add(empty)
    spine.add(harness)
  }

  const packMount = new THREE.Group()
  packMount.position.set(0, 0.05, -0.24)
  spine.add(packMount)

  root.userData = {
    hips, spine, head, armL, armR, legL, legR, wing, harness, packMount, torso, chest, plain,
    mats: { navy, white, skin, dark, visor, boot, wingEdge: wingEdge.material },
    wingEdge,
    straps,
    strapOn: 0,
  }
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true
      o.receiveShadow = true
    }
  })
  return root
}

export function applyGear(pilot, gear) {
  if (!pilot || pilot.userData.plain) return
  const suit = SUITS[gear?.suit] || SUITS.navy
  const u = pilot.userData
  u.mats.navy.color.setHex(suit.cloth)
  u.mats.white.color.setHex(suit.panel)
  u.wing.material.color.setHex(suit.wing)
  if (u.mats.wingEdge) u.mats.wingEdge.color.setHex(suit.panel)
  if (gear?.visor === 'smoke') u.mats.visor.color.setHex(0x4a5560)
  else u.mats.visor.color.setHex(0x9eb4c8)
}

function makeArm(suit, panel, plain, side) {
  const group = new THREE.Group()
  group.position.set(side * 0.22, 0.05, 0.18)
  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.28, 4, 8), suit)
  upper.rotation.z = side * 1.15
  upper.position.set(side * 0.16, 0, 0)
  group.add(upper)
  const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.24, 4, 8), plain ? suit : panel)
  lower.position.set(side * 0.38, 0, 0)
  lower.rotation.z = side * 1.15
  group.add(lower)
  const glove = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.55 })
  const hand = new THREE.Group()
  hand.position.set(side * 0.54, 0, 0)
  group.add(hand)
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.028, 0.085), plain ? suit : glove)
  hand.add(palm)
  const fingers = []
  const lengths = [0.042, 0.055, 0.058, 0.052, 0.04]
  for (let i = 0; i < 5; i++) {
    const finger = new THREE.Group()
    const x = side * (i === 0 ? -0.028 : 0.012)
    const z = i === 0 ? 0.03 : -0.028 + (i - 1) * 0.018
    finger.position.set(x, 0, z)
    const prox = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, lengths[i] * 0.5, 3, 6), plain ? suit : glove)
    prox.rotation.x = Math.PI / 2
    prox.position.z = lengths[i] * 0.22
    const dist = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, lengths[i] * 0.42, 3, 6), plain ? suit : glove)
    dist.rotation.x = Math.PI / 2
    dist.position.z = lengths[i] * 0.62
    finger.add(prox, dist)
    finger.rotation.x = 0.35
    if (i === 0) finger.rotation.z = side * 0.7
    hand.add(finger)
    fingers.push(finger)
  }
  return { group, upper, lower, hand, fingers }
}

function makeLeg(suit, boot, side) {
  const group = new THREE.Group()
  group.position.set(side * 0.1, -0.02, -0.28)
  const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.28, 4, 8), suit)
  thigh.rotation.x = Math.PI / 2
  group.add(thigh)
  const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.26, 4, 8), suit)
  shin.position.z = -0.28
  shin.rotation.x = Math.PI / 2
  group.add(shin)
  const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.2), boot)
  shoe.position.set(0, -0.045, -0.48)
  group.add(shoe)
  group.userData = { thigh, shin, shoe }
  return group
}

function setFingers(arm, curl) {
  arm.fingers.forEach((finger, i) => {
    finger.rotation.x = curl + (i === 0 ? 0.1 : 0)
  })
}

export function posePilot(pilot, state, time) {
  const u = pilot.userData
  const dive = state.dive || 0
  const flare = state.flare || 0
  const bank = state.bank || 0
  const reach = state.reach || 0
  const speed = state.speed || 0
  u.head.rotation.y = mix(u.head.rotation.y, -bank * 0.55, 0.32)
  u.head.rotation.x = mix(u.head.rotation.x, state.lookGround ? 0.45 : state.nod ? 0.18 : -0.04, 0.16)
  u.hips.rotation.z = mix(u.hips.rotation.z, -bank * 0.72, 0.16)
  u.spine.rotation.x = mix(u.spine.rotation.x, dive * 0.32 - flare * 0.22, 0.14)
  u.spine.rotation.z = mix(u.spine.rotation.z, -bank * 0.18, 0.12)
  const sweep = mix(1.18, 0.32, dive) + flare * 0.28
  u.armL.group.rotation.z = mix(u.armL.group.rotation.z, sweep, 0.22)
  u.armR.group.rotation.z = mix(u.armR.group.rotation.z, -sweep + reach * 0.95, 0.22)
  u.armR.group.rotation.x = mix(u.armR.group.rotation.x, -reach * 0.85, 0.24)
  u.armL.group.rotation.x = mix(u.armL.group.rotation.x, flare * 0.22, 0.18)
  if (state.catchPhase === 'grip' || state.catchPhase === 'swing' || state.catchPhase === 'strap') {
    u.armR.group.rotation.x = mix(u.armR.group.rotation.x, -1.05, 0.28)
    u.armR.group.rotation.z = mix(u.armR.group.rotation.z, -0.15, 0.28)
  }
  if (state.catchPhase === 'swing' || state.catchPhase === 'strap' || state.packed) {
    u.armR.group.rotation.x = mix(u.armR.group.rotation.x, 0.55, 0.18)
    u.armL.group.rotation.x = mix(u.armL.group.rotation.x, 0.45, 0.18)
  }
  const trembleAmp = Math.min(0.055, 0.008 + speed * 0.00055)
  const t1 = fbm(time * (2.4 + speed * 0.04), 0.3)
  const t2 = fbm(time * (3.1 + speed * 0.05), 1.7)
  u.wing.rotation.z = (t1 - 0.5) * trembleAmp * 2.2
  u.wing.rotation.x = -Math.PI / 2 + (t2 - 0.5) * trembleAmp
  u.wing.scale.x = mix(1, 0.7, dive) + flare * 0.1
  u.wing.scale.y = mix(1, 0.86, dive) + flare * 0.06
  const run = state.running || 0
  if (u.wing) u.wing.visible = run <= 0
  if (u.wingEdge) u.wingEdge.visible = run <= 0
  if (u.legL) {
    if (run > 0) {
      const step = Math.floor(run * 3.2)
      const phase = (run * 3.2) % 1
      u.legL.rotation.x = Math.sin(phase * Math.PI) * 0.55 * (step % 2 === 0 ? 1 : 0.15)
      u.legR.rotation.x = Math.sin(phase * Math.PI) * 0.55 * (step % 2 === 1 ? 1 : 0.15)
      u.hips.position.y = Math.abs(Math.sin(phase * Math.PI)) * 0.04
    } else {
      const correct = Math.sin(time * 2.1 + speed * 0.02) * 0.04
      u.legL.rotation.x = mix(u.legL.rotation.x, dive * 0.12 + correct, 0.15)
      u.legR.rotation.x = mix(u.legR.rotation.x, dive * 0.12 - correct, 0.15)
      u.hips.position.y = mix(u.hips.position.y, 0, 0.2)
    }
  }
  if (state.chute > 0.4) {
    u.legL.rotation.x = mix(u.legL.rotation.x, 0.7, 0.12)
    u.legR.rotation.x = mix(u.legR.rotation.x, 0.7, 0.12)
  }
  let curl = reach ? 0.12 : 0.5
  if (state.catchPhase === 'slip') curl = 0.04
  if (state.catchPhase === 'grip' || state.catchPhase === 'swing' || state.catchPhase === 'strap' || state.packed) curl = 0.95
  setFingers(u.armR, curl)
  setFingers(u.armL, state.packed ? 0.7 : 0.45)
  if (u.straps) {
    const on = state.packed ? 1 : state.strapOn || 0
    u.straps.forEach((strap, i) => {
      strap.rotation.x = mix(strap.rotation.x, on > i * 0.5 ? 0.05 : 0.55, 0.2)
    })
  }
}

export function makePack() {
  const g = new THREE.Group()
  g.name = 'pack'
  const cloth = new THREE.MeshStandardMaterial({
    color: PURE_RED,
    roughness: 0.36,
    emissive: 0x660000,
    emissiveIntensity: 0.35,
  })
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.86, 0.38), cloth)
  body.castShadow = true
  g.add(body)
  const flap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.34), cloth)
  flap.position.set(0, 0.4, 0.02)
  g.add(flap)
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 12, Math.PI), cloth)
  handle.position.set(0, 0.5, 0)
  handle.rotation.x = Math.PI / 2
  g.add(handle)
  const light = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff4d0 }),
  )
  light.position.set(0, 0.58, 0.08)
  g.add(light)
  const glow = new THREE.PointLight(0xffe8a0, 2.4, 14)
  glow.position.set(0, 0.58, 0.08)
  g.add(glow)
  const ribbonCount = 72
  const ribbonGeo = new THREE.BufferGeometry()
  const ribbonPos = new Float32Array(ribbonCount * 2 * 3)
  ribbonGeo.setAttribute('position', new THREE.BufferAttribute(ribbonPos, 3))
  const ribbonIdx = []
  for (let i = 0; i < ribbonCount - 1; i++) {
    const a = i * 2
    ribbonIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
  }
  ribbonGeo.setIndex(ribbonIdx)
  const ribbon = new THREE.Mesh(
    ribbonGeo,
    new THREE.MeshBasicMaterial({ color: PURE_RED, side: THREE.DoubleSide }),
  )
  ribbon.frustumCulled = false
  g.add(ribbon)
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.022, 6, 12), cloth)
  strap.position.set(0, 0.34, 0.18)
  g.add(strap)
  g.userData = { body, flap, handle, light, glow, ribbon, ribbonPos, ribbonCount, strap, blink: 0, cloth }
  return g
}

export function updatePackVisual(pack, time, history) {
  const u = pack.userData
  u.blink += 1
  const on = Math.sin(time * 11) > 0
  u.light.visible = on
  u.light.scale.setScalar(on ? 2.1 : 0.55)
  if (u.glow) u.glow.intensity = on ? 3.4 : 0.2
  const pts = u.ribbon.geometry.attributes.position
  const inv = pack.quaternion.clone().invert()
  const local = new THREE.Vector3()
  const side = new THREE.Vector3()
  const count = u.ribbonCount
  const last = Math.max(0, history.length - 1)
  for (let i = 0; i < count; i++) {
    const idx = Math.min(last, Math.round((i / Math.max(1, count - 1)) * last))
    const h = history[idx] || pack.position
    local.set(h.x - pack.position.x, h.y - pack.position.y, h.z - pack.position.z).applyQuaternion(inv)
    const width = 0.055 + i * 0.0014
    side.set(width, 0, 0).applyQuaternion(inv)
    pts.setXYZ(i * 2, local.x - side.x, local.y - side.y, local.z - side.z)
    pts.setXYZ(i * 2 + 1, local.x + side.x, local.y + side.y, local.z + side.z)
  }
  pts.needsUpdate = true
  u.ribbon.geometry.computeVertexNormals()
}

export function makeCanopy() {
  const g = new THREE.Group()
  const cells = []
  const lines = []
  for (let i = 0; i < 7; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: i % 2 === 0 ? 0xc41818 : 0xf2eee6,
      side: THREE.DoubleSide,
      roughness: 0.5,
      transparent: true,
      opacity: 0.92,
    })
    const cell = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.28, 2.8), mat)
    cell.position.set((i - 3) * 0.82, 2.55, 0.15)
    g.add(cell)
    cells.push(cell)
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3((i - 3) * 0.72, 2.55, 0.9),
      new THREE.Vector3((i - 3) * 0.1, 0.15, 0.05),
    ])
    const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xd8d0c4 }))
    g.add(line)
    lines.push(line)
  }
  g.userData = { cells, lines, open: 0 }
  g.visible = false
  return g
}

export function updateCanopy(canopy, t) {
  canopy.visible = t > 0
  canopy.userData.open = t
  canopy.userData.cells.forEach((cell, i) => {
    const local = clamp((t * 7 - i) / 1.15)
    cell.scale.set(local, 0.35 + local * 0.65, local)
    cell.visible = local > 0.02
    cell.material.opacity = 0.55 + local * 0.35
  })
  canopy.userData.lines.forEach((line, i) => {
    line.visible = t > i / 8
  })
}

export function makePlane() {
  const g = new THREE.Group()
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(1.1, 6, 4, 8),
    new THREE.MeshStandardMaterial({ color: 0xc8c0b0, roughness: 0.4 }),
  )
  body.rotation.x = Math.PI / 2
  g.add(body)
  g.scale.setScalar(0.78)
  const wing = new THREE.Mesh(
    new THREE.BoxGeometry(12, 0.12, 1.6),
    new THREE.MeshStandardMaterial({ color: 0xb0a898 }),
  )
  g.add(wing)
  const tail = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 1.6, 1.1),
    new THREE.MeshStandardMaterial({ color: 0xb0a898 }),
  )
  tail.position.set(0, 0.9, -3.4)
  g.add(tail)
  const stab = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.1, 0.8),
    new THREE.MeshStandardMaterial({ color: 0xb0a898 }),
  )
  stab.position.set(0, 0.2, -3.4)
  g.add(stab)
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 1.4, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x3a3830 }),
  )
  door.position.set(1.15, 0, 0.2)
  g.add(door)
  const lampG = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), new THREE.MeshBasicMaterial({ color: 0x22cc44 }))
  lampG.position.set(1.2, 0.7, 0.55)
  const lampG2 = lampG.clone()
  lampG2.position.z = -0.15
  const thresh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 1.2), new THREE.MeshBasicMaterial({ color: 0xe0c020 }))
  thresh.position.set(1.2, -0.7, 0.2)
  g.add(lampG, lampG2, thresh)
  g.userData = { door }
  return g
}

export function makeHookPlane() {
  const g = makePlane()
  const hook = new THREE.Mesh(
    new THREE.TorusGeometry(0.35, 0.05, 6, 10),
    new THREE.MeshStandardMaterial({ color: 0x888880, metalness: 0.6 }),
  )
  hook.position.set(0, -1.4, -3.4)
  g.add(hook)
  const cable = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 1, 6),
    new THREE.MeshStandardMaterial({ color: 0x555550 }),
  )
  cable.visible = false
  g.add(cable)
  g.userData.hook = hook
  g.userData.cable = cable
  return g
}

export function updateHookCable(hookPlane, pilot) {
  const cable = hookPlane.userData.cable
  if (!cable) return
  const from = hookPlane.position
  const dx = pilot.x - from.x
  const dy = pilot.y + 0.4 - (from.y - 1.4)
  const dz = pilot.z - from.z
  const len = Math.max(0.4, Math.hypot(dx, dy, dz))
  cable.scale.set(1, len, 1)
  cable.position.set(dx * 0.5, -1.4 + dy * 0.5, dz * 0.5)
  cable.lookAt(pilot.x, pilot.y + 0.4, pilot.z)
  cable.rotateX(Math.PI / 2)
}

export function gloveWorld(pilot, out) {
  const hand = pilot.userData.armR.hand
  hand.getWorldPosition(out)
  return out
}
