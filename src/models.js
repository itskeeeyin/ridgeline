import * as THREE from 'three'
import { PURE_RED } from './constants.js'
import { clamp, mix } from './math.js'

export function makePilot(plain = false) {
  const root = new THREE.Group()
  root.name = 'pilot'
  const navy = new THREE.MeshStandardMaterial({ color: 0x16345c, roughness: 0.55 })
  const white = new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.6 })
  const skin = new THREE.MeshStandardMaterial({ color: 0xc49672, roughness: 0.7 })
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.4 })
  const visor = new THREE.MeshStandardMaterial({ color: 0x88a0b8, metalness: 0.9, roughness: 0.12 })
  const boot = new THREE.MeshStandardMaterial({ color: 0x3a2a20, roughness: 0.8 })

  const hips = new THREE.Group()
  hips.position.y = 0
  root.add(hips)

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.42, 4, 8), plain ? skin : navy)
  torso.rotation.x = Math.PI / 2
  torso.position.z = 0.05
  hips.add(torso)

  const head = new THREE.Group()
  head.position.set(0, 0.08, 0.42)
  hips.add(head)
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), plain ? skin : dark)
  head.add(skull)
  if (!plain) {
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), dark)
    head.add(helm)
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8, 0, Math.PI), visor)
    glass.rotation.y = Math.PI
    glass.position.z = 0.03
    head.add(glass)
  }

  const armL = makeArm(plain ? skin : navy, white, plain, -1)
  const armR = makeArm(plain ? skin : navy, white, plain, 1)
  hips.add(armL.group, armR.group)

  const legL = makeLeg(plain ? skin : navy, boot, -1)
  const legR = makeLeg(plain ? skin : navy, boot, 1)
  hips.add(legL, legR)

  const wing = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 0.7, 6, 2),
    new THREE.MeshStandardMaterial({
      color: plain ? 0x888888 : 0x1a3c68,
      side: THREE.DoubleSide,
      roughness: 0.5,
    }),
  )
  wing.rotation.x = -Math.PI / 2
  wing.position.set(0, -0.02, 0.02)
  hips.add(wing)

  const harness = new THREE.Group()
  if (!plain) {
    const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.02), dark)
    const strapR = strapL.clone()
    strapL.position.set(-0.1, 0.02, -0.16)
    strapR.position.set(0.1, 0.02, -0.16)
    harness.add(strapL, strapR)
    hips.add(harness)
  }

  const packMount = new THREE.Group()
  packMount.position.set(0, 0.04, -0.22)
  hips.add(packMount)

  root.userData = { hips, head, armL, armR, legL, legR, wing, harness, packMount, torso, plain }
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true
      o.receiveShadow = true
    }
  })
  return root
}

function makeArm(suit, panel, plain, side) {
  const group = new THREE.Group()
  group.position.set(side * 0.22, 0.04, 0.18)
  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.28, 3, 6), suit)
  upper.rotation.z = side * 1.2
  upper.position.set(side * 0.16, 0, 0)
  group.add(upper)
  const lower = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.24, 3, 6), plain ? suit : panel)
  lower.position.set(side * 0.38, 0, 0)
  lower.rotation.z = side * 1.2
  group.add(lower)
  const hand = new THREE.Group()
  hand.position.set(side * 0.54, 0, 0)
  group.add(hand)
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.08), suit)
  hand.add(palm)
  const fingers = []
  for (let i = 0; i < 5; i++) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.05, 2, 4), suit)
    f.position.set(side * 0.02, 0, -0.03 + i * 0.015)
    f.rotation.x = 0.4
    hand.add(f)
    fingers.push(f)
  }
  return { group, upper, lower, hand, fingers }
}

function makeLeg(suit, boot, side) {
  const group = new THREE.Group()
  group.position.set(side * 0.1, -0.02, -0.28)
  const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.28, 3, 6), suit)
  thigh.rotation.x = Math.PI / 2
  group.add(thigh)
  const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.26, 3, 6), suit)
  shin.position.z = -0.28
  shin.rotation.x = Math.PI / 2
  group.add(shin)
  const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.18), boot)
  shoe.position.set(0, -0.04, -0.46)
  group.add(shoe)
  group.userData = { thigh, shin, shoe }
  return group
}

export function posePilot(pilot, state, time) {
  const u = pilot.userData
  const dive = state.dive || 0
  const flare = state.flare || 0
  const bank = state.bank || 0
  const reach = state.reach || 0
  u.hips.rotation.z = mix(u.hips.rotation.z, -bank * 0.7, 0.2)
  u.hips.rotation.x = mix(u.hips.rotation.x, dive * 0.35 - flare * 0.25, 0.18)
  u.head.rotation.y = mix(u.head.rotation.y, -bank * 0.45, 0.25)
  u.head.rotation.x = mix(u.head.rotation.x, state.lookGround ? 0.4 : -0.05, 0.12)
  const sweep = mix(1.15, 0.35, dive) + flare * 0.25
  u.armL.group.rotation.z = sweep
  u.armR.group.rotation.z = -sweep + reach * 0.9
  u.armR.group.rotation.x = -reach * 0.8
  u.armL.group.rotation.x = flare * 0.2
  const tremble = Math.sin(time * (18 + state.speed * 0.4)) * Math.min(0.04, (state.speed || 0) * 0.0004)
  u.wing.rotation.z = tremble
  u.wing.scale.x = mix(1, 0.72, dive) + flare * 0.08
  if (u.legL) {
    u.legL.rotation.x = Math.sin(time * 9) * (state.running || 0) * 0.5
    u.legR.rotation.x = Math.sin(time * 9 + Math.PI) * (state.running || 0) * 0.5
  }
  const open = reach ? 0.1 : 0.55
  for (const f of u.armR.fingers) f.rotation.x = mix(f.rotation.x, open, 0.3)
  if (state.catchPhase === 'slip') {
    for (const f of u.armR.fingers) f.rotation.x = 0.05
  }
  if (state.catchPhase === 'grip' || state.packed) {
    for (const f of u.armR.fingers) f.rotation.x = 0.9
  }
}

export function makePack() {
  const g = new THREE.Group()
  g.name = 'pack'
  const cloth = new THREE.MeshStandardMaterial({ color: PURE_RED, roughness: 0.45 })
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.5, 0.22), cloth)
  body.castShadow = true
  g.add(body)
  const light = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 8, 8),
    new THREE.MeshBasicMaterial({ color: PURE_RED }),
  )
  light.position.set(0, 0.28, 0)
  g.add(light)
  const ribbonGeo = new THREE.BufferGeometry()
  const ribbonPos = new Float32Array(24 * 3)
  ribbonGeo.setAttribute('position', new THREE.BufferAttribute(ribbonPos, 3))
  const ribbon = new THREE.Line(ribbonGeo, new THREE.LineBasicMaterial({ color: PURE_RED }))
  ribbon.frustumCulled = false
  g.add(ribbon)
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.015, 6, 10), cloth)
  strap.position.set(0, 0.22, 0.12)
  g.add(strap)
  g.userData = { body, light, ribbon, ribbonPos, strap, blink: 0 }
  return g
}

export function updatePackVisual(pack, time, history) {
  const u = pack.userData
  u.blink += 1
  const on = Math.sin(time * 10) > 0
  u.light.visible = on
  u.light.scale.setScalar(on ? 1.4 : 0.6)
  const pts = u.ribbon.geometry.attributes.position
  const inv = pack.quaternion.clone().invert()
  const local = new THREE.Vector3()
  for (let i = 0; i < 24; i++) {
    const h = history[Math.min(history.length - 1, i * 2)] || pack.position
    local.set(h.x - pack.position.x, h.y - pack.position.y, h.z - pack.position.z).applyQuaternion(inv)
    pts.setXYZ(i, local.x, local.y, local.z)
  }
  pts.needsUpdate = true
}

export function makeCanopy() {
  const g = new THREE.Group()
  const cells = []
  for (let i = 0; i < 7; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: i % 2 === 0 ? 0xd41818 : 0xf0ece4,
      side: THREE.DoubleSide,
      roughness: 0.55,
      transparent: true,
      opacity: 0.92,
    })
    const cell = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 6, 0, Math.PI), mat)
    cell.scale.set(0.28, 0.18, 0.55)
    cell.position.x = (i - 3) * 0.42
    cell.rotation.x = Math.PI
    g.add(cell)
    cells.push(cell)
  }
  g.userData = { cells, open: 0 }
  g.visible = false
  return g
}

export function updateCanopy(canopy, t) {
  canopy.visible = t > 0
  canopy.userData.open = t
  canopy.userData.cells.forEach((cell, i) => {
    const local = clamp((t * 7 - i) / 1.2)
    cell.scale.set(0.28 * local + 0.02, 0.18 * local + 0.02, 0.55 * local + 0.02)
    cell.visible = local > 0.02
  })
}

export function makePlane() {
  const g = new THREE.Group()
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(1.1, 6, 4, 8),
    new THREE.MeshStandardMaterial({ color: 0xc8c0b0, roughness: 0.4 }),
  )
  body.rotation.z = Math.PI / 2
  g.add(body)
  g.scale.setScalar(0.62)
  const wing = new THREE.Mesh(
    new THREE.BoxGeometry(12, 0.12, 1.6),
    new THREE.MeshStandardMaterial({ color: 0xb0a898 }),
  )
  g.add(wing)
  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 1.4, 1.1),
    new THREE.MeshStandardMaterial({ color: 0x3a3830 }),
  )
  door.position.set(1.15, 0, 0.4)
  g.add(door)
  const lampG = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), new THREE.MeshBasicMaterial({ color: 0x22cc44 }))
  lampG.position.set(1.2, 0.7, 0.9)
  const lampG2 = lampG.clone()
  lampG2.position.z = -0.1
  const thresh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 1.2), new THREE.MeshBasicMaterial({ color: 0xe0c020 }))
  thresh.position.set(1.2, -0.7, 0.4)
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
  g.userData.hook = hook
  return g
}

export function gloveWorld(pilot, out) {
  const hand = pilot.userData.armR.hand
  hand.getWorldPosition(out)
  return out
}
