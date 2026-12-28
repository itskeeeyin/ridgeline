import { GRAVITY, MASS, MAX_SPEED, RHO } from './constants.js'
import { clamp, mix } from './math.js'

export function poseFromInput(input, state) {
  const dive = clamp(input.dive)
  const flare = clamp(input.flare)
  const bank = clamp(input.bank, -1, 1)
  const reach = input.reach ? 1 : 0
  const roll = input.roll ? 1 : 0
  return { dive, flare, bank, reach, roll, packed: state.packed }
}

export function aeroForces(pose, velocity, clearance) {
  const speed = Math.hypot(velocity.x, velocity.y, velocity.z)
  const q = 0.5 * RHO * speed * speed
  const area = mix(1.85, 0.72, pose.dive) * mix(1, 1.18, pose.flare)
  const cl = 0.38 + 1.15 * pose.flare - 0.22 * pose.dive - 0.08 * Math.abs(pose.bank)
  const cd = 0.052 + 0.34 * pose.flare + 0.028 * pose.dive + 0.05 * Math.abs(pose.bank) + 0.03 * pose.reach
  let lift = q * Math.max(0.05, cl) * area
  let drag = q * cd * area
  const geBand = 14
  if (clearance < geBand && clearance > 0.4) {
    const ge = 1 + 0.42 * (1 - clearance / geBand)
    lift *= ge
    drag *= 1 / (0.82 + 0.18 * ge)
  }
  return { lift, drag, speed, area, cl, cd }
}

export function integrateFlight(body, pose, dt, clearance) {
  const { lift, drag } = aeroForces(pose, body.vel, clearance)
  const turn = pose.bank * mix(1.15, 0.55, pose.dive)
  body.heading += turn * dt
  body.bank = mix(body.bank, pose.bank * 0.95, 1 - Math.exp(-8 * dt))
  const targetGamma = mix(-0.2, -0.92, pose.dive) + pose.flare * 0.34
  body.gamma = mix(body.gamma ?? -0.22, targetGamma, 1 - Math.exp(-5 * dt))
  body.pitch = mix(body.pitch, body.gamma, 1 - Math.exp(-6 * dt))
  let speed = Math.max(12, body.speed)
  const along = GRAVITY * -Math.sin(body.gamma)
  const liftDump = (lift / MASS) * 0.015 * pose.flare
  speed += (along - drag / MASS - liftDump) * dt
  if (pose.flare) speed -= 7.5 * pose.flare * dt
  const cap = clearance < 10 ? MAX_SPEED : MAX_SPEED
  speed = clamp(speed, 16, cap)
  body.speed = speed
  const cg = Math.cos(body.gamma)
  body.vel = {
    x: Math.sin(body.heading) * speed * cg,
    y: speed * Math.sin(body.gamma),
    z: Math.cos(body.heading) * speed * cg,
  }
  if (pose.roll) body.roll += 7.5 * dt
  else body.roll = mix(body.roll, 0, 1 - Math.exp(-5 * dt))
  body.energy = Math.max(0, body.energy - pose.flare * dt * 8 - dt * 0.4)
  if (pose.dive) body.energy = Math.min(100, body.energy + dt * 3)
  return body
}

export function canopyStep(body, pose, dt) {
  const v = body.vel
  const targetSink = mix(7.6, 11.4, pose.dive) + pose.flare * 1.1
  const targetFwd = mix(15, 10, pose.flare)
  body.heading += pose.bank * 1.05 * dt
  const ch = Math.cos(body.heading)
  const sh = Math.sin(body.heading)
  v.x = mix(v.x, sh * targetFwd, 1 - Math.exp(-2.4 * dt))
  v.z = mix(v.z, ch * targetFwd, 1 - Math.exp(-2.4 * dt))
  v.y = mix(v.y, -targetSink, 1 - Math.exp(-2.8 * dt))
  body.speed = Math.hypot(v.x, v.y, v.z)
  body.pitch = mix(body.pitch, 0.15, 1 - Math.exp(-3 * dt))
  body.bank = mix(body.bank, pose.bank * 0.25, 1 - Math.exp(-4 * dt))
  body.roll = mix(body.roll, 0, 1 - Math.exp(-4 * dt))
  return body
}
