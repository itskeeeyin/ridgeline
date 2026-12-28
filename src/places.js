import * as THREE from 'three'
import { fbm, mix, saturate, smooth } from './math.js'

export const PLACE_ORDER = ['canyon', 'fjord', 'storm', 'city', 'ice', 'sinkhole']

const SPECS = {
  canyon: {
    id: 'canyon',
    name: 'Canyon at noon',
    length: 3400,
    width: 520,
    sky: 0x8ec4e8,
    fog: 0xc9a27a,
    fogNear: 180,
    fogFar: 2400,
    sun: { color: 0xfff1d0, intensity: 2.4, pos: [80, 220, -40] },
    hemi: [0xffe2b8, 0x6a3a22, 0.7],
    lead: 0xc46a32,
    water: 0x3d6d78,
    packEscape: 'train',
    duration: 52,
  },
  fjord: {
    id: 'fjord',
    name: 'Fjord at sunrise',
    length: 3600,
    width: 700,
    sky: 0xf0b27a,
    fog: 0xd9a07a,
    fogNear: 120,
    fogFar: 2800,
    sun: { color: 0xffc48a, intensity: 1.8, pos: [-200, 80, 400] },
    hemi: [0xffd2a8, 0x243848, 0.65],
    lead: 0x6d8aa0,
    water: 0x1d4d6a,
    packEscape: 'waterfall',
    duration: 58,
  },
  storm: {
    id: 'storm',
    name: 'Storm at sea',
    length: 3200,
    width: 900,
    sky: 0x1a2430,
    fog: 0x243040,
    fogNear: 40,
    fogFar: 900,
    sun: { color: 0x88a0c0, intensity: 0.45, pos: [40, 160, -80] },
    hemi: [0x6a7c90, 0x101820, 0.5],
    lead: 0x2a3848,
    water: 0x0d2430,
    packEscape: 'lightning',
    duration: 48,
  },
  city: {
    id: 'city',
    name: 'City after rain',
    length: 3000,
    width: 640,
    sky: 0x0c1420,
    fog: 0x152030,
    fogNear: 60,
    fogFar: 1400,
    sun: { color: 0x90a8d0, intensity: 0.35, pos: [30, 200, 10] },
    hemi: [0x304060, 0x080c12, 0.55],
    lead: 0x1a2433,
    water: 0x0a1824,
    packEscape: 'roof',
    duration: 50,
  },
  ice: {
    id: 'ice',
    name: 'Blue ice',
    length: 3300,
    width: 280,
    sky: 0x0a2038,
    fog: 0x1a4060,
    fogNear: 50,
    fogFar: 1600,
    sun: { color: 0xa8d8ff, intensity: 0.7, pos: [20, 140, -60] },
    hemi: [0x80c0e8, 0x082030, 0.6],
    lead: 0x4aa0d0,
    water: 0x083048,
    packEscape: 'avalanche',
    duration: 54,
  },
  sinkhole: {
    id: 'sinkhole',
    name: 'The sinkhole',
    length: 2800,
    width: 760,
    sky: 0x7aa070,
    fog: 0x6a8860,
    fogNear: 80,
    fogFar: 1800,
    sun: { color: 0xfff0c8, intensity: 1.6, pos: [60, 180, 20] },
    hemi: [0xc8e0a8, 0x243818, 0.7],
    lead: 0x2f6a38,
    water: 0x1aa0a8,
    packEscape: 'hole',
    duration: 46,
  },
}

export function placeSpec(id) {
  return SPECS[id] || SPECS.canyon
}

export function heightAt(place, x, z) {
  const s = SPECS[place] || SPECS.canyon
  const t = saturate(z / s.length)
  if (place === 'canyon') {
    const wall = Math.abs(x)
    const floor = 8 + fbm(x * 0.01, z * 0.008) * 6
    const rise = smooth(24, 58, wall) * (560 + fbm(x * 0.02, z * 0.015) * 70)
    const rim = smooth(110, 200, wall) * 70
    return floor + rise + rim
  }
  if (place === 'fjord') {
    const wall = Math.abs(x)
    const water = 2
    const cliff = smooth(70, 130, wall) * (220 + fbm(z * 0.01, x * 0.01) * 80)
    const meadow = t > 0.82 ? smooth(0.82, 0.95, t) * 18 : 0
    return water + cliff + meadow + fbm(x * 0.02, z * 0.02) * 4
  }
  if (place === 'storm') {
    return 0.4 + Math.sin(x * 0.02 + z * 0.015) * 1.4
  }
  if (place === 'city') {
    return 6
  }
  if (place === 'ice') {
    const wall = Math.abs(x)
    const floor = 12 + fbm(x * 0.03, z * 0.02) * 3
    return floor + smooth(18, 48, wall) * (70 + fbm(z * 0.02, 2) * 30)
  }
  if (place === 'sinkhole') {
    const dx = x
    const dz = z - s.length * 0.62
    const r = Math.hypot(dx, dz)
    const rim = 48 + fbm(x * 0.01, z * 0.01) * 10
    if (r < 90) return mix(4, rim, smooth(40, 90, r))
    return rim
  }
  return 0
}

function terrainMesh(place, spec) {
  const nx = 72
  const nz = 140
  const geo = new THREE.PlaneGeometry(spec.width, spec.length, nx, nz)
  geo.rotateX(-Math.PI / 2)
  geo.translate(0, 0, spec.length * 0.5)
  const pos = geo.attributes.position
  const colors = []
  const color = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const y = heightAt(place, x, z)
    pos.setY(i, y)
    if (place === 'canyon') color.set(y > 40 ? 0xb45a2c : 0x8a4a28)
    else if (place === 'fjord') color.set(y > 30 ? 0x5a6a58 : 0x3d5a48)
    else if (place === 'storm') color.set(0x163040)
    else if (place === 'city') color.set(0x1a1e24)
    else if (place === 'ice') color.set(y > 30 ? 0x7ec8e8 : 0x3a88b0)
    else color.set(y < 20 ? 0x1a9098 : 0x2f6a38)
    const shade = 0.82 + fbm(x * 0.05, z * 0.05) * 0.28
    color.multiplyScalar(shade)
    colors.push(color.r, color.g, color.b)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: place === 'city' ? 0.35 : 0.92,
    metalness: place === 'city' ? 0.25 : 0.02,
    flatShading: place === 'ice' || place === 'canyon',
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.receiveShadow = true
  mesh.castShadow = false
  return mesh
}

function collisionMesh(place, spec) {
  const nx = 48
  const nz = 96
  const positions = []
  const indices = []
  for (let iz = 0; iz <= nz; iz++) {
    for (let ix = 0; ix <= nx; ix++) {
      const x = (ix / nx - 0.5) * spec.width
      const z = (iz / nz) * spec.length
      positions.push(x, heightAt(place, x, z), z)
    }
  }
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const a = iz * (nx + 1) + ix
      const b = a + 1
      const c = a + (nx + 1)
      const d = c + 1
      indices.push(a, c, b, b, c, d)
    }
  }
  return { positions, indices }
}

function addLights(scene, spec) {
  const hemi = new THREE.HemisphereLight(spec.hemi[0], spec.hemi[1], spec.hemi[2])
  scene.add(hemi)
  const sun = new THREE.DirectionalLight(spec.sun.color, spec.sun.intensity)
  sun.position.set(...spec.sun.pos)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.camera.near = 10
  sun.shadow.camera.far = 600
  sun.shadow.camera.left = -80
  sun.shadow.camera.right = 80
  sun.shadow.camera.top = 80
  sun.shadow.camera.bottom = -80
  scene.add(sun)
  scene.fog = new THREE.Fog(spec.fog, spec.fogNear, spec.fogFar)
  scene.background = new THREE.Color(spec.sky)
  return sun
}

function scatterProps(place, spec, group) {
  const dummy = new THREE.Object3D()
  if (place === 'canyon') {
    const rock = new THREE.DodecahedronGeometry(1, 0)
    const mat = new THREE.MeshStandardMaterial({ color: 0x8a4324, roughness: 0.95, flatShading: true })
    const inst = new THREE.InstancedMesh(rock, mat, 80)
    for (let i = 0; i < 80; i++) {
      const z = 80 + (i / 80) * (spec.length - 200)
      const side = i % 2 === 0 ? -1 : 1
      const x = side * (48 + (i % 7) * 6)
      dummy.position.set(x, heightAt(place, x, z) + 1.2, z)
      dummy.scale.setScalar(1.4 + (i % 5) * 0.5)
      dummy.rotation.set(i, i * 0.3, 0)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    group.add(inst)
    const train = makeTrain()
    train.position.set(0, 11.2, 900)
    group.add(train)
    group.userData.train = train
    const tunnel = new THREE.Mesh(
      new THREE.TorusGeometry(16, 5, 8, 16, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x5a3018, roughness: 1 }),
    )
    tunnel.rotation.y = Math.PI / 2
    tunnel.position.set(0, 18, spec.length - 180)
    group.add(tunnel)
    for (let i = 0; i < 18; i++) {
      const bush = new THREE.Mesh(
        new THREE.SphereGeometry(1.4, 6, 5),
        new THREE.MeshStandardMaterial({ color: 0x4a5a28, roughness: 1 }),
      )
      const z = 200 + i * 150
      bush.position.set((i % 2 ? 1 : -1) * 22, heightAt(place, 22, z) + 1, z)
      group.add(bush)
    }
  }
  if (place === 'fjord') {
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.width, spec.length),
      new THREE.MeshStandardMaterial({ color: spec.water, roughness: 0.15, metalness: 0.4, transparent: true, opacity: 0.86 }),
    )
    water.rotation.x = -Math.PI / 2
    water.position.set(0, 2.2, spec.length * 0.5)
    group.add(water)
    const fall = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 140),
      new THREE.MeshStandardMaterial({ color: 0xd8e8f0, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    )
    fall.position.set(-78, 90, 980)
    group.add(fall)
    group.userData.waterfall = fall
    for (let i = 0; i < 8; i++) {
      const boat = new THREE.Mesh(
        new THREE.BoxGeometry(6, 1.2, 2.2),
        new THREE.MeshStandardMaterial({ color: 0x6a4a28 }),
      )
      boat.position.set(-20 + i * 6, 2.8, 2400 + i * 18)
      group.add(boat)
    }
    for (let i = 0; i < 10; i++) {
      const house = new THREE.Mesh(
        new THREE.BoxGeometry(5, 4, 6),
        new THREE.MeshStandardMaterial({ color: 0xc8b090 }),
      )
      house.position.set(-40 + (i % 5) * 12, 8, 3000 + Math.floor(i / 5) * 14)
      group.add(house)
    }
    const tent = new THREE.Mesh(
      new THREE.ConeGeometry(2.2, 2.4, 5),
      new THREE.MeshStandardMaterial({ color: 0xd8c070 }),
    )
    tent.position.set(-118, 140, 620)
    group.add(tent)
  }
  if (place === 'storm') {
    const sea = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.width * 1.4, spec.length * 1.2),
      new THREE.MeshStandardMaterial({ color: spec.water, roughness: 0.2, metalness: 0.35 }),
    )
    sea.rotation.x = -Math.PI / 2
    sea.position.set(0, 0.5, spec.length * 0.5)
    group.add(sea)
    const light = new THREE.Mesh(
      new THREE.CylinderGeometry(3, 4, 28, 8),
      new THREE.MeshStandardMaterial({ color: 0xd8d0c0 }),
    )
    light.position.set(40, 14, spec.length - 260)
    group.add(light)
    const carrier = new THREE.Mesh(
      new THREE.BoxGeometry(28, 4, 90),
      new THREE.MeshStandardMaterial({ color: 0x4a5560 }),
    )
    carrier.position.set(0, 3, spec.length - 80)
    group.add(carrier)
    group.userData.carrier = carrier
  }
  if (place === 'city') {
    const box = new THREE.BoxGeometry(1, 1, 1)
    const mat = new THREE.MeshStandardMaterial({ color: 0x2a3340, roughness: 0.25, metalness: 0.45 })
    const inst = new THREE.InstancedMesh(box, mat, 70)
    for (let i = 0; i < 70; i++) {
      const z = 120 + (i / 70) * (spec.length - 240)
      const side = i % 2 === 0 ? -1 : 1
      const x = side * (40 + (i % 6) * 18)
      const h = 40 + (i % 9) * 12
      dummy.position.set(x, h * 0.5, z)
      dummy.scale.set(14 + (i % 4) * 3, h, 16)
      dummy.rotation.set(0, 0, 0)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    group.add(inst)
    const street = new THREE.Mesh(
      new THREE.PlaneGeometry(36, spec.length),
      new THREE.MeshStandardMaterial({ color: 0x151a20, roughness: 0.2, metalness: 0.5 }),
    )
    street.rotation.x = -Math.PI / 2
    street.position.set(0, 6.05, spec.length * 0.5)
    group.add(street)
    for (let i = 0; i < 24; i++) {
      const car = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 0.7, 3.6),
        new THREE.MeshStandardMaterial({ color: i % 3 ? 0xc8c0b0 : 0x3a5068 }),
      )
      car.position.set((i % 2 ? 4 : -4), 6.5, 200 + i * 90)
      group.add(car)
    }
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(22, 0.4, 28),
      new THREE.MeshStandardMaterial({ color: 0x88a0b0, roughness: 0.08, metalness: 0.7, transparent: true, opacity: 0.7 }),
    )
    roof.position.set(18, 52, 1400)
    roof.rotation.x = -0.35
    group.add(roof)
    group.userData.roof = roof
    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(80, 3, 10),
      new THREE.MeshStandardMaterial({ color: 0x3a4048 }),
    )
    bridge.position.set(0, 28, spec.length - 220)
    group.add(bridge)
  }
  if (place === 'ice') {
    const aurora = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 80),
      new THREE.MeshBasicMaterial({ color: 0x40ffa0, transparent: true, opacity: 0.18, side: THREE.DoubleSide }),
    )
    aurora.position.set(0, 180, spec.length * 0.4)
    group.add(aurora)
    group.userData.aurora = aurora
  }
  if (place === 'sinkhole') {
    const lake = new THREE.Mesh(
      new THREE.CircleGeometry(48, 24),
      new THREE.MeshStandardMaterial({ color: spec.water, roughness: 0.12, metalness: 0.3 }),
    )
    lake.rotation.x = -Math.PI / 2
    lake.position.set(0, 4.2, spec.length * 0.62)
    group.add(lake)
    const birdGeo = new THREE.ConeGeometry(0.4, 1.2, 4)
    const birds = new THREE.InstancedMesh(birdGeo, new THREE.MeshStandardMaterial({ color: 0x2a2418 }), 40)
    for (let i = 0; i < 40; i++) {
      dummy.position.set(Math.sin(i) * 70, 52 + (i % 5), spec.length * 0.55 + Math.cos(i * 1.7) * 40)
      dummy.rotation.set(0, i, 0.4)
      dummy.updateMatrix()
      birds.setMatrixAt(i, dummy.matrix)
    }
    group.add(birds)
    group.userData.birds = birds
    for (let i = 0; i < 30; i++) {
      const tree = new THREE.Mesh(
        new THREE.ConeGeometry(3, 10, 6),
        new THREE.MeshStandardMaterial({ color: 0x1e4a24 }),
      )
      const z = 80 + i * 50
      const x = (i % 2 ? 1 : -1) * (50 + (i % 5) * 8)
      tree.position.set(x, heightAt(place, x, z) + 5, z)
      group.add(tree)
    }
  }
  addScaleProps(place, spec, group)
}

function addScaleProps(place, spec, group) {
  if (place === 'canyon' || place === 'sinkhole') {
    for (let i = 0; i < 12; i++) {
      const sheep = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 6, 5),
        new THREE.MeshStandardMaterial({ color: 0xe8e0d0 }),
      )
      const z = spec.length - 400 + i * 18
      sheep.position.set(-12 + (i % 4) * 3, heightAt(place, 0, z) + 0.5, z)
      group.add(sheep)
    }
  }
}

function makeTrain() {
  const g = new THREE.Group()
  const mat = new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.7 })
  for (let i = 0; i < 6; i++) {
    const car = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.4, 12), mat)
    car.position.set(0, 1.8, -i * 13)
    car.castShadow = true
    g.add(car)
  }
  const engine = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 4, 10),
    new THREE.MeshStandardMaterial({ color: 0x3a3028 }),
  )
  engine.position.set(0, 2.1, 12)
  g.add(engine)
  return g
}

export function buildPlace(place, scene, physics) {
  const spec = placeSpec(place)
  const group = new THREE.Group()
  group.name = place
  const sun = addLights(scene, spec)
  const terrain = terrainMesh(place, spec)
  group.add(terrain)
  scatterProps(place, spec, group)
  scene.add(group)
  const col = collisionMesh(place, spec)
  physics.addStaticMesh(col.positions, col.indices)
  if (place === 'city') {
    physics.addBox(40, 3, spec.length * 0.5, 0, 3, spec.length * 0.5)
  }
  return { spec, group, sun, terrain }
}

export function updatePlace(placeState, dt, time, pack) {
  const { spec, group } = placeState
  if (group.userData.train) {
    group.userData.train.position.z += 18 * dt
    if (pack && spec.packEscape === 'train' && pack.z > 1200 && pack.z < group.userData.train.position.z + 20) {
      pack.ride = group.userData.train
    }
  }
  if (group.userData.birds) {
    group.userData.birds.rotation.y += dt * 0.4
  }
  if (spec.packEscape === 'lightning') {
    placeState.flash = Math.sin(time * 7.3) > 0.92 ? 1 : 0
  }
}

export function spawnFor(place) {
  const spec = placeSpec(place)
  const startY = place === 'fjord' ? 980 : place === 'sinkhole' ? 420 : place === 'ice' ? 380 : place === 'city' ? 460 : place === 'storm' ? 520 : 540
  return {
    plane: { x: 0, y: startY + 18, z: 40 },
    pilot: { x: 0.4, y: startY, z: 48, heading: 0 },
    pack: { x: 0.2, y: startY + 1, z: 58 },
    land: { x: 0, z: spec.length - 90 },
  }
}
