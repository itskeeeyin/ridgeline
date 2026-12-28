import { aeroForces, canopyStep, integrateFlight, poseFromInput } from './src/flight.js'
import { INPUT_BUFFER_MS, MAX_SPEED, PURE_RED } from './src/constants.js'
import { inputLatencyBudgetMs } from './src/input.js'
import { heightAt, placeSpec, PLACE_ORDER } from './src/places.js'
import { recordLanding } from './src/save.js'
import initJolt from 'jolt-physics'

let passed = 0
let failed = 0
function assert(name, cond, detail = '') {
  if (cond) {
    passed++
    console.log('ok', name)
  } else {
    failed++
    console.error('FAIL', name, detail)
  }
}

const body = () => ({
  vel: { x: 0, y: -12, z: 40 },
  heading: 0,
  bank: 0,
  pitch: -0.2,
  roll: 0,
  speed: 42,
  energy: 80,
})

{
  const dive = body()
  const flare = body()
  for (let i = 0; i < 90; i++) {
    integrateFlight(dive, poseFromInput({ dive: 1, flare: 0, bank: 0, reach: false, roll: false }, {}), 1 / 60, 80)
    integrateFlight(flare, poseFromInput({ dive: 0, flare: 1, bank: 0, reach: false, roll: false }, {}), 1 / 60, 80)
  }
  assert('dive faster than flare', dive.speed > flare.speed, `${dive.speed} vs ${flare.speed}`)
  assert('speed cap 280 km/h', dive.speed <= MAX_SPEED + 0.01, String(dive.speed))
  const expectVz = Math.cos(dive.heading) * dive.speed * Math.cos(dive.gamma)
  assert('dive keeps forward speed', Math.abs(dive.vel.z - expectVz) < 0.05, `${dive.vel.z} vs ${expectVz}`)
}

{
  const glide = body()
  glide.speed = 46
  glide.gamma = -0.2
  for (let i = 0; i < 240; i++) {
    integrateFlight(glide, poseFromInput({ dive: 0, flare: 0, bank: 0, reach: false, roll: false }, {}), 1 / 60, 80)
  }
  assert('glide holds chase speed', glide.speed > 44 && glide.speed < 58, String(glide.speed))
}

{
  const high = aeroForces({ dive: 0.2, flare: 0, bank: 0, reach: 0 }, { x: 0, y: -10, z: 50 }, 40)
  const low = aeroForces({ dive: 0.2, flare: 0, bank: 0, reach: 0 }, { x: 0, y: -10, z: 50 }, 3)
  assert('ground effect raises lift', low.lift > high.lift)
}

{
  const b = body()
  b.vel = { x: 0, y: -6, z: 16 }
  canopyStep(b, { dive: 0, flare: 0.2, bank: 0 }, 1 / 60)
  assert('canopy still flies forward', b.vel.z > 0)
}

assert('pure red pack colour', PURE_RED === 0xff0000)
assert('six places', PLACE_ORDER.length === 6)
assert('canyon walls rise', heightAt('canyon', 80, 400) > heightAt('canyon', 0, 400) + 200)
assert('canyon corridor stays open', heightAt('canyon', 0, 400) < 30)
assert('input buffer 120 ms', INPUT_BUFFER_MS === 120)
assert('response budget 50 ms', inputLatencyBudgetMs().response === 50)
assert('canyon duration in range', placeSpec('canyon').duration >= 40 && placeSpec('canyon').duration <= 70)
assert('fjord cliff is a wall', heightAt('fjord', 140, 400) > heightAt('fjord', 0, 400) + 400)
assert('ice crevasse walls rise', heightAt('ice', 40, 400) > heightAt('ice', 0, 400) + 150)
assert('sinkhole drops', heightAt('sinkhole', 0, placeSpec('sinkhole').length * 0.62) < heightAt('sinkhole', 80, 200) - 20)
assert('each place lasts 40 to 70s', PLACE_ORDER.every((id) => placeSpec(id).duration >= 40 && placeSpec(id).duration <= 70))
assert('later places are harder', placeSpec('sinkhole').difficulty > placeSpec('canyon').difficulty)
assert('catch slowdown is half a second', (await import('./src/constants.js')).CATCH_SLOW_S === 0.5)
assert('retry under a second', (await import('./src/constants.js')).RETRY_MS < 1000)

{
  const save = recordLanding({ bestHeight: 90, gear: { suit: 'navy', visor: 'mirror', unlocked: ['navy'] }, jumps: 0 }, 55)
  assert('lower open improves record', save.bestHeight === 55)
}

{
  const Jolt = await initJolt()
  assert('jolt boots', typeof Jolt.JoltInterface === 'function')
}

console.log(`\n${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
