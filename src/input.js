import { INPUT_BUFFER_MS } from './constants.js'

const ACTIONS = ['left', 'right', 'dive', 'flare', 'roll', 'reach', 'chute']

const KEYMAP = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowDown: 'dive',
  KeyS: 'dive',
  ArrowUp: 'flare',
  KeyW: 'flare',
  Space: 'roll',
  KeyB: 'reach',
  KeyE: 'chute',
}

export class Input {
  constructor() {
    this.held = Object.fromEntries(ACTIONS.map((a) => [a, false]))
    this.keyHeld = Object.fromEntries(ACTIONS.map((a) => [a, false]))
    this.tapHeld = Object.fromEntries(ACTIONS.map((a) => [a, false]))
    this.pressedAt = Object.fromEntries(ACTIONS.map((a) => [a, 0]))
    this.consumed = Object.fromEntries(ACTIONS.map((a) => [a, 0]))
    this.axis = { x: 0, y: 0 }
    this.touch = { left: null, right: null }
    this.lastEvent = 0
    this.bind()
  }

  bind() {
    const down = (code) => {
      const action = KEYMAP[code]
      if (!action) return
      this.held[action] = true
      this.keyHeld[action] = true
      this.pressedAt[action] = performance.now()
      this.lastEvent = this.pressedAt[action]
    }
    const up = (code) => {
      const action = KEYMAP[code]
      if (!action) return
      this.keyHeld[action] = false
      this.held[action] = false
    }
    window.addEventListener('keydown', (e) => {
      if (KEYMAP[e.code]) e.preventDefault()
      down(e.code)
    })
    window.addEventListener('keyup', (e) => up(e.code))
    window.addEventListener('blur', () => {
      for (const a of ACTIONS) {
        this.held[a] = false
        this.keyHeld[a] = false
        this.tapHeld[a] = false
      }
    })

    const canvas = document.getElementById('view')
    const point = (e) => {
      const t = e.changedTouches ? e.changedTouches[0] : e
      return { x: t.clientX, y: t.clientY, id: t.identifier ?? 0 }
    }
    const start = (e) => {
      if (!e.changedTouches && e.pointerType === 'mouse') return
      e.preventDefault()
      for (const t of e.changedTouches || [e]) {
        const p = { x: t.clientX, y: t.clientY, id: t.identifier ?? 0, ox: t.clientX, oy: t.clientY }
        if (p.x < window.innerWidth * 0.5) this.touch.left = p
        else this.touch.right = p
      }
    }
    const move = (e) => {
      if (!this.touch.left && !this.touch.right) return
      e.preventDefault()
      for (const t of e.changedTouches || [e]) {
        const id = t.identifier ?? 0
        if (this.touch.left && this.touch.left.id === id) {
          this.touch.left.x = t.clientX
          this.touch.left.y = t.clientY
        }
        if (this.touch.right && this.touch.right.id === id) {
          this.touch.right.x = t.clientX
          this.touch.right.y = t.clientY
        }
      }
    }
    const end = (e) => {
      for (const t of e.changedTouches || [e]) {
        const id = t.identifier ?? 0
        if (this.touch.left && this.touch.left.id === id) this.touch.left = null
        if (this.touch.right && this.touch.right.id === id) {
          const dx = t.clientX - this.touch.right.ox
          const dy = t.clientY - this.touch.right.oy
          const now = performance.now()
          if (Math.hypot(dx, dy) < 24) {
            if (t.clientY < window.innerHeight * 0.38) this.tap('roll', now)
            else if (t.clientY < window.innerHeight * 0.7) this.tap('reach', now)
            else this.tap('chute', now)
          } else if (dy > 40) this.tap('chute', now)
          else if (dy < -40) this.tap('reach', now)
          else this.tap('roll', now)
          this.touch.right = null
        }
      }
    }
    canvas.addEventListener('touchstart', start, { passive: false })
    canvas.addEventListener('touchmove', move, { passive: false })
    canvas.addEventListener('touchend', end)
    canvas.addEventListener('touchcancel', end)
  }

  tap(action, now = performance.now()) {
    this.held[action] = true
    this.tapHeld[action] = true
    this.pressedAt[action] = now
    this.lastEvent = now
    setTimeout(() => {
      this.tapHeld[action] = false
      this.held[action] = this.keyHeld[action]
    }, 90)
  }

  pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : []
    const pad = [...pads].find(Boolean)
    if (!pad) {
      for (const a of ACTIONS) this.held[a] = this.keyHeld[a] || this.tapHeld[a]
      return
    }
    const ax = pad.axes[0] || 0
    const ay = pad.axes[1] || 0
    this.axis.x = Math.abs(ax) > 0.18 ? ax : 0
    this.axis.y = Math.abs(ay) > 0.18 ? ay : 0
    const now = performance.now()
    const set = (action, on) => {
      if (on && !this.held[action]) this.pressedAt[action] = now
      this.held[action] = on || this.keyHeld[action] || this.tapHeld[action]
    }
    set('roll', !!pad.buttons[0]?.pressed)
    set('reach', !!pad.buttons[1]?.pressed)
    set('chute', !!(pad.buttons[2]?.pressed || pad.buttons[3]?.pressed))
    set('left', !!pad.buttons[14]?.pressed)
    set('right', !!pad.buttons[15]?.pressed)
    set('flare', !!pad.buttons[12]?.pressed || ay < -0.18)
    set('dive', !!pad.buttons[13]?.pressed || ay > 0.18)
  }

  sample() {
    this.pollGamepad()
    const now = performance.now()
    let x = this.axis.x
    let y = this.axis.y
    if (this.held.left) x -= 1
    if (this.held.right) x += 1
    if (this.held.dive) y += 1
    if (this.held.flare) y -= 1
    if (this.touch.left) {
      const dx = (this.touch.left.x - this.touch.left.ox) / 70
      const dy = (this.touch.left.y - this.touch.left.oy) / 70
      x += Math.max(-1, Math.min(1, dx))
      y += Math.max(-1, Math.min(1, dy))
    }
    x = Math.max(-1, Math.min(1, x))
    y = Math.max(-1, Math.min(1, y))
    return {
      bank: x,
      dive: Math.max(0, y),
      flare: Math.max(0, -y),
      roll: this.consume('roll', now) || this.held.roll || this.buffered('roll', now),
      reach: this.held.reach || this.buffered('reach', now),
      chute: this.consume('chute', now) || this.buffered('chute', now),
      now,
    }
  }

  buffered(action, now) {
    return now - this.pressedAt[action] <= INPUT_BUFFER_MS
  }

  consume(action, now) {
    if (this.held[action] || this.buffered(action, now)) {
      if (this.consumed[action] !== this.pressedAt[action]) {
        this.consumed[action] = this.pressedAt[action]
        return true
      }
    }
    return false
  }
}

export function inputLatencyBudgetMs() {
  return { response: 50, buffer: INPUT_BUFFER_MS }
}
