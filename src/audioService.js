// Procedural Web Audio. Scheduling uses the audio clock, independent of frame rate.
const clamp = (n) => Math.max(0, Math.min(1, n))
const chords = [
  [146.83, 220, 277.18, 329.63],
  [130.81, 196, 293.66, 349.23],
  [174.61, 220, 261.63, 329.63],
  [110, 164.81, 246.94, 293.66],
]
export class AudioService {
  constructor() {
    this.levels = { master: 0.6, music: 0.38, sfx: 0.67, mute: false }
    try {
      const saved = JSON.parse(localStorage.getItem('kinetic.mix'))
      if (saved) {
        for (const k of ['master', 'music', 'sfx'])
          if (Number.isFinite(saved[k])) this.levels[k] = clamp(saved[k])
        this.levels.mute = saved.mute === true
      }
    } catch {}
  }
  unlock() {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Context) return false
    try {
      if (!this.ctx) {
        const c = (this.ctx = new Context())
        this.master = c.createGain()
        this.master.connect(c.destination)
        for (const k of ['sfx', 'music']) {
          this[k] = c.createGain()
          this[k].connect(this.master)
        }
        this.filter = c.createBiquadFilter()
        this.filter.frequency.value = 720
        this.filter.connect(this.music)
        this.buffer = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
        const data = this.buffer.getChannelData(0)
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
        this.wind = c.createGain()
        this.wind.gain.value = 0
        this.wind.connect(this.sfx)
        this.air = c.createBiquadFilter()
        this.air.frequency.value = 630
        this.air.connect(this.wind)
        const gust = c.createBufferSource()
        gust.buffer = this.buffer
        gust.loop = true
        gust.connect(this.air)
        gust.start()
        this.beat = 0
        this.next = c.currentTime + 0.04
        this.mix()
      }
      if (this.ctx.state === 'suspended') this.ctx.resume()?.catch(() => {})
      return true
    } catch {
      return false
    }
  }
  mix() {
    const c = this.ctx
    if (!c) return
    for (const k of ['master', 'sfx', 'music']) {
      const param = this[k].gain
      param.setTargetAtTime(
        k === 'master' && this.levels.mute ? 0 : this.levels[k],
        c.currentTime,
        0.022,
      )
    }
  }
  set(k, value) {
    this.levels[k] = k === 'mute' ? !!value : clamp(value)
    this.mix()
    try {
      localStorage.setItem('kinetic.mix', JSON.stringify(this.levels))
    } catch {}
  }
  tone(
    hz,
    level,
    length,
    delay = 0,
    type = 'sine',
    bus = this.sfx,
    end = hz,
    attack = 0.009,
  ) {
    if (!this.ctx) return
    const c = this.ctx,
      t = c.currentTime + delay,
      o = c.createOscillator(),
      env = c.createGain()
    o.type = type
    o.frequency.setValueAtTime(hz, t)
    if (end !== hz) o.frequency.exponentialRampToValueAtTime(end, t + length)
    env.gain.setValueAtTime(0.00001, t)
    env.gain.linearRampToValueAtTime(level, t + attack)
    env.gain.exponentialRampToValueAtTime(0.00001, t + length)
    o.connect(env)
    env.connect(bus)
    o.start(t)
    o.stop(t + length + 0.01)
  }
  noise(hz, length, volume, bus = this.sfx, delay = 0) {
    if (!this.ctx) return
    const c = this.ctx,
      t = c.currentTime + delay,
      src = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain()
    src.buffer = this.buffer
    f.type = 'bandpass'
    f.frequency.setValueAtTime(hz, t)
    f.frequency.exponentialRampToValueAtTime(hz * 0.38, t + length)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(volume, t + length * 0.13)
    g.gain.exponentialRampToValueAtTime(0.00001, t + length)
    src.connect(f)
    f.connect(g)
    g.connect(bus)
    src.start(t, Math.random())
    src.stop(t + length)
  }
  movement(type, b) {
    if (!this.ctx) return
    if (type === 'impact' || type === 'step') {
      const hard = type === 'impact',
        pitch = 0.88 + Math.random() * 0.26,
        rail = b?.kind === 3,
        mat = b?.kind === 7
      this.noise(
        (rail ? 3300 : mat ? 340 : 1060) * pitch,
        hard ? 0.25 : 0.12,
        hard ? 0.48 : 0.24,
      )
      this.tone(
        (rail ? 750 : mat ? 85 : 139) * pitch,
        hard ? 0.16 : 0.07,
        rail ? 0.23 : 0.135,
        0,
        'sine',
        this.sfx,
        rail ? 580 : 58,
      )
    } else if (['double', 'dash', 'Vault', 'skyjump'].includes(type)) {
      this.noise(type === 'dash' ? 1900 : type === 'skyjump' ? 2400 : 940, 0.31, 0.5)
      if (type === 'double')
        this.tone(224, 0.072, 0.33, 0, 'sine', this.sfx, 650)
      if (type === 'skyjump') {
        this.tone(320, 0.11, 0.36, 0, 'triangle', this.sfx, 980)
        this.tone(640, 0.08, 0.28, 0.03, 'sine', this.sfx, 1320)
      }
    } else if (type === 'bounce') {
      this.tone(160, 0.18, 0.32, 0, 'sine', this.sfx, 740)
      this.tone(240, 0.1, 0.25, 0.04, 'triangle', this.sfx, 880)
      this.noise(1200, 0.16, 0.28)
    } else if (type === 'net' || type === 'prone') {
      this.noise(type === 'net' ? 680 : 420, 0.14, 0.22)
    }
  }
  chime(type) {
    const notes =
      {
        near: [1280],
        egg: [742, 1113, 1484],
        start: [330, 660],
        checkpoint: [493, 740],
        finish: [440, 554, 660, 880],
        record: [523, 784, 988, 1046, 1568],
      }[type] || []
    notes.forEach((hz, i) =>
      this.tone(hz, type === 'near' ? 0.031 : 0.115, 0.65, i * 0.073),
    )
  }
  playCombatSfx(type) {
    if (!this.ctx) return
    const glide = (a, b, t, volume = 0.12, wave = 'triangle', delay = 0) =>
      this.tone(a, volume, t, delay, wave, this.sfx, b)
    switch (type) {
      case 'draw':
        for (let i = 0; i < 5; i++)
          glide(131 + i * 27, 175 + i * 30, 0.1, 0.058, 'triangle', 0.081 * i)
        break
      case 'bow':
        glide(480, 103, 0.2)
        break
      case 'arrow':
        glide(1940, 701, 0.37, 0.057, 'sine')
        this.noise(3240, 0.18, 0.18)
        break
      case 'crit':
        glide(990, 1150, 0.24)
        glide(1480, 1710, 0.33, 0.09, 'sine', 0.049)
        break
      case 'loot':
        this.chime('record')
        break
      case 'hit':
        glide(2010, 660, 0.056, 0.16)
        glide(145, 50, 0.15, 0.15)
        break
      case 'Golem':
        glide(58, 154, 1.1, 0.24)
        this.noise(188, 0.9, 0.22)
        break
      case 'Sentinel':
        glide(317, 1212, 0.88, 0.09, 'sine')
        break
      case 'Stalker':
        glide(210, 60, 0.4, 0.17)
        this.noise(501, 0.32, 0.28)
        break
      case 'slam':
        glide(112, 29, 0.46, 0.3)
        this.noise(182, 0.44, 0.51)
        break
      case 'thrust':
        this.noise(1900, 0.16, 0.42)
        break
      case 'slash':
        this.noise(2930, 0.19, 0.41)
        glide(500, 125, 0.16)
        break
      case 'throw':
        this.noise(1010, 0.32, 0.48)
        glide(647, 126, 0.28)
        break
      case 'parry':
        glide(1180, 1240, 0.42, 0.16, 'triangle')
        glide(1775, 1690, 0.52, 0.12, 'sine', 0.012)
        glide(2640, 2410, 0.36, 0.08, 'sine', 0.02)
        this.noise(4200, 0.09, 0.34)
        break
      case 'guard':
        glide(260, 92, 0.16, 0.2, 'triangle')
        this.noise(920, 0.12, 0.3)
        break
      case 'finisher':
        this.noise(3400, 0.24, 0.46)
        glide(680, 170, 0.22, 0.15, 'triangle')
        break
      case 'jab':
        this.noise(2600, 0.075, 0.24)
        glide(380, 145, 0.08, 0.08, 'triangle')
        break
      case 'cross':
        this.noise(2050, 0.105, 0.34)
        glide(310, 96, 0.11, 0.12, 'triangle')
        break
      case 'hook':
        this.noise(1650, 0.125, 0.38)
        glide(360, 88, 0.125, 0.13, 'triangle')
        break
      case 'uppercut':
        this.noise(2250, 0.15, 0.42)
        glide(155, 430, 0.135, 0.14, 'triangle')
        glide(250, 74, 0.145, 0.14, 'triangle', 0.025)
        break
      case 'punchHit':
        glide(185, 48, 0.115, 0.22, 'triangle')
        this.noise(1420, 0.055, 0.28)
        break
      case 'tileTick':
        glide(780, 520, 0.045, 0.06, 'sine')
        break
      case 'tileDrop':
        glide(210, 62, 0.13, 0.12, 'triangle')
        this.noise(680, 0.09, 0.16)
        break
      case 'boss':
        glide(110, 108, 1.35, 0.18, 'sawtooth')
        glide(164.8, 162, 1.35, 0.12, 'triangle', 0.06)
        glide(220, 218, 1.2, 0.09, 'sine', 0.12)
        break
    }
  }
  update(game) {
    const c = this.ctx
    if (!c || c.state !== 'running') return
    const t = c.currentTime,
      speed = game.paused ? 0 : game.player.speed
    const mode = game.adventure
      ? 'hunt'
      : game.play || game.training || game.rooftop?.race.active
        ? 'run'
        : 'air'
    const intensity = game.paused
      ? 0
      : mode === 'hunt'
        ? game.combat.delay > 0
          ? 0.1
          : 1
        : clamp((speed - 6) / 4)
    this.wind.gain.setTargetAtTime(clamp((speed - 3) / 12) * 0.2, t, 0.12)
    this.air.frequency.setTargetAtTime(390 + speed * 80, t, 0.09)
    this.filter.frequency.setTargetAtTime(750 + intensity * 3300, t, 0.32)
    if (this.next < t || this.mode !== mode) {
      this.mode = mode
      this.beat = 0
      this.next = t + 0.035
    }
    const spacing = mode === 'air' ? 0.46 : mode === 'hunt' ? 0.227 : 0.265
    while (this.next < t + 0.21) {
      const n = this.beat++,
        chord = chords[Math.floor(n / 16) % 4],
        delay = this.next - t
      this.next += spacing
      if (this.levels.mute || !this.levels.music) continue
      if (n % 8 === 0)
        for (const root of chord)
          this.tone(
            root,
            0.082,
            spacing * 14,
            delay,
            'sine',
            this.filter,
            root * 1.002,
            spacing * 2,
          )
      if (mode === 'air' && n % 3 === 1)
        this.tone(
          chord[(n * 3) % 4] * 2,
          0.046,
          1.68,
          delay,
          'sine',
          this.filter,
        )
      if (mode !== 'air') {
        if (n % 2 === 0)
          this.tone(
            chord[n % 8 === 6 ? 1 : 0] / 2,
            0.065 + intensity * 0.09,
            0.36,
            delay,
            'triangle',
            this.filter,
          )
        if (n % 4 === 0 || (n % 8 === 5 && intensity > 0.52))
          this.tone(
            126,
            0.05 + intensity * 0.23,
            0.23,
            delay,
            'sine',
            this.music,
            38,
          )
        if (n % 2)
          this.noise(5400, 0.105, 0.015 + intensity * 0.145, this.filter, delay)
      }
    }
  }
}
export const audio = new AudioService()
export const playCombatSfx = (type) => audio.playCombatSfx(type)
export function mixer(el, grid, btn) {
  const g = grid()
  for (const key of ['master', 'music', 'sfx']) {
    const label = el('label', key.toUpperCase(), g),
      slider = el('input', '', label)
    slider.type = 'range'
    slider.min = 0
    slider.max = 100
    slider.value = Math.round(audio.levels[key] * 100)
    slider.oninput = () => audio.set(key, slider.value / 100)
  }
  const mute = el('button', audio.levels.mute ? 'Unmute' : 'Mute', g)
  mute.onclick = () => {
    audio.set('mute', !audio.levels.mute)
    mute.textContent = audio.levels.mute ? 'Unmute' : 'Mute'
  }
}
