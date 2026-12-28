import * as THREE from 'three'
import { fbm, mix, saturate, smooth } from './math.js'

export const PLACE_ORDER = ['canyon', 'fjord', 'storm', 'city', 'ice', 'sinkhole']

const SPECS = {
  canyon: {
    id: 'canyon',
    name: 'Canyon at noon',
    length: 2800,
    width: 520,
    sky: 0x8ec4e8,
    fog: 0xc9a27a,
    fogNear: 160,
    fogFar: 2200,
    sun: { color: 0xfff1d0, intensity: 2.5, pos: [80, 220, -40] },
    hemi: [0xffe2b8, 0x6a3a22, 0.72],
    lead: 0xc46a32,
    water: 0x3d6d78,
    packEscape: 'train',
    duration: 52,
    difficulty: 0,
  },
  fjord: {
    id: 'fjord',
    name: 'Fjord at sunrise',
    length: 3600,
    width: 700,
    sky: 0xf0b27a,
    fog: 0xd9a07a,
    fogNear: 140,
    fogFar: 2800,
    sun: { color: 0xffc48a, intensity: 2.6, pos: [-80, 140, 200] },
    hemi: [0xffd2a8, 0x4a6070, 1.05],
    lead: 0x6d8aa0,
    water: 0x1d4d6a,
    packEscape: 'waterfall',
    duration: 58,
    difficulty: 1,
  },
  storm: {
    id: 'storm',
    name: 'Storm at sea',
    length: 2700,
    width: 900,
    sky: 0x3a4c60,
    fog: 0x4a5c70,
    fogNear: 220,
    fogFar: 2400,
    sun: { color: 0xd0dcf0, intensity: 1.8, pos: [40, 160, -80] },
    hemi: [0xb0c4d8, 0x2a3848, 1.35],
    lead: 0x2a3848,
    water: 0x1a4050,
    packEscape: 'lightning',
    duration: 48,
    difficulty: 2,
  },
  city: {
    id: 'city',
    name: 'City after rain',
    length: 2600,
    width: 640,
    sky: 0x1a2838,
    fog: 0x243444,
    fogNear: 160,
    fogFar: 2000,
    sun: { color: 0xd0dcf4, intensity: 1.55, pos: [30, 200, 10] },
    hemi: [0x88a0c0, 0x1a2430, 1.25],
    lead: 0x1a2433,
    water: 0x0a1824,
    packEscape: 'roof',
    duration: 50,
    difficulty: 3,
  },
  ice: {
    id: 'ice',
    name: 'Blue ice',
    length: 2750,
    width: 220,
    sky: 0x0a2038,
    fog: 0x1a4060,
    fogNear: 70,
    fogFar: 1600,
    sun: { color: 0xc8e8ff, intensity: 1.2, pos: [20, 140, -60] },
    hemi: [0xa0d4f0, 0x0a3048, 0.95],
    lead: 0x4aa0d0,
    water: 0x083048,
    packEscape: 'avalanche',
    duration: 54,
    difficulty: 4,
  },
  sinkhole: {
    id: 'sinkhole',
    name: 'The sinkhole',
    length: 2500,
    width: 760,
    sky: 0x7aa070,
    fog: 0x6a8860,
    fogNear: 120,
    fogFar: 2200,
    sun: { color: 0xfff0c8, intensity: 1.6, pos: [60, 180, 20] },
    hemi: [0xc8e0a8, 0x243818, 0.7],
    lead: 0x2f6a38,
    water: 0x1aa0a8,
    packEscape: 'hole',
    duration: 46,
    difficulty: 5,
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
    const cliff = smooth(48, 105, wall) * (980 + fbm(z * 0.008, x * 0.01) * 70)
    const meadow = t > 0.84 ? smooth(0.84, 0.96, t) * 16 : 0
    const shelf = smooth(48, 70, wall) * (1 - smooth(90, 120, wall)) * 18
    return water + cliff + meadow + shelf + fbm(x * 0.02, z * 0.02) * 3
  }
  if (place === 'storm') {
    const wave = 0.4 + Math.sin(x * 0.02 + z * 0.015) * 1.6 + Math.sin(z * 0.04) * 0.6
    if (z > s.length - 140 && Math.abs(x) < 18) return 6.2
    return wave
  }
  if (place === 'city') {
    if (z > s.length - 260 && z < s.length - 200) return 28
    return 6
  }
  if (place === 'ice') {
    const wall = Math.abs(x)
    const floor = 12 + fbm(x * 0.03, z * 0.02) * 3
    const narrow = 1 + t * 0.35
    return floor + smooth(12, 32 * narrow, wall) * (430 + fbm(z * 0.02, 2) * 40)
  }
  if (place === 'sinkhole') {
    const dx = x
    const dz = z - s.length * 0.62
    const r = Math.hypot(dx, dz)
    const rim = 52 + fbm(x * 0.01, z * 0.01) * 12
    if (r < 96) return mix(3.5, rim, smooth(38, 96, r))
    return rim
  }
  return 0
}

function terrainMesh(place, spec) {
  const nx = 80
  const nz = 150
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
    else if (place === 'fjord') color.set(y > 40 ? 0x8a9a78 : y > 8 ? 0x6a7a58 : 0x3d6a78)
    else if (place === 'storm') color.set(z > spec.length - 140 && Math.abs(x) < 18 ? 0x4a5560 : 0x163040)
    else if (place === 'city') color.set(0x1a1e24)
    else if (place === 'ice') color.set(y > 40 ? 0x8ed4f0 : 0x3a88b0)
    else color.set(y < 18 ? 0x1a9098 : 0x2f6a38)
    const shade = 0.82 + fbm(x * 0.05, z * 0.05) * 0.28
    color.multiplyScalar(shade)
    colors.push(color.r, color.g, color.b)
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: place === 'city' ? 0.28 : place === 'ice' ? 0.22 : 0.92,
    metalness: place === 'city' ? 0.35 : place === 'ice' ? 0.18 : 0.02,
    flatShading: place === 'ice' || place === 'canyon',
  })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.receiveShadow = true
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
  sun.shadow.camera.far = 700
  sun.shadow.camera.left = -90
  sun.shadow.camera.right = 90
  sun.shadow.camera.top = 90
  sun.shadow.camera.bottom = -90
  scene.add(sun)
  scene.fog = new THREE.Fog(spec.fog, spec.fogNear, spec.fogFar)
  scene.background = new THREE.Color(spec.sky)
  return sun
}

function addMountains(place, spec, group) {
  const mat = new THREE.MeshStandardMaterial({
    color: place === 'ice' ? 0x6aa0c0 : place === 'fjord' ? 0x5a6a78 : 0x8a5a40,
    roughness: 0.95,
    flatShading: true,
  })
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(80 + (i % 3) * 30, 140 + (i % 4) * 40, 5), mat)
    const side = i % 2 ? 1 : -1
    m.position.set(side * (220 + (i % 3) * 40), 40, 400 + i * 280)
    group.add(m)
  }
}

function scatterProps(place, spec, group) {
  const dummy = new THREE.Object3D()
  addMountains(place, spec, group)
  if (place === 'canyon') {
    const rock = new THREE.DodecahedronGeometry(1, 0)
    const mat = new THREE.MeshStandardMaterial({ color: 0x8a4324, roughness: 0.95, flatShading: true })
    const inst = new THREE.InstancedMesh(rock, mat, 90)
    for (let i = 0; i < 90; i++) {
      const z = 80 + (i / 90) * (spec.length - 200)
      const side = i % 2 === 0 ? -1 : 1
      const x = side * (36 + (i % 7) * 5)
      dummy.position.set(x, heightAt(place, x, z) + 1.2, z)
      dummy.scale.setScalar(1.6 + (i % 5) * 0.55)
      dummy.rotation.set(i, i * 0.3, 0)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    group.add(inst)
    const river = new THREE.Mesh(
      new THREE.PlaneGeometry(10, spec.length * 0.92),
      new THREE.MeshStandardMaterial({ color: 0x2f6a78, roughness: 0.18, metalness: 0.28 }),
    )
    river.rotation.x = -Math.PI / 2
    river.position.set(0, 8.4, spec.length * 0.5)
    group.add(river)
    const train = makeTrain()
    train.position.set(0, 11.2, 980)
    group.add(train)
    group.userData.train = train
    const tunnel = new THREE.Mesh(
      new THREE.TorusGeometry(16, 5, 8, 16, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x5a3018, roughness: 1 }),
    )
    tunnel.rotation.y = Math.PI / 2
    tunnel.position.set(0, 18, spec.length - 160)
    group.add(tunnel)
    const dust = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 18),
      new THREE.MeshBasicMaterial({ color: 0xc9a27a, transparent: true, opacity: 0.12, side: THREE.DoubleSide }),
    )
    dust.position.set(0, 28, 600)
    group.add(dust)
    for (let i = 0; i < 18; i++) {
      const bush = new THREE.Mesh(
        new THREE.SphereGeometry(1.4, 6, 5),
        new THREE.MeshStandardMaterial({ color: 0x4a5a28, roughness: 1 }),
      )
      const z = 200 + i * 130
      bush.position.set((i % 2 ? 1 : -1) * 20, heightAt(place, 20, z) + 1, z)
      group.add(bush)
    }
  }
  if (place === 'fjord') {
    const clouds = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.width * 1.2, 900),
      new THREE.MeshStandardMaterial({ color: 0xf2e6d8, transparent: true, opacity: 0.55, roughness: 1 }),
    )
    clouds.rotation.x = -Math.PI / 2
    clouds.material.opacity = 0.22
    clouds.position.set(0, 820, 180)
    clouds.visible = true
    group.add(clouds)
    group.userData.clouds = clouds
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.width, spec.length),
      new THREE.MeshStandardMaterial({ color: spec.water, roughness: 0.12, metalness: 0.42, transparent: true, opacity: 0.88 }),
    )
    water.rotation.x = -Math.PI / 2
    water.position.set(0, 2.2, spec.length * 0.5)
    group.add(water)
    const fall = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 220),
      new THREE.MeshStandardMaterial({ color: 0xe8f4fa, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
    )
    fall.scale.set(1, 2.6, 1)
    fall.position.set(-58, 430, 980)
    group.add(fall)
    const fall2 = fall.clone()
    fall2.position.x = -52
    fall2.rotation.y = 0.18
    group.add(fall2)
    group.userData.waterfall = fall
    const spray = new THREE.Mesh(
      new THREE.SphereGeometry(16, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xe8f0f4, transparent: true, opacity: 0.28 }),
    )
    spray.position.set(-58, 220, 980)
    group.add(spray)
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(18, 4.5, 8, 16, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x6a7068, roughness: 0.9 }),
    )
    arch.rotation.y = Math.PI / 2
    arch.position.set(0, 36, 1680)
    group.add(arch)
    const tent = new THREE.Mesh(
      new THREE.ConeGeometry(2.4, 2.6, 5),
      new THREE.MeshStandardMaterial({ color: 0xd8c070 }),
    )
    tent.position.set(-78, 210, 640)
    group.add(tent)
    const climber = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.25, 0.7, 3, 6),
      new THREE.MeshStandardMaterial({ color: 0xc45a28 }),
    )
    climber.position.set(-76, 206, 642)
    group.add(climber)
    for (let i = 0; i < 8; i++) {
      const boat = new THREE.Mesh(
        new THREE.BoxGeometry(6, 1.2, 2.2),
        new THREE.MeshStandardMaterial({ color: 0x6a4a28 }),
      )
      boat.position.set(-20 + i * 6, 2.8, 2300 + i * 18)
      group.add(boat)
    }
    for (let i = 0; i < 10; i++) {
      const house = new THREE.Mesh(
        new THREE.BoxGeometry(5, 4, 6),
        new THREE.MeshStandardMaterial({ color: 0xc8b090 }),
      )
      house.position.set(-40 + (i % 5) * 12, 8, 2680 + Math.floor(i / 5) * 14)
      group.add(house)
    }
    const meadow = new THREE.Mesh(
      new THREE.CircleGeometry(40, 16),
      new THREE.MeshStandardMaterial({ color: 0x4a7a38, roughness: 1 }),
    )
    meadow.rotation.x = -Math.PI / 2
    meadow.position.set(0, 18.2, spec.length - 80)
    group.add(meadow)
  }
  if (place === 'storm') {
    const sea = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.width * 1.4, spec.length * 1.2),
      new THREE.MeshStandardMaterial({ color: spec.water, roughness: 0.18, metalness: 0.38 }),
    )
    sea.rotation.x = -Math.PI / 2
    sea.position.set(0, 0.5, spec.length * 0.5)
    group.add(sea)
    for (let i = 0; i < 10; i++) {
      const cloud = new THREE.Mesh(
        new THREE.SphereGeometry(28 + (i % 3) * 10, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0x6a7c8c, transparent: true, opacity: 0.42, roughness: 1 }),
      )
      cloud.position.set((i % 2 ? 1 : -1) * (40 + i * 8), 180 + (i % 4) * 30, 200 + i * 220)
      cloud.scale.set(1.8, 0.55, 1.4)
      group.add(cloud)
    }
    const hailGeo = new THREE.SphereGeometry(0.08, 4, 4)
    const hail = new THREE.InstancedMesh(hailGeo, new THREE.MeshStandardMaterial({ color: 0xd8e4f0 }), 120)
    for (let i = 0; i < 120; i++) {
      dummy.position.set((Math.random() - 0.5) * 80, 40 + Math.random() * 200, Math.random() * spec.length)
      dummy.updateMatrix()
      hail.setMatrixAt(i, dummy.matrix)
    }
    group.add(hail)
    group.userData.hail = hail
    const light = new THREE.Mesh(
      new THREE.CylinderGeometry(3, 4, 28, 8),
      new THREE.MeshStandardMaterial({ color: 0xd8d0c0 }),
    )
    light.position.set(40, 14, spec.length - 260)
    group.add(light)
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffe8a0 }))
    lamp.position.set(40, 29, spec.length - 260)
    group.add(lamp)
    const carrier = new THREE.Mesh(
      new THREE.BoxGeometry(28, 4, 90),
      new THREE.MeshStandardMaterial({ color: 0x4a5560 }),
    )
    carrier.position.set(0, 3, spec.length - 80)
    group.add(carrier)
    group.userData.carrier = carrier
    const bolt = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 80, 0.4),
      new THREE.MeshBasicMaterial({ color: 0xd8e8ff }),
    )
    bolt.position.set(12, 80, 800)
    bolt.visible = false
    group.add(bolt)
    group.userData.bolt = bolt
  }
  if (place === 'city') {
    const box = new THREE.BoxGeometry(1, 1, 1)
    const mat = new THREE.MeshStandardMaterial({ color: 0x2a3340, roughness: 0.18, metalness: 0.5 })
    const inst = new THREE.InstancedMesh(box, mat, 80)
    for (let i = 0; i < 80; i++) {
      const z = 120 + (i / 80) * (spec.length - 240)
      const side = i % 2 === 0 ? -1 : 1
      const x = side * (38 + (i % 6) * 16)
      const h = 48 + (i % 9) * 14
      dummy.position.set(x, h * 0.5, z)
      dummy.scale.set(14 + (i % 4) * 3, h, 16)
      dummy.rotation.set(0, 0, 0)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    group.add(inst)
    const winMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0 })
    for (let i = 0; i < 80; i++) {
      const z = 120 + (i / 80) * (spec.length - 240)
      const side = i % 2 === 0 ? -1 : 1
      const x = side * (38 + (i % 6) * 16)
      const h = 48 + (i % 9) * 14
      for (let w = 0; w < 4; w++) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.6, 0.2), winMat)
        win.position.set(x - side * 7.2, 12 + w * 10, z)
        group.add(win)
      }
    }
    const rainGeo = new THREE.BufferGeometry()
    const rainPos = new Float32Array(240 * 3)
    for (let i = 0; i < 240; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 70
      rainPos[i * 3 + 1] = 20 + Math.random() * 180
      rainPos[i * 3 + 2] = Math.random() * spec.length
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3))
    const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0xb8c8d8, size: 0.35 }))
    group.add(rain)
    group.userData.rain = rain
    const street = new THREE.Mesh(
      new THREE.PlaneGeometry(36, spec.length),
      new THREE.MeshStandardMaterial({ color: 0x151a20, roughness: 0.12, metalness: 0.62 }),
    )
    street.rotation.x = -Math.PI / 2
    street.position.set(0, 6.05, spec.length * 0.5)
    group.add(street)
    for (let i = 0; i < 28; i++) {
      const car = new THREE.Mesh(
        new THREE.BoxGeometry(1.8, 0.7, 3.6),
        new THREE.MeshStandardMaterial({ color: i % 3 ? 0xc8c0b0 : 0x3a5068 }),
      )
      car.position.set(i % 2 ? 4 : -4, 6.5, 200 + i * 80)
      group.add(car)
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffe0a0 }))
      lamp.position.set(i % 2 ? 4.6 : -4.6, 6.7, 201 + i * 80)
      group.add(lamp)
    }
    for (let i = 0; i < 6; i++) {
      const guest = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.22, 0.7, 3, 6),
        new THREE.MeshStandardMaterial({ color: 0x8a7060 }),
      )
      guest.position.set(22, 54, 900 + i * 3)
      group.add(guest)
    }
    group.userData.guests = true
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(22, 0.4, 28),
      new THREE.MeshStandardMaterial({ color: 0x88a0b0, roughness: 0.06, metalness: 0.75, transparent: true, opacity: 0.72 }),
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
      new THREE.PlaneGeometry(280, 70),
      new THREE.MeshBasicMaterial({ color: 0x40ffa0, transparent: true, opacity: 0.2, side: THREE.DoubleSide }),
    )
    aurora.position.set(0, 200, spec.length * 0.4)
    aurora.material.opacity = 0.38
    group.add(aurora)
    group.userData.aurora = aurora
    const glow = new THREE.PointLight(0x66ccff, 1.4, 80)
    glow.position.set(0, 40, 800)
    group.add(glow)
    const avalanche = new THREE.Mesh(
      new THREE.SphereGeometry(10, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xd8eef8, roughness: 0.7 }),
    )
    avalanche.position.set(8, 80, 1400)
    group.add(avalanche)
    group.userData.avalanche = avalanche
    for (let i = 0; i < 16; i++) {
      const shard = new THREE.Mesh(
        new THREE.OctahedronGeometry(2.2, 0),
        new THREE.MeshStandardMaterial({ color: 0x9ad8f0, roughness: 0.2, metalness: 0.15, transparent: true, opacity: 0.85 }),
      )
      const z = 200 + i * 140
      shard.position.set((i % 2 ? 1 : -1) * 16, heightAt(place, 16, z) + 3, z)
      group.add(shard)
    }
  }
  if (place === 'sinkhole') {
    const lake = new THREE.Mesh(
      new THREE.CircleGeometry(46, 24),
      new THREE.MeshStandardMaterial({ color: spec.water, roughness: 0.1, metalness: 0.32 }),
    )
    lake.rotation.x = -Math.PI / 2
    lake.position.set(0, 4.2, spec.length * 0.62)
    group.add(lake)
    const steam = new THREE.Mesh(
      new THREE.CylinderGeometry(20, 28, 30, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xd8e8d0, transparent: true, opacity: 0.16, side: THREE.DoubleSide }),
    )
    steam.position.set(0, 22, spec.length * 0.62)
    group.add(steam)
    const birdGeo = new THREE.ConeGeometry(0.4, 1.2, 4)
    const birds = new THREE.InstancedMesh(birdGeo, new THREE.MeshStandardMaterial({ color: 0x2a2418 }), 48)
    for (let i = 0; i < 48; i++) {
      dummy.position.set(Math.sin(i) * 70, 54 + (i % 5), spec.length * 0.55 + Math.cos(i * 1.7) * 40)
      dummy.rotation.set(0, i, 0.4)
      dummy.updateMatrix()
      birds.setMatrixAt(i, dummy.matrix)
    }
    group.add(birds)
    group.userData.birds = birds
    for (let i = 0; i < 48; i++) {
      const z = 80 + i * 42
      const x = (i % 2 ? 1 : -1) * (42 + (i % 5) * 8)
      const y = heightAt(place, x, z)
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.5, 6, 6),
        new THREE.MeshStandardMaterial({ color: 0x4a3020 }),
      )
      trunk.position.set(x, y + 3, z)
      group.add(trunk)
      const tree = new THREE.Mesh(
        new THREE.ConeGeometry(3.6, 12, 7),
        new THREE.MeshStandardMaterial({ color: 0x1e4a24 }),
      )
      tree.position.set(x, y + 10, z)
      group.add(tree)
    }
  }
  addScaleProps(place, spec, group)
}

function addScaleProps(place, spec, group) {
  if (place === 'canyon' || place === 'sinkhole' || place === 'fjord') {
    for (let i = 0; i < 14; i++) {
      const sheep = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 6, 5),
        new THREE.MeshStandardMaterial({ color: 0xe8e0d0 }),
      )
      const z = spec.length - 360 + i * 16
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
    physics.addBox(18, 3, spec.length * 0.5, 0, 3, spec.length * 0.5)
    for (let i = 0; i < 12; i++) {
      const z = 200 + i * 180
      physics.addBox(10, 40, 10, -52, 40, z)
      physics.addBox(10, 40, 10, 52, 40, z + 40)
    }
    physics.addBox(40, 1.5, 5, 0, 28, spec.length - 220)
  }
  if (place === 'storm') {
    physics.addBox(14, 2, 45, 0, 4, spec.length - 80)
  }
  return { spec, group, sun, terrain, flash: 0 }
}

export function updatePlace(placeState, dt, time, pack) {
  const { spec, group } = placeState
  if (group.userData.train) {
    group.userData.train.position.z += 16 * dt
    if (pack && spec.packEscape === 'train' && pack.y < 18 && pack.z > 900 && pack.z < group.userData.train.position.z + 24) {
      pack.ride = group.userData.train
    }
  }
  if (group.userData.birds) {
    group.userData.birds.rotation.y += dt * 0.55
    group.userData.birds.position.y = Math.sin(time * 1.4) * 2
  }
  if (group.userData.hail) {
    group.userData.hail.position.y -= 18 * dt
    if (group.userData.hail.position.y < -40) group.userData.hail.position.y = 0
  }
  if (group.userData.rain) {
    const pos = group.userData.rain.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, pos.getY(i) - 38 * dt)
      if (pos.getY(i) < 6) pos.setY(i, 160)
    }
    pos.needsUpdate = true
  }
  if (group.userData.avalanche) {
    group.userData.avalanche.position.z += 22 * dt
    group.userData.avalanche.position.y -= 6 * dt
  }
  if (group.userData.aurora) {
    group.userData.aurora.material.opacity = 0.28 + Math.sin(time * 0.7) * 0.1
  }
  if (spec.packEscape === 'lightning') {
    placeState.flash = Math.sin(time * 7.3) > 0.9 ? 1 : 0
    if (group.userData.bolt) {
      group.userData.bolt.visible = placeState.flash > 0.5
      group.userData.bolt.position.z = 400 + ((time * 80) % (spec.length - 500))
    }
  }
}

export function spawnFor(place) {
  const spec = placeSpec(place)
  const startY =
    place === 'fjord' ? 980 :
    place === 'sinkhole' ? 420 :
    place === 'ice' ? 400 :
    place === 'city' ? 460 :
    place === 'storm' ? 520 : 540
  return {
    plane: { x: 0, y: startY + 18, z: 40 },
    pilot: { x: 0.4, y: startY, z: 48, heading: 0 },
    pack: { x: 0.2, y: startY + 1, z: 58 },
    land: { x: 0, z: spec.length - 90 },
  }
}
