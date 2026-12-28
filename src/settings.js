const STORAGE_KEY = 'kinetic.settings.v2'
const LEGACY_KEY = 'kinetic.settings.v1'

const defaults = {
  sensitivity: 1,
  invertY: false,
  fov: 80,
  shadows: true,
  ghost: true,
  welcomed: false,
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

export class SettingsService {
  data = { ...defaults }
  constructor() {
    this.load()
  }
  load() {
    try {
      let raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
      let migrated = false
      if (!raw) {
        raw = JSON.parse(localStorage.getItem(LEGACY_KEY) || 'null')
        migrated = !!raw
      }
      if (!raw || typeof raw !== 'object') return
      if (Number.isFinite(raw.sensitivity))
        this.data.sensitivity = clamp(raw.sensitivity, 0.25, 3)
      // Migrate old untouched default 62° up to the new 80° standard FOV
      if (Number.isFinite(raw.fov) && !(migrated && raw.fov === 62))
        this.data.fov = clamp(raw.fov, 60, 105)
      if (typeof raw.invertY === 'boolean') this.data.invertY = raw.invertY
      if (typeof raw.shadows === 'boolean') this.data.shadows = raw.shadows
      if (typeof raw.ghost === 'boolean') this.data.ghost = raw.ghost
      if (typeof raw.welcomed === 'boolean') this.data.welcomed = raw.welcomed
      if (migrated) this.save()
    } catch {}
  }
  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data))
    } catch {}
  }
  set(key, value) {
    if (!Object.hasOwn(defaults, key)) return
    if (key === 'sensitivity') this.data[key] = clamp(Number(value) || 1, 0.25, 3)
    else if (key === 'fov') this.data[key] = clamp(Number(value) || 80, 60, 105)
    else this.data[key] = !!value
    this.save()
  }
  reset() {
    this.data = { ...defaults, welcomed: true }
    this.save()
  }
  apply(game, sun, renderer) {
    if (game?.player) {
      game.player.sensitivity = this.data.sensitivity
      game.player.invertY = this.data.invertY
      game.player.baseFov = this.data.fov
    }
    if (sun) sun.castShadow = this.data.shadows
    if (renderer?.shadowMap) {
      renderer.shadowMap.enabled = this.data.shadows
      if (renderer.isWebGLRenderer) renderer.shadowMap.needsUpdate = true
    }
  }
}

export const settings = new SettingsService()

export function settingsPanel({ el, btn, grid, game, sun, r, menu, resume, panel }) {
  const d = settings.data
  el('p', 'Preferences save automatically on this device.')

  const sensLabel = el(
    'label',
    'MOUSE SENSITIVITY · ' + Math.round(d.sensitivity * 100) + '%',
  )
  const sens = el('input', '', sensLabel)
  sens.type = 'range'
  sens.min = 25
  sens.max = 300
  sens.step = 5
  sens.value = Math.round(d.sensitivity * 100)
  sens.oninput = () => {
    settings.set('sensitivity', sens.value / 100)
    sensLabel.firstChild.textContent =
      'MOUSE SENSITIVITY · ' + Math.round(settings.data.sensitivity * 100) + '%'
    settings.apply(game, sun, r)
  }

  const fovLabel = el('label', 'FIELD OF VIEW · ' + Math.round(d.fov) + '°')
  const fov = el('input', '', fovLabel)
  fov.type = 'range'
  fov.min = 60
  fov.max = 105
  fov.step = 1
  fov.value = Math.round(d.fov)
  fov.oninput = () => {
    settings.set('fov', Number(fov.value))
    fovLabel.firstChild.textContent =
      'FIELD OF VIEW · ' + Math.round(settings.data.fov) + '°'
    settings.apply(game, sun, r)
  }

  const toggles = el('div', '')
  toggles.className = 'fields'
  for (const [key, title] of [
    ['invertY', 'Invert vertical mouse look'],
    ['shadows', 'Dynamic shadows (WebGL)'],
    ['ghost', 'Speedrun ghost runner'],
  ]) {
    const row = el('label', title, toggles)
    const box = el('input', '', row)
    box.type = 'checkbox'
    box.checked = d[key]
    box.onchange = () => {
      settings.set(key, box.checked)
      settings.apply(game, sun, r)
    }
  }

  const g = grid()
  btn(
    'Reset defaults',
    () => {
      settings.reset()
      settings.apply(game, sun, r)
      menu('settings')
    },
    g,
  )
  btn('Back', () => menu('pause'), g)
  btn('Resume', () => resume(), panel, true)
}
