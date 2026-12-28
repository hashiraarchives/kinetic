// All seasonal options and bonuses live here. The bonus cycles every ten minutes.
export const hubConfig = {
  Classic: {
    accent: 0xffa552,
    sun: 0xffdbac,
    sky: [1, 1, 1],
    banner: 'Sun',
    decor: 'crystal',
    bonuses: [1, 2, 1],
  },
  'Lantern Festival': {
    accent: 0xff6041,
    sun: 0xffb779,
    sky: [1.06, 0.73, 0.74],
    banner: 'Flame',
    decor: 'lantern',
    bonuses: [2, 3, 1],
  },
  'Winter Frost': {
    accent: 0x81f4ff,
    sun: 0xc1e3ff,
    sky: [0.69, 0.98, 1.36],
    banner: 'Ice',
    decor: 'snow',
    bonuses: [3, 1, 2],
  },
  'Void Eclipse': {
    accent: 0xc587ff,
    sun: 0xd6adff,
    sky: [0.48, 0.33, 0.78],
    banner: 'Moon',
    decor: 'eclipse',
    bonuses: [2, 1, 3],
  },
}
export function bonus(theme, now = Date.now()) {
  const list = hubConfig[theme].bonuses
  return list[Math.floor(now / 600000) % list.length]
}
export const milestones = [
  { count: 5, title: 'Wayfinder', color: '#ffba45' },
  { count: 15, title: 'Skybound', color: '#7dfcff' },
  { count: 45, title: 'Star Chaser', color: '#ee83ff' },
  { count: 100, title: 'Eclipse', color: '#ff5280' },
]
export const batchSize = 15
export function newHunt() {
  return {
    ids: [],
    found: 0,
    total: 0,
    essence: 0,
    theme: 'Classic',
    title: '',
    trail: '',
  }
}
export function readHunt(raw) {
  const h = newHunt()
  if (!raw) return h
  for (const field of ['total', 'essence'])
    if (Number.isSafeInteger(raw[field]) && raw[field] >= 0)
      h[field] = raw[field]
  if (Object.hasOwn(hubConfig, raw.theme)) h.theme = raw.theme
  for (const m of milestones)
    if (h.total >= m.count) {
      if (raw.title === m.title) h.title = m.title
      if (raw.trail === m.color) h.trail = m.color
    }
  if (
    Array.isArray(raw.ids) &&
    raw.ids.length > 0 &&
    raw.ids.length <= batchSize &&
    raw.ids.every((n) => Number.isInteger(n) && n >= 0) &&
    new Set(raw.ids).size === raw.ids.length
  ) {
    h.ids = raw.ids
    h.found = batchSize - h.ids.length
  }
  return h
}
// Persist stable anchor indices rather than transient mesh coordinates.
export function deal(h, count, rng = Math.random) {
  if (count < batchSize) throw RangeError('Insufficient egg anchors')
  const previous = new Set(h.ids)
  const deck = Array.from({ length: count }, (_, i) => i).filter(
    (i) => !previous.has(i) || count < 2 * batchSize,
  )
  for (let i = 0; i < batchSize; i++) {
    const j = i + Math.floor(rng() * (deck.length - i))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  h.ids = deck.slice(0, batchSize)
  h.found = 0
}
export function gather(service, id, count) {
  const h = service.current.hunt
  if (!h.ids.includes(id)) return null
  h.ids = h.ids.filter((i) => i !== id)
  h.total++
  h.found++
  const found = h.found,
    complete = found === batchSize
  const reward = 2 + bonus(h.theme) + (complete ? 30 : 0)
  if (complete) {
    // Never immediately respawn an egg at the player's feet.
    h.ids = [id]
    deal(h, count)
  }
  const unlock = milestones.find((m) => m.count === h.total)
  if (unlock) {
    h.title = unlock.title
    h.trail = unlock.color
  }
  service.addEssence(reward)
  return { found, complete, reward, unlock }
}
export class RoofRun {
  constructor() {
    this.cancel()
  }
  cancel() {
    this.active = false
    this.elapsed = 0
    this.next = 0
    this.splits = []
    this.pad = -1
    this.last = 0
  }
  step(dt, p, nodes, profile) {
    if (this.active) this.elapsed += dt
    let i = p.floor
      ? nodes.findIndex(
          (n) =>
            Math.abs(n.y - p.y) < 0.12 &&
            Math.hypot(n.x - p.x, n.z - p.z) < 1.32,
        )
      : -1
    if (i === this.pad) return
    this.pad = i
    if (i < 0) return
    if (i === 0) {
      this.cancel()
      this.pad = 0
      this.active = true
      this.next = 1
      return 'start'
    }
    if (!this.active || i !== this.next) return
    this.last = this.elapsed - (this.splits.at(-1) || 0)
    this.splits.push(this.elapsed)
    this.next++
    if (i < nodes.length - 1) return 'checkpoint'
    this.active = false
    const best = profile.current.stats.roof
    const record = !best || this.elapsed < best
    if (record) profile.update({ roof: this.elapsed })
    return record ? 'record' : 'finish'
  }
}
