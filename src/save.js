import { SAVE_KEY } from './constants.js'

const defaults = () => ({
  bestHeight: null,
  gear: { suit: 'navy', visor: 'mirror', unlocked: ['navy'] },
  reduceMotion: false,
  lastPlace: 0,
  jumps: 0,
})

export function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return defaults()
    return { ...defaults(), ...JSON.parse(raw) }
  } catch {
    return defaults()
  }
}

export function writeSave(data) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data))
  } catch {
    /* private mode */
  }
}

export function recordLanding(save, openHeight) {
  if (openHeight == null || !Number.isFinite(openHeight)) return save
  const next = { ...save, jumps: (save.jumps || 0) + 1 }
  if (next.bestHeight == null || openHeight < next.bestHeight) next.bestHeight = openHeight
  if (next.bestHeight != null && next.bestHeight < 80 && !next.gear.unlocked.includes('dusk')) {
    next.gear = { ...next.gear, unlocked: [...next.gear.unlocked, 'dusk'] }
  }
  if (next.bestHeight != null && next.bestHeight < 40 && !next.gear.unlocked.includes('ice')) {
    next.gear = { ...next.gear, unlocked: [...next.gear.unlocked, 'ice'] }
  }
  if (next.bestHeight != null && next.bestHeight < 80) next.gear = { ...next.gear, visor: 'smoke' }
  writeSave(next)
  return next
}
