export class AudioBus {
  constructor() {
    this.ctx = null
    this.muted = false
    this.master = null
    this.wind = null
    this.musicOn = false
    this.packTimer = 0
  }

  async unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') await this.ctx.resume()
      return
    }
    const ctx = new AudioContext()
    this.ctx = ctx
    this.master = ctx.createGain()
    this.master.gain.value = 0.22
    this.master.connect(ctx.destination)
    this.startWind()
    this.startMusic()
  }

  setMuted(muted) {
    this.muted = muted
    if (this.master) this.master.gain.value = muted ? 0 : 0.22
  }

  startWind() {
    const ctx = this.ctx
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 420
    const gain = ctx.createGain()
    gain.gain.value = 0.0001
    src.connect(filter)
    filter.connect(gain)
    gain.connect(this.master)
    src.start()
    this.wind = { filter, gain }
  }

  startMusic() {
    this.musicOn = true
    this.musicGain = this.ctx.createGain()
    this.musicGain.gain.value = 0.18
    this.musicGain.connect(this.master)
    this.scheduleMusic(this.ctx.currentTime + 0.05)
  }

  scheduleMusic(when) {
    if (!this.musicOn || !this.ctx) return
    const notes = [110, 130.8, 146.8, 164.8, 146.8, 130.8]
    notes.forEach((freq, i) => {
      this.tone(freq, when + i * 0.7, 0.65, 'sine', 0.07, this.musicGain)
      this.tone(freq * 2, when + i * 0.7 + 0.12, 0.2, 'triangle', 0.03, this.musicGain)
    })
    const next = when + notes.length * 0.7
    const delay = Math.max(0, (next - this.ctx.currentTime - 0.2) * 1000)
    this.musicTimer = setTimeout(() => this.scheduleMusic(next), delay)
  }

  tone(freq, when, dur, type, vol, dest) {
    const ctx = this.ctx
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.value = freq
    g.gain.setValueAtTime(0.0001, when)
    g.gain.exponentialRampToValueAtTime(vol, when + 0.04)
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur)
    osc.connect(g)
    g.connect(dest || this.master)
    osc.start(when)
    osc.stop(when + dur + 0.02)
  }

  stopMusic() {
    this.musicOn = false
    clearTimeout(this.musicTimer)
    if (this.musicGain) this.musicGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05)
  }

  setFlight(speed, clearance, packDist, nearGround) {
    if (!this.ctx || !this.wind) return
    const t = this.ctx.currentTime
    const wind = Math.min(1, speed / 70)
    this.wind.gain.gain.setTargetAtTime(0.04 + wind * 0.18, t, 0.08)
    this.wind.filter.frequency.setTargetAtTime(280 + wind * 900, t, 0.1)
    this.packTimer -= 1 / 60
    if (this.packTimer <= 0 && packDist != null) {
      const close = Math.max(0, 1 - packDist / 80)
      this.tone(620, t, 0.12, 'sine', 0.05 + close * 0.04)
      this.tone(740, t + 0.14, 0.12, 'sine', 0.04 + close * 0.04)
      this.packTimer = mixWait(packDist)
    }
    if (nearGround && Math.random() < 0.04) this.tone(48, t, 0.08, 'sine', 0.08)
  }

  canopyChord() {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    ;[196, 246.9, 293.7, 392].forEach((f, i) => this.tone(f, t + i * 0.03, 1.4, 'sine', 0.08))
  }

  click() {
    if (!this.ctx) return
    this.tone(180, this.ctx.currentTime, 0.05, 'square', 0.04)
  }
}

function mixWait(dist) {
  return Math.max(0.28, Math.min(1.4, dist / 50))
}
