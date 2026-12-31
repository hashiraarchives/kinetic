// Multi-Level Parkour Campaign (6 Levels), Dynamic Obstacles, Star Shards,
// Medal Tiers, and Visible Hub Trophies + Permanent Hub Perks.
import {
  T,
  group,
  box,
  mesh,
  scene,
  park,
  parkBlocks,
  route as summitRoute,
  dark,
  tile,
  white,
  orange,
  texture,
} from './world.js'
import { hub } from './hub.js'
import { inside } from './physics.js'
import { profiles } from './profileService.js'
import { audio } from './audioService.js'

const { sin, cos, abs, min, max, hypot, PI } = Math

export const MEDAL_ORDER = ['', 'bronze', 'silver', 'gold', 'ace']
export const MEDAL_INFO = {
  bronze: { label: 'Bronze', icon: '🥉', color: '#e69d5c', bonus: 10 },
  silver: { label: 'Silver', icon: '🥈', color: '#d7e2f2', bonus: 20 },
  gold: { label: 'Gold', icon: '🥇', color: '#ffd24d', bonus: 35 },
  ace: { label: 'Kinetic Ace', icon: '✦', color: '#64ffe6', bonus: 55 },
}

// Clear, tangible bonuses unlocked from Play Star Shards & Medals that directly apply in the Hub!
export const HUB_BONUSES = [
  {
    id: 'stride',
    stars: 3,
    icon: '⚡',
    name: 'Hub Runner Stride',
    desc: '+15% faster sprint & golden speed surge across the Hub Plaza',
  },
  {
    id: 'magnet',
    stars: 6,
    icon: '✨',
    name: 'Essence Magnet',
    desc: '+25% bonus Essence from Hub Eggs, Play runs, Colosseum & Sumo',
  },
  {
    id: 'skyhop',
    stars: 10,
    icon: '💨',
    name: 'Hub Sky-Hop',
    desc: '+1 extra mid-air jump in the Hub for rooftop & Skyline shortcuts',
  },
  {
    id: 'crown',
    stars: 14,
    icon: '👑',
    name: 'Champion Crown & Aura',
    desc: 'Wearable 3D golden Champion Crown visible in Hub, Wardrobe & Multiplayer',
  },
]

export const PLAY_LEVELS = [
  {
    id: 'summit',
    num: '01',
    name: 'Summit Classic',
    diff: '★☆☆☆',
    tag: 'Classic Jumps & Side-Rails',
    desc: 'Sprint the original 5-checkpoint summit run and snag 3 risk/reward Star Shards on the outer rail decks.',
    par: { ace: 8.5, gold: 12.0, silver: 17.0, bronze: 28.0 },
    clearBonus: 20,
    voidY: -5,
    stars: [
      [-8, 1.35, -6],
      [8.5, 2.0, -13],
      [-7, 3.15, -25],
    ],
  },
  {
    id: 'vault_alley',
    num: '02',
    name: 'Vault Alley',
    diff: '★★☆☆',
    tag: '8 CPs · Winding S-Curve · Overpass · Ducts',
    desc: 'Race a sweeping S-curve courtyard with dual rooftop lanes, directional speed boosts, crawl ducts (X), and an elevated overpass.',
    par: { ace: 28.0, gold: 37.0, silver: 50.0, bronze: 75.0 },
    clearBonus: 30,
    voidY: -6,
  },
  {
    id: 'wallrun_gorge',
    num: '03',
    name: 'Neon Wall-Run Gorge',
    diff: '★★★☆',
    tag: '8 CPs · Canyon Switchbacks · Cross-Gorge Bridges',
    desc: 'Chain multi-axis wall-runs (E), cross a sprawling gorge via shuttles and cliff spurs, scale rope nets, and return overhead.',
    par: { ace: 33.0, gold: 44.0, silver: 60.0, bronze: 88.0 },
    clearBonus: 38,
    voidY: -7.5,
  },
  {
    id: 'crumble_skyway',
    num: '04',
    name: 'Crumble Skyway',
    diff: '★★★☆',
    tag: '9 CPs · 3-Lane Archipelago · Shatter Loop',
    desc: 'Navigate a broad 3-lane crumbling archipelago, drop onto lower bounce decks, and cascade back up across floating TNT sky-bridges.',
    par: { ace: 36.0, gold: 48.0, silver: 65.0, bronze: 95.0 },
    clearBonus: 46,
    voidY: -8,
  },
  {
    id: 'pendulum_spire',
    num: '05',
    name: 'Pendulum Spire',
    diff: '★★★★',
    tag: '9 CPs · 360° Helical Tower · Multi-Axis Lasers',
    desc: 'Spiral 360° up a towering hollow spire past jump-over and crawl-under lasers, elevators, rope nets, and sky bridges to the central crown.',
    par: { ace: 42.0, gold: 56.0, silver: 76.0, bronze: 110.0 },
    clearBonus: 54,
    voidY: -8,
  },
  {
    id: 'kinetic_apex',
    num: '06',
    name: 'Kinetic Apex',
    diff: '★★★★★',
    tag: '10 CPs · Multi-Wing Parkour Fortress · Finale',
    desc: 'Conquer a sprawling multi-wing sky fortress uniting every obstacle: cross-bridges, crumbling runs, wall-runs, lasers, shuttles & mega leaps!',
    par: { ace: 48.0, gold: 64.0, silver: 86.0, bronze: 125.0 },
    clearBonus: 70,
    voidY: -9,
  },
]

export function newCampaign() {
  return {
    levels: {}, // id -> { best, medal, stars: [bool, bool, bool], flawless }
    runs: 0,
  }
}

export function readCampaign(raw) {
  const c = newCampaign()
  if (!raw || typeof raw !== 'object') return c
  if (Number.isInteger(raw.runs) && raw.runs >= 0) c.runs = raw.runs
  if (raw.levels && typeof raw.levels === 'object') {
    for (const def of PLAY_LEVELS) {
      const e = raw.levels[def.id]
      if (!e || typeof e !== 'object') continue
      const medal = MEDAL_ORDER.includes(e.medal) ? e.medal : ''
      const stars =
        Array.isArray(e.stars) && e.stars.length === 3
          ? e.stars.map(Boolean)
          : [false, false, false]
      c.levels[def.id] = {
        best: Number.isFinite(e.best) && e.best > 0 ? +e.best.toFixed(2) : 0,
        medal,
        stars,
        flawless: Boolean(e.flawless),
      }
    }
  }
  return c
}

export function campaignSummary(profile = profiles.current) {
  const c = readCampaign(profile?.stats?.campaign)
  let totalStars = 0,
    cleared = 0,
    golds = 0,
    aces = 0
  for (const def of PLAY_LEVELS) {
    const rec = c.levels[def.id]
    if (!rec) continue
    if (rec.best > 0) cleared++
    totalStars += rec.stars.filter(Boolean).length
    if (rec.medal === 'gold' || rec.medal === 'ace') golds++
    if (rec.medal === 'ace') aces++
  }
  const unlocked = HUB_BONUSES.filter((b) => totalStars >= b.stars)
  const nextBonus = HUB_BONUSES.find((b) => totalStars < b.stars) || null
  const hasBonus = (id) => unlocked.some((b) => b.id === id)
  return {
    campaign: c,
    totalStars,
    maxStars: PLAY_LEVELS.length * 3,
    cleared,
    totalLevels: PLAY_LEVELS.length,
    golds,
    aces,
    unlocked,
    nextBonus,
    hasStride: hasBonus('stride'),
    hasMagnet: hasBonus('magnet'),
    hasSkyhop: hasBonus('skyhop'),
    hasCrown: hasBonus('crown'),
  }
}

export function medalForTime(levelDef, time) {
  if (!levelDef || !Number.isFinite(time) || time <= 0) return 'bronze'
  if (time <= levelDef.par.ace) return 'ace'
  if (time <= levelDef.par.gold) return 'gold'
  if (time <= levelDef.par.silver) return 'silver'
  return 'bronze'
}

export function nextMedalTarget(levelDef, currentMedal) {
  const idx = MEDAL_ORDER.indexOf(currentMedal || '')
  if (idx >= MEDAL_ORDER.length - 1) return null
  const nextKey = MEDAL_ORDER[idx + 1]
  return {
    key: nextKey,
    ...MEDAL_INFO[nextKey],
    time: levelDef.par[nextKey],
  }
}

export const playRoot = group(0, 0, 0, scene)
playRoot.visible = false

// === 3D HUB TROPHY MONUMENT (Visible Hub Reward Display!) ===
export const trophyPedestal = { x: -8.4, y: 0, z: 7.8 }
const trophyRoot = group(trophyPedestal.x, 0, trophyPedestal.z, hub)
trophyRoot.rotation.y = Math.PI - 0.32
const trophySlots = []
let trophyStatusTex = null
let trophySignMat = null
let lastTrophySig = ''

function buildHubTrophyMonument() {
  // Base dais & glowing rim (non-overlapping heights -> zero flicker)
  box(0, 0.16, 0, 7.6, 0.32, 3.2, dark, trophyRoot)
  box(0, 0.355, 0, 7.7, 0.04, 3.3, 0xffd24d, trophyRoot, false)
  // 6 individual level trophy pillars
  const medalMatDefault = new T.MeshStandardMaterial({
    color: 0x3b445e,
    roughness: 0.5,
    metalness: 0.3,
  })
  const crystalGeo = new T.OctahedronGeometry(0.28, 0)
  const ringGeo = new T.TorusGeometry(0.38, 0.03, 6, 20)
  for (let i = 0; i < PLAY_LEVELS.length; i++) {
    const px = -2.75 + i * 1.1
    box(px, 0.72, -0.35, 0.76, 0.8, 0.76, 0x2a3144, trophyRoot)
    const trimMat = new T.MeshBasicMaterial({ color: 0x5c6882 })
    box(px, 1.155, -0.35, 0.8, 0.04, 0.8, trimMat, trophyRoot, false)
    const mat = medalMatDefault.clone()
    const crystal = mesh(crystalGeo, mat, px, 1.56, -0.35, trophyRoot, false)
    const halo = mesh(ringGeo, trimMat, px, 1.56, -0.35, trophyRoot, false)
    halo.visible = false
    const starDots = []
    for (let s = 0; s < 3; s++) {
      const sm = new T.MeshBasicMaterial({ color: 0x3a4358 })
      const dot = box(px + (s - 1) * 0.22, 0.42, 0.16, 0.12, 0.12, 0.12, sm, trophyRoot, false)
      starDots.push({ mesh: dot, mat: sm })
    }
    trophySlots.push({ crystal, mat, halo, trimMat, starDots, baseY: 1.56, idx: i })
  }

  // Sign board above monument showing unlocked Hub bonuses
  trophySignMat = new T.MeshBasicMaterial({ side: T.DoubleSide })
  const board = mesh(
    new T.PlaneGeometry(5.6, 1.25),
    trophySignMat,
    0,
    2.95,
    -0.35,
    trophyRoot,
    false,
  )
  board.rotation.y = 0
  for (const s of [-1, 1]) box(s * 2.55, 1.65, -0.35, 0.12, 2.7, 0.12, dark, trophyRoot)
  refreshHubTrophies(true)
}

export function refreshHubTrophies(force = false) {
  const sum = campaignSummary(profiles.current)
  const sig = JSON.stringify([sum.totalStars, sum.golds, sum.aces, sum.campaign.levels])
  if (!force && sig === lastTrophySig) return
  lastTrophySig = sig

  const colorMap = {
    '': 0x3b445e,
    bronze: 0xd98a4a,
    silver: 0xd8e4f5,
    gold: 0xffcf40,
    ace: 0x58ffea,
  }
  for (let i = 0; i < PLAY_LEVELS.length; i++) {
    const slot = trophySlots[i]
    if (!slot) continue
    const rec = sum.campaign.levels[PLAY_LEVELS[i].id]
    const medal = rec?.medal || ''
    const c = colorMap[medal] || 0x3b445e
    slot.mat.color.set(c)
    slot.mat.emissive?.set(medal ? c : 0x000000)
    if (slot.mat.emissiveIntensity !== undefined)
      slot.mat.emissiveIntensity = medal === 'ace' ? 0.65 : medal === 'gold' ? 0.45 : medal ? 0.25 : 0
    slot.trimMat.color.set(medal ? c : 0x556078)
    slot.halo.visible = medal === 'silver' || medal === 'gold' || medal === 'ace'
    slot.crystal.scale.setScalar(medal === 'ace' ? 1.24 : medal === 'gold' ? 1.12 : medal ? 1.0 : 0.72)
    for (let s = 0; s < 3; s++) {
      const got = Boolean(rec?.stars?.[s])
      slot.starDots[s].mat.color.set(got ? 0xffdf5c : 0x363e52)
    }
  }

  if (trophySignMat) {
    trophyStatusTex?.dispose?.()
    trophyStatusTex = texture((c, n) => {
      c.fillStyle = '#131a2c'
      c.fillRect(0, 0, n, n)
      c.fillStyle = '#ffd24d'
      c.fillRect(0, n - 24, n, 24)
      c.fillStyle = '#ffd24d'
      c.textAlign = 'center'
      c.font = '900 58px Arial'
      c.fillText('PLAY TROPHIES · ' + sum.totalStars + '/' + sum.maxStars + ' ★', n / 2, 145)
      c.fillStyle = '#eef4ff'
      c.font = '700 40px Arial'
      const perks = sum.unlocked.length
        ? sum.unlocked.map((b) => b.icon + ' ' + b.name.split(' ').slice(-1)[0]).join('  ·  ')
        : 'Press E · Earn Stars in Play to unlock Hub Perks!'
      c.fillText(perks, n / 2, 275, n - 44)
      c.fillStyle = '#79f7df'
      c.font = '700 34px Arial'
      c.fillText(
        sum.nextBonus
          ? 'Next Hub Perk at ' + sum.nextBonus.stars + ' ★: ' + sum.nextBonus.name
          : 'ALL HUB CHAMPION PERKS ACTIVE!',
        n / 2,
        395,
        n - 44,
      )
    }, 512)
    trophySignMat.map = trophyStatusTex
    trophySignMat.needsUpdate = true
  }
}

export function animateHubTrophies(time) {
  for (const slot of trophySlots) {
    const bob = sin(time * 2.6 + slot.idx * 0.9) * 0.09
    slot.crystal.position.y = slot.baseY + bob
    slot.crystal.rotation.y = time * 1.6 + slot.idx
    slot.halo.position.y = slot.baseY + bob
    slot.halo.rotation.x = time * 1.9
    slot.halo.rotation.y = time * 1.3
  }
}

buildHubTrophyMonument()

// === LEVEL GEOMETRY & OBSTACLE BUILDER (Zero-Z-Fighting Non-Overlapping Layers!) ===
const boostMat = new T.MeshBasicMaterial({ color: 0x4effdb })
const boostArrowMat = new T.MeshBasicMaterial({ color: 0xeaffff })
const laserMat = new T.MeshBasicMaterial({ color: 0xff3b5c })
const starMat = new T.MeshBasicMaterial({ color: 0xffdf59 })
const starRingMat = new T.MeshBasicMaterial({
  color: 0xfff5b8,
  transparent: true,
  opacity: 0.75,
})
const cpPendingMat = new T.MeshBasicMaterial({
  color: 0xff8a3d,
  transparent: true,
  opacity: 0.78,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
})
const cpDoneMat = new T.MeshBasicMaterial({
  color: 0x52f7c8,
  transparent: true,
  opacity: 0.9,
  polygonOffset: true,
  polygonOffsetFactor: -2,
  polygonOffsetUnits: -2,
})

function buildLevelInstance(levelIndex) {
  const def = PLAY_LEVELS[levelIndex] || PLAY_LEVELS[0]
  const root = group(0, 0, 0, playRoot)
  const blocks = []
  const checkpoints = []
  const boosts = []
  const crumbles = []
  const movers = []
  const lasers = []
  const stars = []

  const addBeacon = (b, idx, isFinish) => {
    const mat = cpPendingMat.clone()
    const ring = mesh(
      new T.TorusGeometry(isFinish ? 1.55 : 1.08, isFinish ? 0.1 : 0.07, 6, 26),
      mat,
      b.x,
      b.y + (isFinish ? 1.75 : 1.35),
      b.z,
      root,
      false,
    )
    // Strictly raised above slab top face (bottom at b.y + 0.022) -> zero Z-fighting!
    const pad = box(
      b.x,
      b.y + 0.034,
      b.z,
      min(b.w - 0.35, 2.4),
      0.024,
      min(b.d - 0.35, 2.4),
      mat,
      root,
      false,
    )
    checkpoints.push({
      block: b,
      index: idx,
      isFinish,
      ring,
      pad,
      mat,
      reached: false,
    })
  }

  const addStar = (x, y, z, idx) => {
    const g = group(x, y, z, root)
    const gem = mesh(new T.OctahedronGeometry(0.34, 0), starMat, 0, 0, 0, g, false)
    const halo = mesh(new T.TorusGeometry(0.48, 0.032, 6, 20), starRingMat, 0, 0, 0, g, false)
    stars.push({ idx, x, y, z, group: g, gem, halo, collected: false })
  }

  const addSlab = (x, y, z, w, d, h = 0.72, cpIdx = 0, isFinish = false, color = 0x3b445e) => {
    const b = { x, y, z, w, d, h }
    blocks.push(b)
    box(x, y - h / 2, z, w, h, d, color, root)
    // Side neon collar sits strictly BELOW top surface (top at y - 0.055) -> ZERO top-face Z-fighting!
    box(x, y - 0.095, z, w + 0.08, 0.08, d + 0.08, isFinish ? 0x52f7c8 : orange, root, false)
    if (cpIdx > 0) addBeacon(b, cpIdx - 1, isFinish)
    return b
  }

  const addBoost = (x, y, z, w, d, dirX = 0, dirZ = -1) => {
    const b = addSlab(x, y, z, w, d, 0.6, 0, false, 0x1b3340)
    // Raised boost pad (bottom at y + 0.02) + glowing directional chevrons!
    box(x, y + 0.032, z, w * 0.74, 0.024, d * 0.78, boostMat, root, false)
    const ang = Math.atan2(-dirX, -dirZ)
    const span = Math.abs(dirX) > Math.abs(dirZ) ? w : d
    for (let i = -1; i <= 1; i++) {
      const off = i * Math.min(1.2, span * 0.25)
      const cg = group(x + dirX * off, y + 0.058, z + dirZ * off, root)
      cg.rotation.y = ang
      box(-0.28, 0, 0.14, 0.68, 0.016, 0.14, boostArrowMat, cg, false).rotation.y = 0.62
      box(0.28, 0, 0.14, 0.68, 0.016, 0.14, boostArrowMat, cg, false).rotation.y = -0.62
    }
    boosts.push({ x, y, z, w, d, dirX, dirZ, block: b })
    return b
  }

  const addRail = (x, y, z, w = 3.2, d = 0.18) => {
    const b = { x, y: y + 0.94, z, w, d, h: 0.94, kind: 3 }
    blocks.push(b)
    box(x, y + 0.9, z, w, 0.12, d, orange, root)
    if (w >= d) {
      for (const s of [-1, 1]) box(x + s * (w / 2 - 0.14), y + 0.44, z, 0.09, 0.88, 0.1, dark, root)
    } else {
      for (const s of [-1, 1]) box(x, y + 0.44, z + s * (d / 2 - 0.14), 0.1, 0.88, 0.09, dark, root)
    }
    return b
  }

  const addDuct = (x, y, z, w, d, alongX = false) => {
    // Low overhead bar at y + 1.02..2.4 -> must press X to lie prone & crawl under!
    const top = y + 2.4,
      h = 1.38
    const b = { x, y: top, z, w, d, h }
    blocks.push(b)
    box(x, top - h / 2, z, w, h, d, 0x262c3d, root)
    // Side crimson collar strictly clear of underside (bottom at top - h + 0.09) -> zero Z-fighting!
    box(x, top - h + 0.14, z, w + 0.08, 0.1, d + 0.08, 0xff5a6e, root, false)
    if (alongX) {
      for (const s of [-1, 1])
        box(x, y + 0.51, z + s * (d / 2 - 0.16), w, 1.02, 0.24, dark, root)
    } else {
      for (const s of [-1, 1])
        box(x + s * (w / 2 - 0.16), y + 0.51, z, 0.24, 1.02, d, dark, root)
    }
  }

  const addTramp = (x, y, z, w = 3.4, d = 3.4) => {
    const b = { x, y, z, w, d, h: 0.46, kind: 11 }
    blocks.push(b)
    // Strictly non-overlapping stacked heights -> zero flicker!
    box(x, y - 0.25, z, w, 0.42, d, dark, root)
    box(x, y - 0.015, z, w - 0.34, 0.03, d - 0.34, 0x1e2b40, root)
    box(x, y + 0.024, z, w - 0.78, 0.018, d - 0.78, 0x48f5d6, root, false)
    box(x, y + 0.05, z, w - 1.5, 0.018, d - 1.5, orange, root, false)
    return b
  }

  const addWall = (x, y, z, w, d, h = 4.2) => {
    const b = { x, y, z, w, d, h, kind: 6 }
    blocks.push(b)
    box(x, y - h / 2, z, w, h, d, dark, root)
    box(x, y - 0.28, z, w + 0.08, 0.14, d + 0.08, 0x48f5d6, root, false)
    box(x, y - h + 0.35, z, w + 0.08, 0.12, d + 0.08, orange, root, false)
    return b
  }

  const addNet = (x, y, z, w = 3.6, h = 4.8, d = 0.28) => {
    const b = { x, y, z, w, d, h, kind: 10 }
    blocks.push(b)
    const alongX = w >= d
    for (const s of [-1, 1]) {
      if (alongX) {
        box(x + s * (w / 2 - 0.08), y - h / 2, z, 0.16, h, d, dark, root)
        box(x, y - (s > 0 ? 0.08 : h - 0.08), z, w - 0.32, 0.16, d, dark, root)
      } else {
        box(x, y - h / 2, z + s * (d / 2 - 0.08), w, h, 0.16, dark, root)
        box(x, y - (s > 0 ? 0.08 : h - 0.08), z, w, 0.16, d - 0.32, dark, root)
      }
    }
    const span = alongX ? w : d
    for (let u = -span / 2 + 0.55; u <= span / 2 - 0.55; u += 0.62) {
      if (alongX) box(x + u, y - h / 2, z, 0.06, h - 0.24, 0.06, 0xd4a96a, root)
      else box(x, y - h / 2, z + u, 0.06, h - 0.24, 0.06, 0xd4a96a, root)
    }
    for (let ry = 0.5; ry <= h - 0.4; ry += 0.6) {
      if (alongX) box(x, y - ry, z, w - 0.24, 0.06, 0.06, 0xd4a96a, root)
      else box(x, y - ry, z, 0.06, 0.06, d - 0.24, 0xd4a96a, root)
    }
    return b
  }

  const addMat = (x, y, z, w = 4.4, d = 4.4) => {
    const b = { x, y, z, w, d, h: 0.5, kind: 7 }
    blocks.push(b)
    box(x, y - 0.25, z, w, 0.5, d, 0x197d74, root)
    // Strictly raised above mat top (bottom at y + 0.017) -> zero Z-fighting!
    box(x, y + 0.028, z, w - 0.34, 0.022, d - 0.34, 0x36dcb0, root, false)
    return b
  }

  const addCrumble = (x, y, z, w = 2.5, d = 2.5) => {
    const mat = new T.MeshStandardMaterial({
      color: 0xe85a4f,
      roughness: 0.72,
    })
    const m = box(x, y - 0.22, z, w, 0.44, d, mat, root)
    // Strictly raised above tile top (bottom at y + 0.016) -> zero flicker!
    const strip = box(x, y + 0.027, z, w * 0.72, 0.022, d * 0.72, 0xffe49e, root, false)
    const b = {
      x,
      y,
      z,
      w,
      d,
      h: 0.44,
      crumble: true,
      state: 'solid',
      timer: 0,
      fallV: 0,
      baseX: x,
      baseY: y,
      baseZ: z,
      mat,
      mesh: m,
      strip,
    }
    blocks.push(b)
    crumbles.push(b)
    return b
  }

  const addMover = (x, y, z, w, d, ax = 0, ay = 0, az = 0, speed = 1.4, phase = 0) => {
    const sx = x + sin(phase) * ax,
      sy = y + sin(phase) * ay,
      sz = z + sin(phase) * az
    const m = box(sx, sy - 0.28, sz, w, 0.56, d, 0x30587a, root)
    // Side neon collar strictly BELOW top surface (top at sy - 0.06) -> zero Z-fighting!
    const trim = box(sx, sy - 0.1, sz, w + 0.08, 0.08, d + 0.08, 0x61ffdc, root, false)
    const b = {
      x: sx,
      y: sy,
      z: sz,
      w,
      d,
      h: 0.56,
      baseX: x,
      baseY: y,
      baseZ: z,
      ax,
      ay,
      az,
      speed,
      phase,
      dx: 0,
      dy: 0,
      dz: 0,
      mesh: m,
      trim,
    }
    blocks.push(b)
    movers.push(b)
    return b
  }

  const addLaser = (x, y, z, span, hOffset = 0.55, sweepAmp = 2.2, speed = 2.1, phase = 0, axis = 'z') => {
    const off = sin(phase) * sweepAmp
    const lx = x + (axis === 'x' ? off : 0),
      lz = z + (axis === 'z' ? off : 0)
    const bw = axis === 'z' ? span : 0.22
    const bd = axis === 'z' ? 0.22 : span
    const m = box(lx, y + hOffset, lz, bw, 0.22, bd, laserMat, root, false)
    lasers.push({
      baseX: x,
      baseY: y + hOffset,
      baseZ: z,
      x: lx,
      y: y + hOffset,
      z: lz,
      w: bw,
      d: bd,
      sweepAmp,
      speed,
      phase,
      axis,
      mesh: m,
    })
  }

  // === LEVEL 0: SUMMIT CLASSIC (original parkBlocks & route + Star Shards & glowing beacons!) ===
  if (def.id === 'summit') {
    for (const b of parkBlocks) blocks.push(b)
    summitRoute.forEach((b, i) => addBeacon(b, i, i === summitRoute.length - 1))
    def.stars.forEach(([sx, sy, sz], i) => addStar(sx, sy, sz, i))
    return { def, root, blocks, checkpoints, boosts, crumbles, movers, lasers, stars, spawn: { x: 0, y: 0, z: 0 } }
  }

  // === LEVEL 1: VAULT ALLEY (8 CPs · Winding S-Curve Courtyard, Dual Lanes & Elevated Overpass) ===
  if (def.id === 'vault_alley') {
    // Leg 1 (North -Z) + Side Bonus Rafter
    addSlab(0, 0, 1, 7.6, 7.6)
    addBoost(0, 0, -5.5, 4.4, 5.2, 0, -1)
    addSlab(0, 0, -13, 5.2, 6.2)
    addRail(0, 0, -13, 4.2, 0.18)
    addSlab(-6.4, 0.8, -13, 3.6, 5.2) // Side rafter spur!
    addStar(-6.4, 2.25, -13, 0) // Star 1 on west rafter!
    addSlab(0, 0.5, -21, 5.6, 5.6, 0.72, 1) // CP 1

    // Leg 2 (Turn East +X): Directional Boost + East Crawl Duct + East Vault Rail
    addBoost(6.4, 0.5, -21, 5.2, 4.4, 1, 0)
    addSlab(14.5, 0.5, -21, 9.6, 5.2)
    addDuct(14.5, 0.5, -21, 3.2, 5.0, true)
    addSlab(22.5, 0.8, -21, 5.4, 5.2)
    addRail(22.5, 0.8, -21, 0.18, 4.2)
    addSlab(29.5, 1.1, -21, 5.6, 5.6, 0.72, 2) // CP 2

    // Leg 3 (Turn North -Z): Dual Parallel Rooftop Lanes (Fast Rail vs Wide Terrace)
    addSlab(26.4, 1.4, -29.8, 4.0, 8.2)
    addRail(26.4, 1.4, -29.8, 3.4, 0.18)
    addSlab(32.8, 1.4, -29.8, 4.4, 8.6)
    addSlab(29.5, 1.8, -39.5, 6.8, 5.4, 0.72, 3) // CP 3

    // Leg 4 (Turn West -X): Broad Staggered Skyline Ledges
    addSlab(21.5, 2.2, -42.5, 4.8, 4.8)
    addSlab(14.0, 2.6, -38.5, 4.8, 4.8)
    addSlab(6.5, 3.0, -43.0, 4.8, 4.8)
    addSlab(-1.0, 3.4, -39.0, 4.8, 4.8)
    addSlab(-8.5, 3.8, -42.0, 5.8, 5.8, 0.72, 4) // CP 4

    // Leg 5 (West Duct + Trampoline Launch UP onto South-East Overpass!)
    addSlab(-16.8, 3.8, -42.0, 8.6, 5.2)
    addDuct(-16.8, 3.8, -42.0, 3.2, 5.0, true)
    addStar(-16.8, 4.38, -42.0, 1) // Star 2 tucked inside west crawl duct!
    addTramp(-23.8, 3.8, -42.0, 3.8, 3.8)
    addSlab(-23.8, 7.8, -33.0, 5.8, 5.8, 0.72, 5) // CP 5 (Upper Overpass)

    // Leg 6 (Loop East +X HIGH ABOVE earlier plaza!)
    addBoost(-16.5, 7.8, -31.5, 5.6, 4.4, 1, 0)
    addSlab(-7.5, 8.0, -31.5, 6.6, 4.8)
    addRail(-7.5, 8.0, -31.5, 0.18, 4.2)
    addSlab(1.8, 8.3, -31.5, 6.2, 4.8)
    addSlab(10.5, 8.6, -31.5, 5.8, 5.8, 0.72, 6) // CP 6

    // Leg 7 (Turn North -Z): Final High-Speed Boost + Trampoline Finale!
    addBoost(10.5, 8.6, -38.5, 4.4, 5.2, 0, -1)
    addSlab(10.5, 9.0, -47.5, 5.4, 6.4)
    addRail(10.5, 9.0, -47.5, 4.4, 0.18)
    addSlab(10.5, 9.4, -56.0, 5.8, 5.8, 0.72, 7) // CP 7
    addTramp(10.5, 9.4, -62.5, 3.6, 3.6)
    addStar(10.5, 14.4, -67.5, 2) // Star 3 at finale trampoline apex!
    addSlab(10.5, 13.0, -72.5, 7.6, 7.6, 0.85, 8, true) // CP 8 FINISH
    return { def, root, blocks, checkpoints, boosts, crumbles, movers, lasers, stars, spawn: { x: 0, y: 0, z: 1 } }
  }

  // === LEVEL 2: NEON WALL-RUN GORGE (8 CPs · Canyon Switchbacks, Cross-Gorge Bridges & Sky Return) ===
  if (def.id === 'wallrun_gorge') {
    // Leg 1 (North -Z)
    addSlab(0, 0, 1, 7.4, 7.4)
    addBoost(0, 0, -5, 4.2, 4.8, 0, -1)
    addWall(3.2, 3.8, -13.5, 0.55, 10.5, 4.2)
    addStar(2.0, 2.35, -13.5, 0) // Star 1 mid wall-run!
    addSlab(0, 0.6, -22, 5.8, 5.8, 0.72, 1) // CP 1

    // Leg 2 (Turn West -X): Cliffside Wall-Run along X!
    addBoost(-6.0, 0.6, -22, 4.8, 4.2, -1, 0)
    addWall(-13.8, 4.4, -25.2, 10.4, 0.55, 4.2)
    addSlab(-22, 1.2, -22, 5.8, 5.8, 0.72, 2) // CP 2

    // Leg 3 (Turn North -Z): Moving Shuttle + Rope Net Tower!
    addMover(-22, 1.3, -29.5, 4.4, 4.4, 3.4, 0, 0, 1.35, 0)
    addSlab(-22, 1.5, -36.5, 5.2, 4.8)
    addNet(-22, 6.4, -39.1, 4.2, 5.0, 0.28)
    addSlab(-22, 6.4, -42, 5.8, 5.8, 0.72, 3) // CP 3

    // Leg 4 (Turn East +X): Broad Cross-Gorge Crossing + Star Cliff Spur!
    addBoost(-15.5, 6.4, -42, 4.8, 4.2, 1, 0)
    addWall(-7.5, 10.2, -45.2, 10.2, 0.55, 4.2)
    addSlab(0.5, 7.0, -42, 5.2, 5.2)
    addSlab(0.5, 7.4, -48.5, 4.0, 4.0) // Risk/reward north cliff spur!
    addStar(0.5, 8.85, -48.5, 1) // Star 2 on cliff spur!
    addMover(9.0, 7.2, -42, 4.4, 4.4, 2.8, 0, 0, 1.4, 0.8)
    addSlab(17.5, 7.4, -42, 5.8, 5.8, 0.72, 4) // CP 4

    // Leg 5 (Turn South +Z): High Canyon Rim Return + Side-Facing Rope Net!
    addBoost(17.5, 7.4, -35.5, 4.2, 4.8, 0, 1)
    addWall(20.7, 11.2, -27, 0.55, 10.2, 4.2)
    addSlab(17.5, 8.0, -18.5, 5.8, 5.8, 0.72, 5) // CP 5
    addNet(20.6, 13.0, -18.5, 0.28, 5.1, 4.2) // East-facing vertical rope net!
    addSlab(23.6, 13.0, -18.5, 5.8, 5.8, 0.72, 6) // CP 6 (Sky Rim)

    // Leg 6 (Turn West -X HIGH OVER THE GORGE!)
    addTramp(17.5, 13.0, -18.5, 3.6, 3.6)
    addSlab(9.5, 15.8, -18.5, 5.4, 5.4)
    addWall(1.5, 19.6, -15.3, 10.0, 0.55, 4.2)
    addSlab(-6.5, 16.4, -18.5, 5.8, 5.8, 0.72, 7) // CP 7

    // Leg 7 (Final Dual Wall-Run Gauntlet North to Gorge Crown!)
    addBoost(-6.5, 16.4, -25, 4.2, 4.8, 0, -1)
    addWall(-9.7, 20.2, -33.5, 0.55, 9.6, 4.2)
    addSlab(-6.5, 17.0, -41.5, 4.8, 4.8)
    addWall(-3.3, 20.8, -49.5, 0.55, 9.6, 4.2)
    addStar(-4.5, 19.3, -49.5, 2) // Star 3 high wall-run!
    addSlab(-6.5, 17.6, -58.5, 7.6, 7.6, 0.85, 8, true) // CP 8 FINISH
    return { def, root, blocks, checkpoints, boosts, crumbles, movers, lasers, stars, spawn: { x: 0, y: 0, z: 1 } }
  }

  // === LEVEL 3: CRUMBLE SKYWAY (9 CPs · Broad 3-Lane Archipelago, Shatter Drop & Upper Sky Loop) ===
  if (def.id === 'crumble_skyway') {
    // Leg 1 (North -Z): Crumbling Causeway
    addSlab(0, 0, 1, 7.4, 7.4)
    for (let i = 0; i < 4; i++) addCrumble(0, 0, -4.6 - i * 2.6, 2.6, 2.5)
    addSlab(0, 0.3, -16.5, 5.6, 5.6, 0.72, 1) // CP 1

    // Leg 2 (Broad 3-Lane Crumble Archipelago spanning x = -5.4 .. +5.4!)
    for (let i = 0; i < 4; i++) {
      addCrumble(-5.4, 0.4 + i * 0.2, -22 - i * 2.8, 2.7, 2.5) // Wide safe west lane
      addCrumble(0, 0.5 + i * 0.2, -22 - i * 2.8, 2.4, 2.4) // Center balanced lane
      addCrumble(5.4, 0.6 + i * 0.2, -22 - i * 2.8, 2.2, 2.2) // Narrow east Star lane
    }
    addStar(5.4, 2.1, -27.6, 0) // Star 1 on narrow east lane!
    addSlab(0, 1.3, -36, 7.2, 5.4, 0.72, 2) // CP 2

    // Leg 3 (Turn East +X): Boost -> Trampoline -> Landing Mat!
    addBoost(6.4, 1.3, -36, 4.8, 4.2, 1, 0)
    addTramp(12.6, 1.3, -36, 3.6, 3.6)
    addMat(20.0, 2.5, -36, 5.2, 5.2)
    addSlab(25.5, 2.5, -36, 5.6, 5.6, 0.72, 3) // CP 3

    // Leg 4 (Turn North -Z): Diagonal Crumble Stepping Stones
    const zig = [
      [22.8, 2.8, -41.5],
      [28.0, 3.1, -45.0],
      [23.0, 3.4, -48.5],
      [27.5, 3.7, -52.0],
    ]
    for (const [cx, cy, cz] of zig) addCrumble(cx, cy, cz, 2.7, 2.7)
    addSlab(25.5, 4.0, -57.5, 5.8, 5.8, 0.72, 4) // CP 4

    // Leg 5 (Turn West -X): Broad Double-Wide Checkerboard Bridge + Side Star Trampoline!
    for (let i = 0; i < 6; i++) {
      addCrumble(20.0 - i * 3.3, 4.0 + i * 0.06, i % 2 ? -56.0 : -59.0, 2.7, 2.6)
    }
    addTramp(13.2, 4.0, -63.0, 3.2, 3.2) // Optional detour trampoline!
    addStar(13.2, 9.0, -63.0, 1) // Star 2 hovering high above detour!
    addMat(13.2, 4.1, -55.2, 4.2, 4.2) // Safe recovery mat!
    addSlab(-2.5, 4.4, -57.5, 5.8, 5.8, 0.72, 5) // CP 5

    // Leg 6 (West Crumble Sprint + Thrilling Drop onto Lower Landing Mat!)
    for (let i = 0; i < 3; i++) addCrumble(-8.0 - i * 3.2, 4.4, -57.5, 2.6, 2.6)
    addMat(-20.0, 1.2, -57.5, 5.8, 5.8)
    addSlab(-20.0, 1.2, -51.0, 5.6, 5.6, 0.72, 6) // CP 6

    // Leg 7 (Turn South +Z): Low Crumble Sprint!
    for (let i = 0; i < 4; i++) addCrumble(-20.0, 1.3 + i * 0.12, -45.5 + i * 3.0, 2.6, 2.5)
    addSlab(-20.0, 1.8, -31.5, 5.6, 5.6, 0.72, 7) // CP 7

    // Leg 8 (Turn East +X & Trampoline Cascade BACK OVER Leg 2!)
    addTramp(-14.0, 1.8, -31.5, 3.6, 3.6)
    addMat(-6.5, 5.4, -31.5, 5.2, 5.2)
    addSlab(-0.5, 5.6, -31.5, 5.8, 5.8, 0.72, 8) // CP 8 (Overlooking Archipelago!)

    // Leg 9 (Final Crumble Staircase North + Mega Trampoline Finale!)
    for (let i = 0; i < 3; i++) addCrumble(-0.5, 6.0 + i * 0.35, -37.2 - i * 3.3, 2.7, 2.6)
    addTramp(-0.5, 7.0, -49.5, 3.6, 3.6)
    addStar(-0.5, 12.2, -54.5, 2) // Star 3
    addSlab(-0.5, 10.6, -59.5, 7.6, 7.6, 0.85, 9, true) // CP 9 FINISH
    return { def, root, blocks, checkpoints, boosts, crumbles, movers, lasers, stars, spawn: { x: 0, y: 0, z: 1 } }
  }

  // === LEVEL 4: PENDULUM SPIRE (9 CPs · True 360° Ascending Helical Tower around Hollow Shaft!) ===
  if (def.id === 'pendulum_spire') {
    // Tier 1 (North Face, y = 0..0.5): Dual Low Laser Deck
    addSlab(0, 0, 4, 7.4, 7.4)
    addSlab(0, 0, -7, 5.6, 14)
    addLaser(0, 0, -4.5, 5.8, 0.55, 2.2, 2.2, 0, 'z')
    addLaser(0, 0, -9.5, 5.8, 0.55, 2.2, 2.4, PI, 'z')
    addSlab(0, 0.5, -18, 5.8, 5.8, 0.72, 1) // CP 1

    // Tier 2 (Turn East +X, y = 0.5..5.0): Vertical Elevator + East Crawl-Duct & High Laser!
    addMover(6.5, 2.7, -18, 4.4, 4.4, 0, 2.1, 0, 1.35, -PI / 2)
    addStar(6.5, 6.0, -18, 0) // Star 1 at elevator apex!
    addSlab(16.5, 4.8, -18, 13.0, 5.4)
    addDuct(13.5, 4.8, -18, 3.2, 5.2, true)
    addLaser(19.5, 4.8, -18, 5.6, 1.18, 1.6, 1.9, 0.7, 'x') // High beam -> X crawl under!
    addSlab(26.5, 5.0, -18, 5.8, 5.8, 0.72, 2) // CP 2

    // Tier 3 (Turn South +Z, y = 5.0..10.8): Horizontal Shuttle + Wall-Run + Rope Net Ascent!
    addMover(26.5, 5.2, -10, 4.4, 4.4, 3.2, 0, 0, 1.45, 0)
    addWall(29.8, 9.0, -1.5, 0.55, 10.0, 4.2)
    addSlab(26.5, 5.8, 7.5, 5.8, 5.8, 0.72, 3) // CP 3
    addNet(26.5, 10.8, 10.6, 4.2, 5.1, 0.28)
    addSlab(26.5, 10.8, 13.8, 5.8, 5.8, 0.72, 4) // CP 4 (Upper SE Corner)

    // Tier 4 (Turn West -X across South Sky, y = 10.8..12.0): Alternating X-Laser Gauntlet + Star Balcony!
    addSlab(15.5, 11.0, 13.8, 14.0, 5.6)
    addLaser(19.0, 11.0, 13.8, 5.8, 0.55, 2.0, 2.3, 0, 'x')
    addLaser(12.0, 11.0, 13.8, 5.8, 1.18, 1.8, 2.0, 1.5, 'x')
    addSlab(4.5, 11.4, 13.8, 5.8, 5.8, 0.72, 5) // CP 5
    addMover(-4.0, 11.6, 13.8, 4.4, 4.4, 0, 0, 3.0, 1.45, 0.5)
    addSlab(-4.0, 12.0, 20.5, 4.2, 4.2) // South balcony spur!
    addStar(-4.0, 13.45, 20.5, 1) // Star 2 on south balcony!
    addSlab(-12.5, 12.0, 13.8, 5.8, 5.8, 0.72, 6) // CP 6 (Upper SW Corner)

    // Tier 5 (Turn North -Z up West Face, y = 12.0..17.0): Trampoline + Laser Deck + Wall-Run!
    addTramp(-12.5, 12.0, 7.5, 3.6, 3.6)
    addSlab(-12.5, 15.8, -0.5, 5.6, 7.5)
    addLaser(-12.5, 15.8, -0.5, 5.8, 0.55, 2.0, 2.4, 0, 'z')
    addSlab(-12.5, 16.2, -9.5, 5.8, 5.8, 0.72, 7) // CP 7
    addWall(-15.8, 20.0, -18.0, 0.55, 10.2, 4.2)
    addSlab(-12.5, 17.0, -26.5, 5.8, 5.8, 0.72, 8) // CP 8 (Upper NW Corner)

    // Tier 6 (Turn East & Launch South into the Floating Central Spire Crown!)
    addMover(-6.0, 19.3, -26.5, 4.4, 4.4, 0, 2.1, 0, 1.4, -PI / 2)
    addSlab(0, 21.2, -26.5, 5.6, 5.6)
    addTramp(0, 21.2, -20.5, 3.6, 3.6)
    addStar(0, 26.6, -15.5, 2) // Star 3 soaring into the Crown!
    addSlab(0, 24.8, -10.5, 8.2, 8.2, 0.9, 9, true) // CP 9 FINISH (Floating Center Crown!)
    return { def, root, blocks, checkpoints, boosts, crumbles, movers, lasers, stars, spawn: { x: 0, y: 0, z: 4 } }
  }

  // === LEVEL 5: KINETIC APEX (10 CPs · Grand Multi-Wing Parkour Fortress Finale) ===
  // Wing 1 (North Entry)
  addSlab(0, 0, 1, 7.4, 7.4)
  addBoost(0, 0, -5, 4.2, 4.8, 0, -1)
  addCrumble(0, 0.25, -10.8, 2.8, 2.7)
  addCrumble(0, 0.5, -14.2, 2.8, 2.7)
  addSlab(0, 0.8, -20.5, 5.6, 5.6, 0.72, 1) // CP 1

  // Wing 2 (North Wall-Run & Laser Deck)
  addWall(-3.3, 4.6, -29.5, 0.55, 10.4, 4.2)
  addStar(-2.0, 3.1, -29.5, 0) // Star 1
  addSlab(0, 1.4, -39.5, 5.8, 8.0, 0.72, 2) // CP 2
  addLaser(0, 1.4, -40.5, 6.0, 0.55, 2.0, 2.5, 0, 'z')

  // Wing 3 (Turn East +X): Shuttle + Crawl Duct!
  addMover(7.5, 1.6, -39.5, 4.4, 4.4, 0, 0, 3.2, 1.55, 0)
  addSlab(14.5, 1.8, -39.5, 7.6, 5.2)
  addDuct(14.5, 1.8, -39.5, 3.2, 5.0, true)
  addSlab(22.0, 2.0, -39.5, 5.8, 5.8, 0.72, 3) // CP 3

  // Wing 4 (Turn South +Z): Crumble Stepping Stones + East Rampart Rope Net!
  addCrumble(22.0, 2.05, -34.0, 2.7, 2.6)
  addCrumble(22.0, 2.1, -30.6, 2.7, 2.6)
  addCrumble(22.0, 2.15, -27.2, 2.7, 2.6)
  addSlab(22.0, 2.2, -23.6, 5.0, 4.2)
  addNet(22.0, 7.2, -21.2, 4.2, 5.1, 0.28)
  addSlab(22.0, 7.2, -18.5, 5.8, 5.8, 0.72, 4) // CP 4 (East Rampart)

  // Wing 5 (Turn West -X): High Cross-Bridge DIRECTLY OVER CP 1!
  addBoost(15.5, 7.2, -18.5, 5.0, 4.4, -1, 0)
  addSlab(7.5, 7.6, -18.5, 9.6, 5.2)
  addLaser(7.5, 7.6, -18.5, 5.4, 0.55, 2.5, 2.4, 0, 'x')
  addSlab(0, 8.0, -18.5, 5.8, 5.8, 0.72, 5) // CP 5 (Center High Bridge)

  // Wing 6 (Continue West -X): Wall-Run along X + Crumble Span to West Bastion!
  addWall(-8.5, 11.8, -21.7, 10.2, 0.55, 4.2)
  addCrumble(-15.5, 8.4, -18.5, 2.7, 2.7)
  addCrumble(-18.6, 8.6, -18.5, 2.7, 2.7)
  addSlab(-23.0, 8.8, -18.5, 5.8, 5.8, 0.72, 6) // CP 6 (West Bastion)

  // Wing 7 (Turn North -Z): Trampoline + Landing Mat + Vertical Elevator!
  addTramp(-23.0, 8.8, -24.5, 3.6, 3.6)
  addMat(-23.0, 12.2, -31.5, 5.2, 5.2)
  addMover(-23.0, 13.4, -37.8, 4.4, 4.4, 0, 1.8, 0, 1.45, 0)
  addStar(-23.0, 16.5, -37.8, 1) // Star 2 at elevator apex!
  addSlab(-23.0, 14.8, -44.5, 5.8, 5.8, 0.72, 7) // CP 7 (NW Citadel Tower)

  // Wing 8 (Turn East +X): Upper Crumble & Vault Rail Causeway!
  addCrumble(-17.0, 15.0, -44.5, 2.7, 2.7)
  addCrumble(-13.6, 15.2, -44.5, 2.7, 2.7)
  addCrumble(-10.2, 15.4, -44.5, 2.7, 2.7)
  addSlab(-5.5, 15.5, -44.5, 5.4, 5.4)
  addRail(-5.5, 15.5, -44.5, 0.18, 4.2)
  addSlab(1.5, 15.8, -44.5, 5.8, 5.8, 0.72, 8) // CP 8

  // Wing 9 (Turn North -Z): Rope Net Ascent to Sky Runway!
  addSlab(1.5, 15.8, -51.0, 5.0, 5.0)
  addNet(1.5, 20.8, -53.8, 4.2, 5.1, 0.28)
  addSlab(1.5, 20.8, -57.0, 5.8, 5.8, 0.72, 9) // CP 9

  // Wing 10 (Grand Apex Citadel Sky-Leap!)
  addBoost(1.5, 20.8, -63.5, 4.4, 5.0, 0, -1)
  for (let i = 0; i < 3; i++) addCrumble(1.5, 21.0, -69.5 - i * 3.0, 2.7, 2.6)
  addTramp(1.5, 21.2, -79.5, 3.8, 3.8)
  addStar(1.5, 27.0, -84.5, 2) // Star 3
  addSlab(1.5, 25.0, -89.5, 8.4, 8.4, 0.9, 10, true) // CP 10 FINISH
  return { def, root, blocks, checkpoints, boosts, crumbles, movers, lasers, stars, spawn: { x: 0, y: 0, z: 1 } }
}

export class PlayCampaignSystem {
  levelIndex = 0
  active = null
  time = 0
  falls = 0
  starsHit = [false, false, false]
  cpEssence = 0
  starEssence = 0
  lastSummary = null // populated on finish() for rich Finish reward screen!
  boostCool = 0
  laserCool = 0

  constructor(game) {
    this.game = game
  }

  enter(levelIndex = 0) {
    this.leave()
    this.levelIndex = max(0, min(PLAY_LEVELS.length - 1, levelIndex))
    this.active = buildLevelInstance(this.levelIndex)
    playRoot.visible = true
    park.visible = this.levelIndex === 0
    this.time = 0
    this.falls = 0
    this.starsHit = [false, false, false]
    this.cpEssence = 0
    this.starEssence = 0
    this.lastSummary = null
    this.boostCool = 0
    this.laserCool = 0
    this.game.blocks = this.active.blocks
    this.game.player.voidFloor = this.active.def.voidY
    this.game.player.surge = 0
    return this.active
  }

  leave() {
    playRoot.clear()
    playRoot.visible = false
    this.active = null
    if (this.game?.player && !this.game.adventure) this.game.player.surge = 0
  }

  get def() {
    return PLAY_LEVELS[this.levelIndex] || PLAY_LEVELS[0]
  }

  get checkpoints() {
    return this.active?.checkpoints || []
  }

  onRespawn() {
    if (!this.active) return
    this.falls++
    this.game.player.surge = 0
    // Restore all crumbled sky tiles so respawning at a checkpoint is never soft-locked!
    let dirty = false
    for (const c of this.active.crumbles) {
      if (c.state !== 'solid') {
        c.state = 'solid'
        c.timer = 0
        c.fallV = 0
        c.mat.color.set(0xe85a4f)
        c.mesh.visible = true
        c.mesh.position.set(c.baseX, c.baseY - c.h / 2, c.baseZ)
        c.mesh.rotation.set(0, 0, 0)
        c.strip.visible = true
        c.strip.position.set(c.baseX, c.baseY + 0.027, c.baseZ)
        dirty = true
      }
    }
    if (dirty) this.syncBlocks()
  }

  syncBlocks() {
    if (!this.active) return
    this.game.blocks = this.active.blocks.filter(
      (b) => !b.crumble || b.state !== 'gone',
    )
  }

  markCheckpoint(index) {
    const cp = this.active?.checkpoints?.[index]
    if (!cp || cp.reached) return 0
    cp.reached = true
    cp.mat.copy(cpDoneMat)
    const got = this.rewardEssence(5)
    this.cpEssence += got
    return got
  }

  step(dt, p) {
    if (!this.active) return
    this.time += dt
    this.boostCool = max(0, this.boostCool - dt)
    this.laserCool = max(0, this.laserCool - dt)
    if (p.surge > 0) p.surge = max(0, p.surge - dt)

    // 1. Animate checkpoint rings & Star Shards + collect stars!
    for (const cp of this.active.checkpoints) {
      cp.ring.rotation.y = this.time * (cp.reached ? 2.6 : 1.3)
    }
    for (const st of this.active.stars) {
      if (st.collected) continue
      st.group.position.y = st.y + sin(this.time * 3.1 + st.idx * 1.4) * 0.14
      st.gem.rotation.y = this.time * 2.4
      st.halo.rotation.x = this.time * 2.0
      st.halo.rotation.y = this.time * 1.4
      if (
        hypot(p.x - st.x, p.z - st.z) < 1.35 &&
        abs(p.y + 0.9 - st.y) < 1.35
      ) {
        st.collected = true
        st.group.visible = false
        this.starsHit[st.idx] = true
        const got = this.rewardEssence(8)
        this.starEssence += got
        audio.chime('egg')
        this.game.message(
          '⭐ Star Shard ' +
            this.starsHit.filter(Boolean).length +
            '/3! · +' +
            got +
            ' Essence',
        )
      }
    }

    // 2. Speed Boost Strips
    if (this.boostCool <= 0 && p.floor) {
      for (const b of this.active.boosts) {
        if (
          inside(b, p.x, p.z, 0.2) &&
          abs(p.y - b.y) < 0.25
        ) {
          this.boostCool = 0.55
          p.vx = b.dirX * 14.2
          p.vz = b.dirZ * 14.2
          p.surge = 1.2
          audio.chime('start')
          this.game.message('⚡ SPEED BOOST!')
          break
        }
      }
    }

    // 3. Moving Shuttle Platforms (smooth sinusoidal motion + player carry!)
    for (const m of this.active.movers) {
      const t = this.time * m.speed + m.phase
      const nx = m.baseX + sin(t) * m.ax
      const ny = m.baseY + sin(t) * m.ay
      const nz = m.baseZ + sin(t) * m.az
      m.dx = nx - m.x
      m.dy = ny - m.y
      m.dz = nz - m.z
      m.x = nx
      m.y = ny
      m.z = nz
      m.mesh.position.set(m.x, m.y - m.h / 2, m.z)
      m.trim.position.set(m.x, m.y - 0.1, m.z)
      if (p.floor === m) {
        p.x += m.dx
        p.y += m.dy
        p.z += m.dz
      }
    }

    // 4. Sweeping Crimson Hazard Beams (axis-aware! Jump over low beams or X-crawl under high beams!)
    for (const l of this.active.lasers) {
      const off = sin(this.time * l.speed + l.phase) * l.sweepAmp
      l.x = l.baseX + (l.axis === 'x' ? off : 0)
      l.z = l.baseZ + (l.axis === 'z' ? off : 0)
      l.mesh.position.set(l.x, l.y, l.z)
      if (this.laserCool <= 0) {
        const headH = p.action === 'Prone' ? 0.56 : p.keys.KeyC ? 1.2 : 1.75
        const hitX = abs(p.x - l.x) < (l.axis === 'z' ? l.w / 2 + 0.2 : 0.34)
        const hitZ = abs(p.z - l.z) < (l.axis === 'z' ? 0.34 : (l.d || l.w) / 2 + 0.2)
        if (hitX && hitZ && l.y > p.y + 0.08 && l.y < p.y + headH) {
          this.laserCool = 0.65
          p.vy = max(p.vy, 4.2)
          if (l.axis === 'x') p.vx += (p.x >= l.x ? 1 : -1) * 5.5
          else p.vz += (p.z >= l.z ? 1 : -1) * 5.5
          p.floor = null
          p.camKick = { x: 0.7, y: -0.9 }
          audio.playCombatSfx('punchHit')
          this.game.message('🔴 Hit by Laser Beam! Jump or press X to crawl!')
        }
      }
    }

    // 5. Crumbling Sky Tiles (ignite -> crack -> drop!)
    if (p.floor?.crumble && p.floor.state === 'solid') {
      p.floor.state = 'ignited'
      p.floor.timer = 0
      p.floor.mat.color.set(0xffbe3b)
      audio.playCombatSfx('tileTick')
    }
    let dirty = false
    for (const c of this.active.crumbles) {
      if (c.state === 'ignited' || c.state === 'cracking') {
        c.timer += dt
        if (c.timer >= 0.4 && c.state === 'ignited') {
          c.state = 'cracking'
          c.mat.color.set(0xff384c)
        }
        const shake = c.state === 'cracking' ? 0.055 : 0.024
        c.mesh.position.x = c.baseX + (Math.random() - 0.5) * shake
        c.mesh.position.y = c.baseY - c.h / 2 - (c.state === 'cracking' ? 0.08 : 0.02)
        c.mesh.position.z = c.baseZ + (Math.random() - 0.5) * shake
        c.strip.position.set(c.mesh.position.x, c.mesh.position.y + c.h / 2 + 0.027, c.mesh.position.z)
        if (c.timer >= 0.74) {
          c.state = 'gone'
          c.fallV = -2.0
          dirty = true
          audio.playCombatSfx('tileDrop')
        }
      } else if (c.state === 'gone' && c.mesh.visible) {
        c.fallV -= 20 * dt
        c.mesh.position.y += c.fallV * dt
        c.mesh.rotation.x += 2.5 * dt
        c.strip.visible = false
        if (c.mesh.position.y < this.active.def.voidY - 5) c.mesh.visible = false
      }
    }
    if (dirty) {
      this.syncBlocks()
      if (p.floor?.state === 'gone') p.floor = null
    }
  }

  rewardEssence(base) {
    const sum = campaignSummary(profiles.current)
    const mult = sum.hasMagnet ? 1.25 : 1
    const total = Math.round(base * mult)
    profiles.addEssence(total)
    return total
  }

  // Record completion, award medal & first-clear bonuses, check newly unlocked Hub Perks!
  recordFinish(time) {
    const def = this.def
    const beforeSum = campaignSummary(profiles.current)
    const camp = beforeSum.campaign
    camp.runs++
    const prev = camp.levels[def.id] || {
      best: 0,
      medal: '',
      stars: [false, false, false],
      flawless: false,
    }
    const prevBest =
      def.id === 'summit'
        ? prev.best || profiles.current.stats.best || 0
        : prev.best
    const isFirstClear = !prevBest
    const isNewBest = !prevBest || time < prevBest
    const earnedMedal = medalForTime(def, time)
    const prevRank = MEDAL_ORDER.indexOf(prev.medal || '')
    const newRank = MEDAL_ORDER.indexOf(earnedMedal)
    const upgradedMedal = newRank > prevRank

    let medalBonus = 0
    if (upgradedMedal) {
      for (let r = Math.max(1, prevRank + 1); r <= newRank; r++) {
        medalBonus += MEDAL_INFO[MEDAL_ORDER[r]].bonus
      }
    }
    const clearBonus = isFirstClear ? def.clearBonus : 10
    const flawless = this.falls === 0
    const flawlessBonus = flawless ? 15 : 0
    const rawBonus = clearBonus + medalBonus + flawlessBonus
    const magnetApplied = beforeSum.hasMagnet
    const finalBonus = Math.round(rawBonus * (magnetApplied ? 1.25 : 1))
    profiles.addEssence(finalBonus)

    // Save merged stars & best medal
    const mergedStars = [0, 1, 2].map((i) => Boolean(prev.stars[i] || this.starsHit[i]))
    camp.levels[def.id] = {
      best: isNewBest ? +time.toFixed(2) : prevBest,
      medal: upgradedMedal ? earnedMedal : prev.medal,
      stars: mergedStars,
      flawless: Boolean(prev.flawless || flawless),
    }

    const statsUpdate = { campaign: camp }
    if (def.id === 'summit' && isNewBest) statsUpdate.best = +time.toFixed(2)
    profiles.update(statsUpdate)
    refreshHubTrophies(true)

    const afterSum = campaignSummary(profiles.current)
    const newlyUnlocked = afterSum.unlocked.filter(
      (b) => !beforeSum.unlocked.some((old) => old.id === b.id),
    )
    if (newlyUnlocked.length) audio.chime('record')

    this.lastSummary = {
      def,
      time,
      isFirstClear,
      isNewBest,
      medal: earnedMedal,
      upgradedMedal,
      flawless,
      starsThisRun: this.starsHit.filter(Boolean).length,
      totalStarsLevel: mergedStars.filter(Boolean).length,
      clearBonus,
      medalBonus,
      flawlessBonus,
      cpEssence: this.cpEssence,
      starEssence: this.starEssence,
      totalEssence: finalBonus + this.cpEssence + this.starEssence,
      magnetApplied,
      newlyUnlocked,
      afterSum,
      nextTarget: nextMedalTarget(def, earnedMedal),
    }
    return this.lastSummary
  }

  paceTag(time) {
    const def = this.def
    if (time <= def.par.ace)
      return '✦ ACE (' + (def.par.ace - time).toFixed(1) + 's left)'
    if (time <= def.par.gold)
      return '🥇 GOLD (' + (def.par.gold - time).toFixed(1) + 's left)'
    if (time <= def.par.silver)
      return '🥈 SILVER (' + (def.par.silver - time).toFixed(1) + 's left)'
    return '🥉 BRONZE'
  }
}
