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
    tag: 'Boost Strips · Rails · Crawl Ducts',
    desc: 'Hit cyan Speed Boost strips, vault orange rails, slide/crawl under low neon ducts (X), and launch the final trampoline.',
    par: { ace: 15.0, gold: 20.0, silver: 28.0, bronze: 42.0 },
    clearBonus: 28,
    voidY: -6,
  },
  {
    id: 'wallrun_gorge',
    num: '03',
    name: 'Neon Wall-Run Gorge',
    diff: '★★★☆',
    tag: 'Wall-Runs · Rope Nets · Shuttles',
    desc: 'Chain alternating left/right wall-run billboards (E), ride a gliding shuttle platform, and climb a suspended rope net.',
    par: { ace: 18.0, gold: 24.5, silver: 34.0, bronze: 50.0 },
    clearBonus: 36,
    voidY: -7.5,
  },
  {
    id: 'crumble_skyway',
    num: '04',
    name: 'Crumble Skyway',
    diff: '★★★☆',
    tag: 'TNT-Run Tiles · Trampolines · Mats',
    desc: 'Sprint non-stop across crumbling sky tiles that collapse behind your heels, bouncing between trampolines and landing mats.',
    par: { ace: 19.0, gold: 26.0, silver: 36.0, bronze: 52.0 },
    clearBonus: 42,
    voidY: -8,
  },
  {
    id: 'pendulum_spire',
    num: '05',
    name: 'Pendulum Spire',
    diff: '★★★★',
    tag: 'Moving Platforms · Sweeping Lasers · Ascent',
    desc: 'Ascend a vertical tower past sweeping crimson hazard beams (jump or X-crawl!), rising shuttles, rope nets & spring pads.',
    par: { ace: 23.0, gold: 31.0, silver: 43.0, bronze: 62.0 },
    clearBonus: 50,
    voidY: -8,
  },
  {
    id: 'kinetic_apex',
    num: '06',
    name: 'Kinetic Apex',
    diff: '★★★★★',
    tag: 'All Obstacles · Grand Finale',
    desc: 'Every parkour skill combined: boost strips, crumbling bridges, wall-runs, moving shuttles, laser sweepers & mega trampolines!',
    par: { ace: 27.0, gold: 36.0, silver: 49.0, bronze: 70.0 },
    clearBonus: 65,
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
  // Base dais & glowing rim
  box(0, 0.16, 0, 7.6, 0.32, 3.2, dark, trophyRoot)
  box(0, 0.34, 0, 7.7, 0.05, 3.3, 0xffd24d, trophyRoot, false)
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
    box(px, 1.13, -0.35, 0.8, 0.05, 0.8, trimMat, trophyRoot, false)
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

// === LEVEL GEOMETRY & OBSTACLE BUILDER ===
const boostMat = new T.MeshBasicMaterial({ color: 0x4effdb })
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
  opacity: 0.75,
})
const cpDoneMat = new T.MeshBasicMaterial({
  color: 0x52f7c8,
  transparent: true,
  opacity: 0.9,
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
      new T.TorusGeometry(isFinish ? 1.5 : 1.05, isFinish ? 0.1 : 0.07, 6, 26),
      mat,
      b.x,
      b.y + (isFinish ? 1.7 : 1.3),
      b.z,
      root,
      false,
    )
    const pad = box(
      b.x,
      b.y + 0.015,
      b.z,
      min(b.w - 0.3, 2.4),
      0.03,
      min(b.d - 0.3, 2.4),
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
    const gem = mesh(new T.OctahedronGeometry(0.32, 0), starMat, 0, 0, 0, g, false)
    const halo = mesh(new T.TorusGeometry(0.46, 0.03, 6, 20), starRingMat, 0, 0, 0, g, false)
    stars.push({ idx, x, y, z, group: g, gem, halo, collected: false })
  }

  const addSlab = (x, y, z, w, d, h = 0.7, cpIdx = 0, isFinish = false, color = 0x3b445e) => {
    const b = { x, y, z, w, d, h }
    blocks.push(b)
    box(x, y - h / 2, z, w, h, d, color, root)
    box(x, y - 0.03, z, w + 0.02, 0.06, d + 0.02, isFinish ? 0x52f7c8 : orange, root, false)
    if (cpIdx > 0) addBeacon(b, cpIdx - 1, isFinish)
    return b
  }

  const addBoost = (x, y, z, w, d, dirX = 0, dirZ = -1) => {
    const b = addSlab(x, y, z, w, d, 0.55, 0, false, 0x1b3340)
    box(x, y + 0.02, z, w * 0.72, 0.03, d * 0.78, boostMat, root, false)
    boosts.push({ x, y, z, w, d, dirX, dirZ, block: b })
    return b
  }

  const addRail = (x, y, z, w = 3.2, d = 0.18) => {
    const b = { x, y: y + 0.94, z, w, d, h: 0.94, kind: 3 }
    blocks.push(b)
    box(x, y + 0.9, z, w, 0.12, d, orange, root)
    for (const s of [-1, 1]) box(x + s * (w / 2 - 0.14), y + 0.45, z, 0.09, 0.9, 0.1, dark, root)
    return b
  }

  const addDuct = (x, y, z, w, d) => {
    // Low overhead bar at y + 1.05..2.4 -> must press X to lie prone & crawl under!
    const top = y + 2.4,
      h = 1.38
    const b = { x, y: top, z, w, d, h }
    blocks.push(b)
    box(x, top - h / 2, z, w, h, d, 0x262c3d, root)
    box(x, top - h + 0.05, z, w + 0.04, 0.1, d + 0.04, 0xff5a6e, root, false)
    for (const s of [-1, 1])
      box(x + s * (w / 2 - 0.16), y + 0.52, z, 0.24, 1.04, d, dark, root)
  }

  const addTramp = (x, y, z, w = 3.2, d = 3.2) => {
    const b = { x, y, z, w, d, h: 0.45, kind: 11 }
    blocks.push(b)
    box(x, y - 0.22, z, w, 0.45, d, dark, root)
    box(x, y - 0.03, z, w - 0.35, 0.08, d - 0.35, 0x1e2b40, root)
    box(x, y + 0.015, z, w - 0.78, 0.03, d - 0.78, 0x48f5d6, root, false)
    box(x, y + 0.025, z, w - 1.5, 0.03, d - 1.5, orange, root, false)
    return b
  }

  const addWall = (x, y, z, w, d, h = 4.2) => {
    const b = { x, y, z, w, d, h, kind: 6 }
    blocks.push(b)
    box(x, y - h / 2, z, w, h, d, dark, root)
    box(x, y - 0.28, z, w + 0.04, 0.14, d + 0.04, 0x48f5d6, root, false)
    box(x, y - h + 0.35, z, w + 0.04, 0.12, d + 0.04, orange, root, false)
    return b
  }

  const addNet = (x, y, z, w = 3.6, h = 4.8, d = 0.28) => {
    const b = { x, y, z, w, d, h, kind: 10 }
    blocks.push(b)
    for (const s of [-1, 1]) {
      box(x + s * (w / 2 - 0.08), y - h / 2, z, 0.16, h, d, dark, root)
      box(x, y - (s > 0 ? 0.08 : h - 0.08), z, w, 0.16, d, dark, root)
    }
    for (let rx = -w / 2 + 0.55; rx <= w / 2 - 0.55; rx += 0.62)
      box(x + rx, y - h / 2, z, 0.06, h - 0.2, 0.06, 0xd4a96a, root)
    for (let ry = 0.5; ry <= h - 0.4; ry += 0.6)
      box(x, y - ry, z, w - 0.2, 0.06, 0.06, 0xd4a96a, root)
    return b
  }

  const addMat = (x, y, z, w = 4.0, d = 4.0) => {
    const b = { x, y, z, w, d, h: 0.5, kind: 7 }
    blocks.push(b)
    box(x, y - 0.25, z, w, 0.5, d, 0x197d74, root)
    box(x, y + 0.015, z, w - 0.3, 0.03, d - 0.3, 0x36dcb0, root, false)
    return b
  }

  const addCrumble = (x, y, z, w = 2.4, d = 2.4) => {
    const mat = new T.MeshStandardMaterial({
      color: 0xe85a4f,
      roughness: 0.72,
    })
    const m = box(x, y - 0.22, z, w, 0.44, d, mat, root)
    const strip = box(x, y - 0.01, z, w * 0.74, 0.025, d * 0.74, 0xffe49e, root, false)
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
    const trim = box(sx, sy + 0.01, sz, w + 0.02, 0.05, d + 0.02, 0x61ffdc, root, false)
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

  const addLaser = (x, y, z, w, hOffset = 0.55, sweepAmp = 2.2, speed = 2.1, phase = 0, axis = 'z') => {
    const off = sin(phase) * sweepAmp
    const lx = x + (axis === 'x' ? off : 0),
      lz = z + (axis === 'z' ? off : 0)
    const m = box(lx, y + hOffset, lz, w, 0.22, 0.22, laserMat, root, false)
    lasers.push({
      baseX: x,
      baseY: y + hOffset,
      baseZ: z,
      x: lx,
      y: y + hOffset,
      z: lz,
      w,
      sweepAmp,
      speed,
      phase,
      axis,
      mesh: m,
    })
  }

  // === LEVEL 0: SUMMIT CLASSIC (reuses original parkBlocks & route + adds Star Shards & glowing beacons!) ===
  if (def.id === 'summit') {
    for (const b of parkBlocks) blocks.push(b)
    summitRoute.forEach((b, i) => addBeacon(b, i, i === summitRoute.length - 1))
    def.stars.forEach(([sx, sy, sz], i) => addStar(sx, sy, sz, i))
    return { def, root, blocks, checkpoints, boosts, crumbles, movers, lasers, stars, spawn: { x: 0, y: 0, z: 0 } }
  }

  // === LEVEL 1: VAULT ALLEY ===
  if (def.id === 'vault_alley') {
    addSlab(0, 0, 1, 8, 8)
    addBoost(0, 0, -5.5, 4.4, 5.2)
    addSlab(0, 0, -13, 5, 6)
    addRail(0, 0, -13, 4.2)
    addSlab(0, 0.5, -21, 5, 5, 0.7, 1) // CP 1
    addStar(0, 2.3, -13, 0) // Star 1 high over vault rail!

    // Crawl duct sprint section!
    addSlab(0, 0.5, -29.5, 5, 11)
    addDuct(0, 0.5, -28.5, 4.8, 3.2)
    addStar(0, 1.05, -28.5, 1) // Star 2 tucked inside crawl duct!
    addSlab(0, 0.8, -39, 5, 5, 0.7, 2) // CP 2

    // High-speed boost jump over gap + second vault rail
    addBoost(0, 0.8, -44.5, 4.2, 5.0)
    addSlab(0, 1.2, -55, 5, 6, 0.7, 3) // CP 3
    addRail(0, 1.2, -55, 4.2)

    // Zig-zag side boost pads + trampoline launch to finish roof!
    addSlab(-4.2, 1.8, -62.5, 4.2, 4.2)
    addSlab(4.2, 2.4, -69.5, 4.2, 4.2, 0.7, 4) // CP 4
    addTramp(0, 2.4, -76.5, 3.4, 3.4)
    addStar(0, 7.6, -80.5, 2) // Star 3 at trampoline apex!
    addSlab(0, 6.2, -85.5, 7, 7, 0.8, 5, true) // CP 5 FINISH
    return { def, root, blocks, checkpoints, boosts, crumbles, movers, lasers, stars, spawn: { x: 0, y: 0, z: 1 } }
  }

  // === LEVEL 2: NEON WALL-RUN GORGE ===
  if (def.id === 'wallrun_gorge') {
    addSlab(0, 0, 1, 7, 7)
    addBoost(0, 0, -5, 4, 4.6)
    // Right Wall-Run panel
    addWall(3.2, 3.8, -13.5, 0.55, 10.5, 4.2)
    addStar(2.0, 2.4, -13.5, 0) // Star 1 mid wall-run!
    addSlab(0, 0.6, -22, 5.2, 5.2, 0.7, 1) // CP 1

    // Left Wall-Run panel -> CP 2
    addWall(-3.2, 4.4, -30.5, 0.55, 10.5, 4.2)
    addSlab(0, 1.2, -39, 5.2, 5.2, 0.7, 2) // CP 2

    // Gliding Horizontal Shuttle Platform across chasm!
    addMover(0, 1.3, -46.5, 4.2, 4.2, 3.8, 0, 0, 1.35, 0)
    addStar(3.6, 2.5, -46.5, 1) // Star 2 on shuttle right sweep!
    addSlab(0, 1.5, -54.5, 5.2, 5.2, 0.7, 3) // CP 3

    // Rope Climbing Net ascent tower!
    addSlab(0, 1.5, -60.5, 4.5, 4.5)
    addNet(0, 6.4, -62.9, 4.0, 5.0)
    addSlab(0, 6.4, -65.5, 5.4, 5.4, 0.7, 4) // CP 4

    // Final Trampoline + Dual Wall-Run Sprint to Finish!
    addTramp(0, 6.4, -71.5, 3.2, 3.2)
    addWall(3.4, 11.4, -79.5, 0.55, 9.5, 4.4)
    addStar(2.1, 10.2, -79.5, 2) // Star 3 high wall-run!
    addSlab(0, 8.2, -88.5, 7, 7, 0.8, 5, true) // CP 5 FINISH
    return { def, root, blocks, checkpoints, boosts, crumbles, movers, lasers, stars, spawn: { x: 0, y: 0, z: 1 } }
  }

  // === LEVEL 3: CRUMBLE SKYWAY ===
  if (def.id === 'crumble_skyway') {
    addSlab(0, 0, 1, 7, 7)
    // Crumbling TNT bridge 1
    for (let i = 0; i < 4; i++) addCrumble(0, 0, -4.5 - i * 2.55, 2.5, 2.4)
    addSlab(0, 0.3, -16, 5, 5, 0.7, 1) // CP 1

    // Split crumbling lanes (side lane has Star 1!)
    for (let i = 0; i < 4; i++) {
      addCrumble(-2.6, 0.4 + i * 0.2, -21 - i * 2.7, 2.4, 2.4)
      addCrumble(2.8, 0.6 + i * 0.2, -21 - i * 2.7, 2.2, 2.2)
    }
    addStar(2.8, 2.0, -26.4, 0) // Star 1 on narrow right crumbling lane!
    addSlab(0, 1.2, -33.5, 5.2, 5.2, 0.7, 2) // CP 2

    // Boost into Trampoline -> Soft Landing Mat!
    addBoost(0, 1.2, -39, 4.0, 4.6)
    addTramp(0, 1.2, -45.5, 3.4, 3.4)
    addStar(0, 6.2, -50.5, 1) // Star 2 mid-air!
    addMat(0, 2.2, -55.5, 5.2, 5.2)
    addSlab(0, 2.2, -60.5, 5.0, 4.6, 0.7, 3) // CP 3

    // Diagonal crumbling stepping stones!
    const zig = [
      [-2.8, 2.5, -65.5],
      [2.6, 2.9, -69],
      [-2.6, 3.3, -72.5],
      [2.2, 3.7, -76],
    ]
    for (const [cx, cy, cz] of zig) addCrumble(cx, cy, cz, 2.6, 2.6)
    addSlab(0, 4.0, -81.5, 5.2, 5.2, 0.7, 4) // CP 4

    // Final crumbling checkerboard gauntlet + Trampoline finale
    for (let i = 0; i < 4; i++) {
      addCrumble(i % 2 ? -1.4 : 1.4, 4.0, -86.5 - i * 2.6, 2.5, 2.4)
    }
    addSlab(0, 4.2, -98, 5, 5, 0.7, 5) // CP 5
    addTramp(0, 4.2, -104, 3.2, 3.2)
    addStar(0, 9.4, -108.5, 2) // Star 3
    addSlab(0, 7.6, -113, 7, 7, 0.8, 6, true) // CP 6 FINISH
    return { def, root, blocks, checkpoints, boosts, crumbles, movers, lasers, stars, spawn: { x: 0, y: 0, z: 1 } }
  }

  // === LEVEL 4: PENDULUM SPIRE ===
  if (def.id === 'pendulum_spire') {
    addSlab(0, 0, 1, 7, 7)
    // Deck 1: Jump over sweeping low crimson lasers!
    addSlab(0, 0, -10, 5.2, 14)
    addLaser(0, 0, -8, 5.4, 0.55, 2.4, 2.2, 0, 'z')
    addLaser(0, 0, -13, 5.4, 0.55, 2.4, 2.4, PI, 'z')
    addSlab(0, 0.4, -20.5, 5.2, 5.2, 0.7, 1) // CP 1

    // Vertical Elevator Shuttle up to Tier 2!
    addMover(0, 2.4, -27, 4.4, 4.4, 0, 2.0, 0, 1.35, -PI / 2)
    addStar(0, 5.6, -27, 0) // Star 1 at elevator apex!
    addSlab(0, 4.2, -34, 5.4, 5.4, 0.7, 2) // CP 2

    // High-beam crawl duct + laser duck!
    addSlab(0, 4.2, -43.5, 5.2, 12)
    addDuct(0, 4.2, -42, 5.0, 3.0)
    addLaser(0, 4.2, -46.8, 5.4, 1.18, 1.5, 1.9, 0.7, 'z')
    addSlab(0, 4.6, -53, 5.2, 5.2, 0.7, 3) // CP 3

    // Horizontal Shuttle + Wall-Run wrap!
    addMover(0, 4.8, -60, 4.2, 4.2, 3.5, 0, 0, 1.5, 0)
    addWall(3.5, 8.6, -68, 0.55, 9.5, 4.2)
    addStar(2.2, 7.2, -68, 1) // Star 2 on spire wall-run!
    addSlab(0, 5.6, -76, 5.2, 5.2, 0.7, 4) // CP 4

    // Rope Net climb to upper spire!
    addNet(0, 10.6, -78.8, 4.2, 5.2)
    addSlab(0, 10.6, -81.5, 5.4, 5.4, 0.7, 5) // CP 5

    // Twin Trampoline Ascent past high laser to Spire Crown!
    addTramp(0, 10.6, -88, 3.2, 3.2)
    addSlab(0, 14.5, -95.5, 5.4, 5.4)
    addLaser(0, 14.5, -95.5, 5.6, 0.6, 1.8, 2.5, 0, 'z')
    addTramp(0, 14.5, -101.5, 3.2, 3.2)
    addStar(0, 20.2, -106, 2) // Star 3
    addSlab(0, 18.2, -110.5, 7.5, 7.5, 0.8, 6, true) // CP 6 FINISH
    return { def, root, blocks, checkpoints, boosts, crumbles, movers, lasers, stars, spawn: { x: 0, y: 0, z: 1 } }
  }

  // === LEVEL 5: KINETIC APEX (Grand Finale) ===
  addSlab(0, 0, 1, 7, 7)
  addBoost(0, 0, -5, 4.2, 4.8)
  addCrumble(0, 0.3, -11.5, 2.8, 2.8)
  addCrumble(0, 0.6, -15.5, 2.8, 2.8)
  addSlab(0, 0.8, -21, 5.2, 5.2, 0.7, 1) // CP 1

  // Wall-run + Laser gauntlet!
  addWall(-3.3, 4.6, -29.5, 0.55, 10.5, 4.2)
  addStar(-2.0, 3.1, -29.5, 0) // Star 1
  addSlab(0, 1.4, -39, 5.2, 7.5, 0.7, 2) // CP 2
  addLaser(0, 1.4, -40.5, 5.4, 0.55, 1.8, 2.6, 0, 'z')

  // Moving Shuttle -> Crawl Duct -> Crumble Jump
  addMover(0, 1.6, -47.5, 4.2, 4.2, 3.6, 0, 0, 1.6, 0)
  addSlab(0, 2.0, -56, 5.2, 8.0)
  addDuct(0, 2.0, -56, 5.0, 3.2)
  addSlab(0, 2.4, -64.5, 5.2, 5.2, 0.7, 3) // CP 3

  // Rope Net + Vertical Lift + Sky Trampoline
  addNet(0, 7.4, -67.3, 4.2, 5.2)
  addSlab(0, 7.4, -70.5, 5.4, 5.4, 0.7, 4) // CP 4
  addMover(0, 9.2, -77.5, 4.2, 4.2, 0, 1.9, 0, 1.5, 0)
  addStar(0, 12.2, -77.5, 1) // Star 2
  addSlab(0, 10.6, -84.5, 5.2, 5.2, 0.7, 5) // CP 5

  // Final Crumble + Boost + Mega Trampoline Sky Arch!
  addBoost(0, 10.6, -90, 4.0, 4.4)
  for (let i = 0; i < 3; i++) addCrumble(0, 10.8, -96 - i * 2.9, 2.6, 2.5)
  addTramp(0, 11.0, -106, 3.5, 3.5)
  addStar(0, 16.8, -111, 2) // Star 3
  addSlab(0, 14.8, -116, 8.0, 8.0, 0.9, 6, true) // CP 6 FINISH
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
        c.strip.position.set(c.baseX, c.baseY - 0.01, c.baseZ)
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
      m.trim.position.set(m.x, m.y + 0.01, m.z)
      if (p.floor === m) {
        p.x += m.dx
        p.y += m.dy
        p.z += m.dz
      }
    }

    // 4. Sweeping Crimson Hazard Beams (jump over low beams or X-crawl under high beams!)
    for (const l of this.active.lasers) {
      const off = sin(this.time * l.speed + l.phase) * l.sweepAmp
      l.x = l.baseX + (l.axis === 'x' ? off : 0)
      l.z = l.baseZ + (l.axis === 'z' ? off : 0)
      l.mesh.position.set(l.x, l.y, l.z)
      if (this.laserCool <= 0) {
        const headH = p.action === 'Prone' ? 0.56 : p.keys.KeyC ? 1.2 : 1.75
        if (
          abs(p.x - l.x) < l.w / 2 + 0.2 &&
          abs(p.z - l.z) < 0.34 &&
          l.y > p.y + 0.08 &&
          l.y < p.y + headH
        ) {
          this.laserCool = 0.65
          p.vy = max(p.vy, 4.2)
          p.vz += 5.5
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
        c.strip.position.set(c.mesh.position.x, c.mesh.position.y + c.h / 2 - 0.01, c.mesh.position.z)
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
