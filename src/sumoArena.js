// 1v1 & 1v1v1 Sumo × Parkour × Hypixel TNT-Run Random PVP Arenas
import { T, group, box, mesh, scene, cam, $, dark, white, orange } from './world.js'
import { createAvatarRig, applyBoxingPose } from './avatarRenderer.js'
import { inside } from './physics.js'
import { audio } from './audioService.js'
import { profiles } from './profileService.js'
import { net } from './netService.js'

const { sin, cos, abs, min, max, hypot, atan2, PI, floor } = Math
const V = T.Vector3

export const arenaRoot = group(0, 0, 0, scene)
arenaRoot.visible = false

export const ARENA_TEMPLATES = [
  {
    id: 'tnt_drop',
    name: 'TNT Hex-Drop',
    desc: 'Two stacked crumbling TNT decks with 4 corner launch trampolines back to the top.',
    palette: { tileA: 0xe85a4f, tileB: 0xd9483b, trim: 0xffc857, solid: 0x3b445e },
  },
  {
    id: 'bridges',
    name: 'Skyline Bridges',
    desc: 'Center Sumo platform with 4 crumbling TNT bridges, trampoline islands & wall-run saves.',
    palette: { tileA: 0xff7b42, tileB: 0xe55d35, trim: 0x61ffdc, solid: 0x354057 },
  },
  {
    id: 'pillars',
    name: 'Parkour Pillars',
    desc: 'Staggered high-altitude TNT tiles, jump pillars, vault rail & perimeter wall-run panels.',
    palette: { tileA: 0xc95cff, tileB: 0x9b45e6, trim: 0x7dfcff, solid: 0x2f344d },
  },
  {
    id: 'shatter_ring',
    name: 'Shatter Ring',
    desc: 'Crumbling donut arena around a gaping pit with a floating super-trampoline at center.',
    palette: { tileA: 0xf46036, tileB: 0xd64531, trim: 0xffe066, solid: 0x2e394c },
  },
  {
    id: 'gauntlet',
    name: 'Colosseum Bowl',
    desc: 'Elevated crumbling Sumo stage ringed by lower recovery ledges, spring pads & wall-runs.',
    palette: { tileA: 0xff6259, tileB: 0xd43f4a, trim: 0xffd166, solid: 0x454156 },
  },
]

const BOT_PROFILES = [
  {
    name: 'Kairo',
    outfit: {
      hair: '#1e1926',
      top: '#e84148',
      pants: '#1d2233',
      shoes: '#ffda7a',
      skin: '#c48158',
      accent: '#ffcf54',
      style: 'Hoodie',
      head: 'Cap',
      tag: true,
    },
    expr: 'fierce',
  },
  {
    name: 'Vex',
    outfit: {
      hair: '#222b3d',
      top: '#2498e8',
      pants: '#192030',
      shoes: '#e9f6ff',
      skin: '#9c5b3e',
      accent: '#5effe4',
      style: 'Jacket',
      head: 'Beanie',
      tag: true,
    },
    expr: 'smirk',
  },
]

const BOT_COMBO = [
  { kind: 'jab', a: 0.14, s: 0.1, r: 0.18, dmg: 12, force: 3.3 },
  { kind: 'cross', a: 0.16, s: 0.11, r: 0.2, dmg: 17, force: 4.7 },
  { kind: 'hook', a: 0.18, s: 0.11, r: 0.22, dmg: 21, force: 5.7 },
  { kind: 'uppercut', a: 0.21, s: 0.12, r: 0.26, dmg: 27, force: 7.2 },
]

export const BOT_SKILLS = {
  chill: {
    label: 'Chill',
    speed: 4.7,
    accel: 17,
    punchCool: [0.9, 1.35],
    dmgScale: 0.72,
    turnRate: 7.5,
    recoverChance: 0.42,
    recoverDelay: 0.36,
    airControl: 0.52,
  },
  balanced: {
    label: 'Balanced',
    speed: 5.5,
    accel: 20,
    punchCool: [0.65, 1.05],
    dmgScale: 0.88,
    turnRate: 9.5,
    recoverChance: 0.7,
    recoverDelay: 0.26,
    airControl: 0.66,
  },
  pro: {
    label: 'Pro',
    speed: 6.3,
    accel: 24,
    punchCool: [0.46, 0.76],
    dmgScale: 1.0,
    turnRate: 12,
    recoverChance: 0.86,
    recoverDelay: 0.18,
    airControl: 0.8,
  },
}

export function mulberry32(seed) {
  let a = (Number(seed) >>> 0) || 1337
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Pure deterministic layout generator (shared by solo & multiplayer so peers get identical random arenas).
export function generateArenaLayout(
  seed,
  format = '1v1',
  templateIdx = -1,
  tntRun = true,
) {
  const rng = mulberry32(seed)
  const idx =
    templateIdx >= 0 && templateIdx < ARENA_TEMPLATES.length
      ? templateIdx
      : floor(rng() * ARENA_TEMPLATES.length)
  const tpl = ARENA_TEMPLATES[idx]
  const count = format === '1v1v1' ? 3 : 2
  const tiles = []
  const solids = []
  let tileId = 1

  const addTile = (x, y, z, w = 2.05, d = 2.05, tnt = true, tier = 0) => {
    tiles.push({
      id: tileId++,
      x: +x.toFixed(2),
      y: +y.toFixed(2),
      z: +z.toFixed(2),
      w,
      d,
      h: 0.42,
      tnt: Boolean(tnt && tntRun),
      tier,
      state: 'solid', // 'solid' | 'ignited' | 'cracking' | 'gone'
      timer: 0,
      fallY: 0,
      fallV: 0,
    })
  }
  const addSolid = (x, y, z, w, d, h = 0.65, kind = 2, color = tpl.palette.solid) => {
    solids.push({ x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), w, d, h, kind, color })
  }
  const addTramp = (x, y, z, w = 2.6, d = 2.6) => {
    solids.push({
      x: +x.toFixed(2),
      y: +y.toFixed(2),
      z: +z.toFixed(2),
      w,
      d,
      h: 0.44,
      kind: 11,
      color: 0x1e2b40,
    })
  }
  const addWall = (x, y, z, w, d, h = 3.8) => {
    solids.push({
      x: +x.toFixed(2),
      y: +y.toFixed(2),
      z: +z.toFixed(2),
      w,
      d,
      h,
      kind: 6,
      color: dark,
    })
  }
  const addRail = (x, y, z, w = 3.2, d = 0.24) => {
    solids.push({
      x: +x.toFixed(2),
      y: +y.toFixed(2),
      z: +z.toFixed(2),
      w,
      d,
      h: 1.0,
      kind: 3,
      color: orange,
    })
  }

  const spawns = []
  const makeRadialSpawns = (radius, y = 0) => {
    const baseAngle = rng() * PI * 2
    for (let i = 0; i < count; i++) {
      const a = baseAngle + (i * 2 * PI) / count
      const sx = sin(a) * radius,
        sz = cos(a) * radius
      // Facing toward center (0, 0) where forward is (-sin(yaw), -cos(yaw))
      spawns.push({ x: +sx.toFixed(2), y, z: +sz.toFixed(2), yaw: a })
    }
  }

  let voidY = -7.5

  if (tpl.id === 'tnt_drop') {
    voidY = -9.6
    // Upper TNT Run Deck (y = 0) + Solid center medallion
    addSolid(0, 0, 0, 2.2, 2.2, 0.55, 2)
    for (let gx = -4; gx <= 4; gx++) {
      for (let gz = -4; gz <= 4; gz++) {
        if (gx === 0 && gz === 0) continue
        const r = hypot(gx, gz)
        if (r > 4.25) continue
        // Random outer skylight gaps (never on spawn ring r ~ 2.5..3.2)
        if (r > 3.55 && rng() < 0.22) continue
        addTile(gx * 2.15, 0, gz * 2.15, 2.02, 2.02, true, 0)
      }
    }
    // Lower Emergency TNT Deck (y = -4.5) with 4 corner launch Trampolines!
    for (let gx = -3; gx <= 3; gx++) {
      for (let gz = -3; gz <= 3; gz++) {
        const r = hypot(gx, gz)
        if (r > 3.45) continue
        if (abs(gx) === 2 && abs(gz) === 2) continue
        addTile(gx * 2.15, -4.5, gz * 2.15, 2.02, 2.02, true, 1)
      }
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        addTramp(sx * 4.5, -4.35, sz * 4.5, 2.5, 2.5)
      }
    }
    makeRadialSpawns(4.5, 0)
  } else if (tpl.id === 'bridges') {
    voidY = -6.8
    // Center 3x3 Sumo Octagon (center solid, ring TNT)
    addSolid(0, 0, 0, 2.6, 2.6, 0.65, 2)
    for (let gx = -1; gx <= 1; gx++) {
      for (let gz = -1; gz <= 1; gz++) {
        if (gx === 0 && gz === 0) continue
        addTile(gx * 2.4, 0, gz * 2.4, 2.25, 2.25, true, 0)
      }
    }
    // 4 crumbling TNT bridges leading to Parkour & Trampoline islands
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]
    dirs.forEach(([dx, dz], i) => {
      for (let step = 2; step <= 4; step++) {
        addTile(dx * step * 2.35, 0, dz * step * 2.35, 2.2, 2.2, true, 0)
      }
      const ix = dx * 12.2,
        iz = dz * 12.2
      if ((i + (rng() < 0.5 ? 1 : 0)) % 2 === 0) {
        addTramp(ix, 0.25, iz, 3.0, 3.0)
      } else {
        addSolid(ix, 0.9, iz, 3.4, 3.4, 0.9, 4)
      }
    })
    // Diagonal Wall-Run save billboards
    addWall(6.8, 3.6, 6.8, 5.2, 0.48, 3.6)
    addWall(-6.8, 3.6, -6.8, 5.2, 0.48, 3.6)
    makeRadialSpawns(3.1, 0)
  } else if (tpl.id === 'pillars') {
    voidY = -7.2
    // Central high-energy parkour cluster + vault rail
    addSolid(0, 0, 0, 4.4, 4.4, 0.7, 2)
    addRail(0, 1.0, 0, 3.0, 0.22)
    for (let gx = -3; gx <= 3; gx++) {
      for (let gz = -3; gz <= 3; gz++) {
        if (abs(gx) <= 1 && abs(gz) <= 1) continue
        const r = hypot(gx, gz)
        if (r > 3.5) continue
        if (rng() < 0.28) continue
        const lift = rng() < 0.3 ? 0.85 : rng() < 0.18 ? 1.55 : 0
        if (lift > 0.5 && rng() < 0.45) {
          addSolid(gx * 2.45, lift, gz * 2.45, 2.2, 2.2, lift + 0.7, 4)
        } else {
          addTile(gx * 2.45, lift, gz * 2.45, 2.2, 2.2, true, 0)
        }
      }
    }
    // Perimeter recovery Trampolines & Wall-Run panels
    addTramp(-8.6, -0.4, 0, 2.8, 2.8)
    addTramp(8.6, -0.4, 0, 2.8, 2.8)
    addWall(0, 3.8, -9.8, 8.6, 0.5, 3.8)
    addWall(0, 3.8, 9.8, 8.6, 0.5, 3.8)
    makeRadialSpawns(2.8, 0)
    // Guarantee safe starting tiles right under each spawn
    for (const sp of spawns) addSolid(sp.x, 0, sp.z, 2.2, 2.2, 0.55, 2)
  } else if (tpl.id === 'shatter_ring') {
    voidY = -7.8
    // Hollow center pit with floating super-trampoline!
    addTramp(0, -1.1, 0, 3.4, 3.4)
    for (let gx = -4; gx <= 4; gx++) {
      for (let gz = -4; gz <= 4; gz++) {
        const r = hypot(gx, gz)
        if (r < 1.85 || r > 4.35) continue
        if (r > 3.7 && rng() < 0.2) continue
        addTile(gx * 2.2, 0, gz * 2.2, 2.08, 2.08, true, 0)
      }
    }
    // 3 solid anchor pads on outer ring + 2 side trampolines
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * PI) / 3
      addSolid(sin(a) * 6.8, 0.2, cos(a) * 6.8, 2.6, 2.6, 0.65, 2)
    }
    addTramp(0, -0.5, -10.4, 2.6, 2.6)
    addTramp(0, -0.5, 10.4, 2.6, 2.6)
    makeRadialSpawns(6.8, 0.2)
  } else {
    // Colosseum Bowl ('gauntlet')
    voidY = -7.0
    // Elevated center Sumo stage (y = 1.1)
    addSolid(0, 1.1, 0, 2.3, 2.3, 1.6, 2)
    for (let gx = -1; gx <= 1; gx++) {
      for (let gz = -1; gz <= 1; gz++) {
        if (gx === 0 && gz === 0) continue
        addTile(gx * 2.25, 1.1, gz * 2.25, 2.12, 2.12, true, 0)
      }
    }
    // Lower recovery terrace ring (y = 0)
    for (let gx = -4; gx <= 4; gx++) {
      for (let gz = -4; gz <= 4; gz++) {
        const r = hypot(gx, gz)
        if (r < 2.15 || r > 4.15) continue
        if (rng() < 0.16) continue
        addTile(gx * 2.2, 0, gz * 2.2, 2.06, 2.06, true, 1)
      }
    }
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * PI) / 3 + PI / 6
      addTramp(sin(a) * 7.6, 0.1, cos(a) * 7.6, 2.6, 2.6)
    }
    addWall(-10.2, 3.8, 0, 0.5, 7.6, 3.8)
    addWall(10.2, 3.8, 0, 0.5, 7.6, 3.8)
    makeRadialSpawns(3.1, 1.1)
    for (const sp of spawns) addSolid(sp.x, 1.1, sp.z, 2.1, 2.1, 1.5, 2)
  }

  return {
    seed,
    format,
    templateIdx: idx,
    template: tpl,
    name: tpl.name,
    tntRun,
    voidY,
    spawns,
    tiles,
    solids,
  }
}

export class SumoArenaSystem {
  active = false
  format = '1v1' // '1v1' | '1v1v1'
  opponentMode = 'auto' // 'auto' | 'bots' | 'players'
  botSkill = 'balanced' // 'chill' | 'balanced' | 'pro'
  tntRun = true
  selectedTemplate = -1 // -1 = Random every round
  lastTemplate = -1
  seed = 1001
  round = 1
  scores = new Map() // fighterId -> round wins
  targetWins = 2 // Best-of-3 (First to 2)
  state = 'idle' // 'idle' | 'waiting' | 'countdown' | 'fight' | 'round_over' | 'match_over'
  timer = 0
  elapsed = 0
  layout = null
  blocks = []
  localKb = 0
  localAlive = true
  localParryWindow = 0
  localParryCool = 0
  localGuardTime = 0
  bots = []
  debris = []
  popups = []
  winnerName = ''
  matchWinner = ''

  constructor(game) {
    this.game = game
    this.debrisMat = new T.MeshBasicMaterial({ color: 0xff784f })
    this.projVec = new V()
    net.on('arena', (m) => this.onNetMessage(m))
  }

  clearScene() {
    arenaRoot.clear()
    for (const b of this.bots) b.tag?.remove?.()
    this.bots = []
    for (const p of this.popups) p.label?.remove?.()
    this.popups = []
    this.debris = []
    this.blocks = []
  }

  enter({
    format = this.format,
    opponentMode = this.opponentMode,
    botSkill = this.botSkill,
    templateIdx = this.selectedTemplate,
    tntRun = this.tntRun,
    seed = null,
    resetMatch = true,
  } = {}) {
    this.format = format === '1v1v1' ? '1v1v1' : '1v1'
    this.opponentMode = ['bots', 'players', 'auto'].includes(opponentMode)
      ? opponentMode
      : 'auto'
    this.botSkill = BOT_SKILLS[botSkill] ? botSkill : 'balanced'
    this.selectedTemplate = templateIdx
    this.tntRun = Boolean(tntRun)
    this.active = true
    arenaRoot.visible = true
    if (resetMatch) {
      this.round = 1
      this.scores = new Map()
      this.matchWinner = ''
    }
    // Roll fresh non-repeating random template if random (-1)
    let tplIdx = templateIdx
    if (tplIdx < 0) {
      const choices = ARENA_TEMPLATES.map((_, i) => i).filter(
        (i) => i !== this.lastTemplate,
      )
      tplIdx = choices[floor(Math.random() * choices.length)]
    }
    const useSeed =
      seed != null ? Number(seed) >>> 0 : floor(Math.random() * 1e9) + 1
    this.buildRound(useSeed, tplIdx)
  }

  leave() {
    this.active = false
    this.state = 'idle'
    arenaRoot.visible = false
    this.clearScene()
    const hud = $('arenaHud')
    if (hud) hud.hidden = true
  }

  buildRound(seed, templateIdx) {
    this.clearScene()
    this.seed = seed
    this.layout = generateArenaLayout(seed, this.format, templateIdx, this.tntRun)
    this.lastTemplate = this.layout.templateIdx
    this.state = 'countdown'
    this.timer = 2.6
    this.elapsed = 0
    this.localKb = 0
    this.localAlive = true
    this.localParryWindow = 0
    this.localParryCool = 0
    this.localGuardTime = 0
    this.winnerName = ''

    const pal = this.layout.template.palette

    // Ambient void boundary glow ring far below
    const ringMat = new T.MeshBasicMaterial({
      color: pal.trim,
      transparent: true,
      opacity: 0.45,
    })
    const voidRing = mesh(
      new T.TorusGeometry(13.5, 0.08, 6, 48),
      ringMat,
      0,
      this.layout.voidY + 1.2,
      0,
      arenaRoot,
      false,
    )
    voidRing.rotation.x = PI / 2

    // Build permanent parkour solids (platforms, trampolines, wall-runs, rails)
    for (const s of this.layout.solids) {
      this.blocks.push(s)
      if (s.kind === 11) {
        // Kinetic Trampoline (non-overlapping stacked layers -> zero Z-fighting)
        box(s.x, s.y - s.h / 2 - 0.02, s.z, s.w, s.h - 0.04, s.d, dark, arenaRoot)
        box(s.x, s.y - 0.015, s.z, s.w - 0.3, 0.03, s.d - 0.3, 0x1e2b40, arenaRoot)
        box(s.x, s.y + 0.024, s.z, s.w - 0.72, 0.018, s.d - 0.72, 0x48f5d6, arenaRoot, false)
        box(s.x, s.y + 0.048, s.z, s.w - 1.35, 0.018, s.d - 1.35, orange, arenaRoot, false)
      } else if (s.kind === 6) {
        // Wall-run billboard
        box(s.x, s.y - s.h / 2, s.z, s.w, s.h, s.d, dark, arenaRoot)
        box(s.x, s.y - 0.28, s.z, s.w + 0.07, 0.14, s.d + 0.07, pal.trim, arenaRoot, false)
        box(s.x, s.y - s.h + 0.35, s.z, s.w + 0.07, 0.12, s.d + 0.07, pal.trim, arenaRoot, false)
      } else if (s.kind === 3) {
        // Vault rail
        box(s.x, s.y - 0.06, s.z, s.w, 0.12, s.d, orange, arenaRoot)
        for (const side of [-1, 1])
          box(s.x + side * (s.w / 2 - 0.12), s.y - 0.5, s.z, 0.1, 1, 0.12, dark, arenaRoot)
      } else {
        box(s.x, s.y - s.h / 2, s.z, s.w, s.h, s.d, s.color || pal.solid, arenaRoot)
        // Side collar sits strictly below top face (s.y - 0.04) -> zero top-face Z-fighting!
        box(s.x, s.y - 0.085, s.z, s.w + 0.06, 0.07, s.d + 0.06, pal.trim, arenaRoot, false)
      }
    }

    // Build TNT-Run / Sumo floor tiles with individual materials so each flashes & drops cleanly!
    for (const t of this.layout.tiles) {
      const checker = (Math.round(t.x) + Math.round(t.z)) % 2 === 0
      const baseColor = t.tnt
        ? checker
          ? pal.tileA
          : pal.tileB
        : pal.solid
      t.baseColor = baseColor
      t.mat = new T.MeshStandardMaterial({
        color: baseColor,
        roughness: 0.72,
        metalness: 0.08,
      })
      t.mesh = box(t.x, t.y - t.h / 2, t.z, t.w, t.h, t.d, t.mat, arenaRoot)
      // Strictly raised above tile top (bottom at t.y + 0.015) -> zero flicker!
      t.topStrip = box(
        t.x,
        t.y + 0.025,
        t.z,
        t.w * 0.76,
        0.02,
        t.d * 0.76,
        t.tnt ? 0xffe49e : pal.trim,
        arenaRoot,
        false,
      )
      this.blocks.push(t)
    }

    // Assign spawns based on opponentMode: 'bots' (AI only), 'players' (real players only), or 'auto' (real players + bots fill)
    const roomPeers =
      this.opponentMode === 'bots'
        ? []
        : Array.from(net.peers.values())
            .filter((p) => p.mode === 'Arena')
            .sort((a, b) => a.id.localeCompare(b.id))
    const totalSlots = this.format === '1v1v1' ? 3 : 2
    const participants = [
      { id: net.id, name: profiles.current.name || 'You', isLocal: true },
      ...roomPeers.slice(0, totalSlots - 1).map((p) => ({
        id: p.id,
        name: p.name || 'Rival',
        isPeer: true,
        peer: p,
      })),
    ].sort((a, b) => a.id.localeCompare(b.id))

    const myIndex = Math.max(
      0,
      participants.findIndex((p) => p.isLocal),
    )
    const mySpawn = this.layout.spawns[myIndex % this.layout.spawns.length]
    this.game.checkpoint = { ...mySpawn }
    this.game.blocks = this.blocks
    this.game.player.spawn(mySpawn)
    this.game.player.voidFloor = (this.layout?.voidY ?? -7.5) - 2
    this.game.player.boxingStance = 1.5

    if (this.opponentMode === 'players') {
      // Real Players Only: never spawn bots; wait cleanly if room needs more players!
      if (participants.length < totalSlots) {
        this.state = 'waiting'
        this.timer = 0
        this.game.message(
          'Waiting for Real Players (' +
            participants.length +
            '/' +
            totalSlots +
            ') · Share room link or /p warp',
        )
        return
      }
    } else {
      // 'bots' or 'auto': fill remaining fighter slots with athletic AI rivals
      const botsNeeded = Math.max(0, totalSlots - participants.length)
      let botCursor = 0
      for (let s = 0; s < totalSlots && botCursor < botsNeeded; s++) {
        const taken = participants.some(
          (_, idx) => idx % this.layout.spawns.length === s,
        )
        if (taken) continue
        const sp = this.layout.spawns[s % this.layout.spawns.length]
        this.spawnBot(BOT_PROFILES[botCursor % BOT_PROFILES.length], sp, botCursor)
        botCursor++
      }
    }

    const oppLabel =
      this.opponentMode === 'players'
        ? 'Real PVP'
        : this.opponentMode === 'bots'
          ? BOT_SKILLS[this.botSkill].label + ' Bots'
          : 'Auto'
    const modeTag =
      this.format.toUpperCase() +
      ' · ' +
      this.layout.name +
      ' · ' +
      oppLabel
    this.game.message('Round ' + this.round + ' · ' + modeTag)
  }

  spawnBot(tpl, sp, index) {
    const rig = createAvatarRig(arenaRoot)
    rig.applyLook(tpl.outfit, {}, tpl.expr)
    const tag = document.createElement('div')
    tag.className = 'remoteTag'
    const nameEl = document.createElement('span')
    nameEl.className = 'rName pvp'
    nameEl.textContent = tpl.name + ' · 0%'
    tag.append(nameEl)
    $('remoteTags').append(tag)
    const bot = {
      id: 'bot_' + index + '_' + tpl.name.toLowerCase(),
      name: tpl.name,
      tpl,
      rig,
      tag,
      nameEl,
      x: sp.x,
      y: sp.y,
      z: sp.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: sp.yaw,
      face: sp.yaw,
      floor: null,
      alive: true,
      kb: 0,
      jumpsLeft: 1,
      dashCool: 0,
      punchCool: 0.55 + Math.random() * 0.35,
      comboStep: 0,
      burstCount: 0,
      punch: null,
      boxing: 1,
      phase: 0,
      hitFlash: 0,
      stun: 0,
      intent: index % 2 === 0 ? 'press' : 'strafe',
      intentTimer: 0.7 + Math.random() * 1.1,
      strafeDir: index % 2 === 0 ? 1 : -1,
      airFallTime: 0,
      triedRecover: false,
      lastCheckX: sp.x,
      lastCheckZ: sp.z,
      checkTimer: 0,
      stuckTimer: 0,
      unstuckTimer: 0,
      unstuckTarget: null,
    }
    this.bots.push(bot)
  }

  parry() {
    if (!this.active || this.state !== 'fight' || !this.localAlive) return false
    if (this.localParryCool > 0 || this.localGuardTime > 0) return false
    this.localGuardTime = 0.42
    this.localParryWindow = 0.24
    this.localParryCool = 0.9
    this.game.player.guarding = true
    audio.playCombatSfx('guard')
    return true
  }

  igniteTile(tile, fromNet = false) {
    if (!tile || !tile.tnt || tile.state !== 'solid' || this.state !== 'fight')
      return
    tile.state = 'ignited'
    tile.timer = 0
    if (tile.mat) tile.mat.color.set(0xffbe3b)
    if (!fromNet) {
      audio.playCombatSfx('tileTick')
      net.sendArena({ action: 'tile', tileId: tile.id, seed: this.seed })
    }
  }

  spawnDebris(x, y, z, color = 0xff784f, count = 6) {
    for (let i = 0; i < count && this.debris.length < 70; i++) {
      const m = box(x, y, z, 0.16, 0.12, 0.16, color, arenaRoot, false)
      const a = Math.random() * PI * 2
      this.debris.push({
        mesh: m,
        vx: cos(a) * (1.5 + Math.random() * 2.5),
        vy: 1.5 + Math.random() * 3.2,
        vz: sin(a) * (1.5 + Math.random() * 2.5),
        life: 0.55,
      })
    }
  }

  popup(x, y, z, text, crit = false) {
    const label = document.createElement('div')
    label.className = 'popup' + (crit ? ' crit' : '')
    label.textContent = text
    $('enemyBars').append(label)
    this.popups.push({ label, point: new V(x, y, z), life: 0.72 })
  }

  // Called by ModeManager when local player throws a boxing punch in Arena mode!
  hitTarget(move, origin, dir) {
    if (!this.active || this.state !== 'fight' || !this.localAlive) return false
    const reach = move.kind === 'jab' ? 2.65 : move.kind === 'cross' ? 2.95 : 2.8
    const tip = origin.clone().addScaledVector(dir, reach)

    // 1. Check AI Bots
    for (const bot of this.bots) {
      if (!bot.alive) continue
      const zones = [
        { zone: 'head', center: new V(bot.x, bot.y + 1.66, bot.z), radius: 0.3 },
        { zone: 'torso', center: new V(bot.x, bot.y + 1.12, bot.z), radius: 0.42 },
        { zone: 'legs', center: new V(bot.x, bot.y + 0.48, bot.z), radius: 0.34 },
      ]
      let hitZone = null
      for (const z of zones) {
        const ab = tip.clone().sub(origin)
        const lenSq = ab.lengthSq()
        const t =
          lenSq > 1e-8
            ? max(0, min(1, z.center.clone().sub(origin).dot(ab) / lenSq))
            : 0
        const closest = origin.clone().addScaledVector(ab, t)
        const rad = z.radius + 0.32
        if (closest.distanceToSquared(z.center) <= rad * rad) {
          hitZone = z.zone
          break
        }
      }
      if (hitZone) {
        const crit = hitZone === 'head' || move.kind === 'uppercut'
        const addKb = Math.round(move.dmg * (crit ? 1.25 : 1))
        bot.kb += addKb
        bot.hitFlash = 0.16
        bot.stun = max(bot.stun || 0, move.kind === 'uppercut' ? 0.38 : 0.24)
        if (bot.punch?.phase === 'anticipation') bot.punch = null
        bot.airFallTime = 0
        bot.triedRecover = false
        const hDir = new V(dir.x, 0, dir.z)
        if (hDir.lengthSq() < 0.001) hDir.set(0, 0, -1)
        hDir.normalize()
        const launch =
          (4.6 + move.force * 0.65) * (1 + bot.kb / 78) * (crit ? 1.18 : 1)
        bot.vx = hDir.x * launch
        bot.vz = hDir.z * launch
        bot.vy = max(
          bot.vy,
          3.1 + (move.kind === 'uppercut' ? 4.9 : move.step * 0.7) + bot.kb * 0.028,
        )
        bot.floor = null
        audio.playCombatSfx(crit ? 'crit' : 'punchHit')
        this.spawnDebris(
          bot.x,
          bot.y + 1.25,
          bot.z,
          crit ? 0xffd25a : 0x7ef7e6,
          crit ? 10 : 6,
        )
        this.popup(
          bot.x,
          bot.y + 2.05,
          bot.z,
          '+' + addKb + '% ' + move.kind.toUpperCase() + (crit ? '!' : ''),
          crit,
        )
        this.game.player.camKick = { x: move.kick[0] * 1.1, y: move.kick[1] * 1.1 }
        return true
      }
    }

    // 2. Check Live Multiplayer Arena Peers
    for (const peer of net.peers.values()) {
      if (peer.mode !== 'Arena') continue
      const dx = (peer.x || 0) - origin.x,
        dy = (peer.y || 0) + 1.1 - origin.y,
        dz = (peer.z || 0) - origin.z
      const dist = hypot(dx, dy, dz)
      if (dist > reach + 0.7) continue
      const dot = (dx * dir.x + dy * dir.y + dz * dir.z) / max(0.001, dist)
      if (dot < 0.3) continue
      net.sendArena({
        action: 'knock',
        targetId: peer.id,
        dx: dir.x,
        dz: dir.z,
        dmg: move.dmg,
        force: move.force,
        kind: move.kind,
        from: profiles.current.name || 'Runner',
      })
      audio.playCombatSfx('punchHit')
      this.spawnDebris(peer.x || 0, (peer.y || 0) + 1.2, peer.z || 0, 0xffd25a, 8)
      this.popup(
        peer.x || 0,
        (peer.y || 0) + 2.05,
        peer.z || 0,
        '+' + move.dmg + '% ' + move.kind.toUpperCase(),
        move.kind === 'uppercut',
      )
      return true
    }

    return false
  }

  receiveKnock(dx, dz, dmg, force, kind, attackerName, attackerObj = null) {
    if (!this.active || this.state !== 'fight' || !this.localAlive) return
    const p = this.game.player
    if (this.localParryWindow > 0) {
      // PERFECT PARRY! Negate knockback & shock-shove attacker!
      this.localParryWindow = 0
      this.localGuardTime = 0.12
      this.localParryCool = 0.35
      p.parryFlash = 0.3
      audio.playCombatSfx('parry')
      this.spawnDebris(p.x, p.y + 1.2, p.z, 0xffdf6b, 12)
      this.game.message('PERFECT PARRY! Counter-shoved ' + attackerName)
      if (attackerObj) {
        attackerObj.kb += 18
        attackerObj.stun = 0.45
        attackerObj.punch = null
        attackerObj.vx = -dx * 9.5
        attackerObj.vz = -dz * 9.5
        attackerObj.vy = 4.5
        attackerObj.floor = null
      }
      return
    }
    const guardScale = this.localGuardTime > 0 ? 0.52 : 1
    this.localKb += Math.round(dmg * guardScale)
    const len = hypot(dx, dz) || 1
    const nx = dx / len,
      nz = dz / len
    const launch =
      (4.5 + force * 0.62) * (1 + this.localKb / 78) * guardScale
    p.vx = nx * launch
    p.vz = nz * launch
    p.vy = max(
      p.vy,
      (3.0 + (kind === 'uppercut' ? 4.6 : 0.8) + this.localKb * 0.026) *
        guardScale,
    )
    p.floor = null
    p.carry = 0.28
    p.camKick = { x: nx * 0.9, y: kind === 'uppercut' ? 1.1 : -0.7 }
    audio.playCombatSfx(guardScale < 1 ? 'guard' : 'punchHit')
  }

  onNetMessage(m) {
    if (!m?.action) return
    if (m.action === 'start' && this.active) {
      if (m.seed && (m.seed !== this.seed || this.state === 'waiting')) {
        this.format = m.format || this.format
        this.opponentMode = m.opponentMode || this.opponentMode
        this.botSkill = m.botSkill || this.botSkill
        this.tntRun = m.tntRun !== false
        this.buildRound(m.seed, m.templateIdx ?? -1)
      }
      return
    }
    if (!this.active || !this.layout) return
    if (m.action === 'tile' && m.seed === this.seed) {
      const tile = this.layout.tiles.find((t) => t.id === m.tileId)
      if (tile) this.igniteTile(tile, true)
    } else if (m.action === 'knock' && m.targetId === net.id) {
      this.receiveKnock(
        m.dx || 0,
        m.dz || -1,
        m.dmg || 16,
        m.force || 4.5,
        m.kind || 'cross',
        m.from || 'Rival',
      )
    }
  }

  broadcastRoundStart() {
    net.sendArena({
      action: 'start',
      seed: this.seed,
      format: this.format,
      opponentMode: this.opponentMode,
      botSkill: this.botSkill,
      templateIdx: this.layout?.templateIdx ?? -1,
      tntRun: this.tntRun,
    })
  }

  // Pick safest nearby tile for AI bot recovery, unstuck escape, or TNT avoidance
  findSafeTile(x, y, z, preferCenter = false, exclude = null) {
    let best = null
    let bestScore = Infinity
    for (const b of this.blocks) {
      if (b === exclude || b.kind === 6 || b.kind === 3) continue
      if (b.state === 'gone' || b.state === 'cracking') continue
      const d = hypot(b.x - x, b.z - z)
      const dy = b.y - y
      if (dy > 2.4) continue
      let score = d + (dy > 0.5 ? dy * 1.4 : 0)
      if (b.state === 'ignited') score += 5.5
      if (b.kind === 11 && (y < -1.2 || hypot(x, z) > 8.5)) score -= 5.2
      if (preferCenter) score += hypot(b.x, b.z) * 0.42
      if (score < bestScore) {
        bestScore = score
        best = b
      }
    }
    return best
  }

  stepBot(bot, dt) {
    if (!bot.alive) {
      bot.rig.body.visible = false
      bot.tag.hidden = true
      return
    }
    const skill = BOT_SKILLS[this.botSkill] || BOT_SKILLS.balanced
    bot.rig.body.visible = true
    bot.dashCool = max(0, bot.dashCool - dt)
    bot.punchCool = max(0, bot.punchCool - dt)
    bot.hitFlash = max(0, bot.hitFlash - dt)
    bot.stun = max(0, (bot.stun || 0) - dt)
    bot.unstuckTimer = max(0, (bot.unstuckTimer || 0) - dt)

    // Advance bot's active boxing punch
    if (bot.punch) {
      const a = bot.punch
      a.age += dt
      const t1 = a.a,
        t2 = a.a + a.s,
        t3 = t2 + a.r
      if (a.age < t1) {
        a.phase = 'anticipation'
        a.progress = a.age / t1
      } else if (a.age < t2) {
        a.phase = 'strike'
        a.progress = (a.age - t1) / a.s
        if (!a.hitDone) {
          a.hitDone = true
          this.resolveBotPunch(bot, a, skill)
        }
      } else if (a.age < t3) {
        a.phase = 'recovery'
        a.progress = (a.age - t2) / a.r
      } else {
        bot.punch = null
      }
    }

    // During countdown, bots stand poised in boxing guard facing center!
    if (this.state === 'countdown') {
      bot.face = atan2(bot.x, bot.z)
      bot.vx = bot.vy = bot.vz = 0
      this.animateBot(bot, dt)
      return
    }

    // Choose target: nearest living opponent (player OR another bot in 1v1v1!)
    const candidates = []
    if (this.localAlive) {
      const p = this.game.player
      candidates.push({ x: p.x, y: p.y, z: p.z, kb: this.localKb, isPlayer: true })
    }
    for (const other of this.bots) {
      if (other !== bot && other.alive)
        candidates.push({ x: other.x, y: other.y, z: other.z, kb: other.kb, bot: other })
    }
    candidates.sort(
      (a, b) =>
        hypot(a.x - bot.x, a.z - bot.z) - hypot(b.x - bot.x, b.z - bot.z),
    )
    const target = candidates[0] || null

    // Rotate tactical intent dynamically so bots feel human, varied & unpredictable!
    bot.intentTimer -= dt
    if (bot.intentTimer <= 0) {
      const r = Math.random()
      const nearRim = hypot(bot.x, bot.z) > 7.4
      bot.intent = nearRim && r < 0.5
        ? 'center'
        : r < 0.42
          ? 'press'
          : r < 0.76
            ? 'strafe'
            : 'bait'
      bot.intentTimer =
        bot.intent === 'bait'
          ? 0.45 + Math.random() * 0.45
          : 0.85 + Math.random() * 1.15
      if (Math.random() < 0.55) bot.strafeDir *= -1
    }

    // Live stuck detector (checks every 0.25s while fighting & grounded)
    bot.checkTimer += dt
    if (bot.checkTimer >= 0.25) {
      const moved = hypot(bot.x - bot.lastCheckX, bot.z - bot.lastCheckZ)
      bot.lastCheckX = bot.x
      bot.lastCheckZ = bot.z
      const distGoal = target ? hypot(target.x - bot.x, target.z - bot.z) : 0
      if (bot.floor && bot.stun <= 0 && moved < 0.3 && distGoal > 1.8) {
        bot.stuckTimer += bot.checkTimer
      } else {
        bot.stuckTimer = max(0, bot.stuckTimer - bot.checkTimer * 0.8)
      }
      bot.checkTimer = 0
      if (bot.stuckTimer >= 0.55) {
        // Trigger clean Unstuck Escape!
        bot.stuckTimer = 0
        bot.strafeDir *= -1
        bot.unstuckTimer = 0.85
        bot.unstuckTarget = this.findSafeTile(
          bot.x,
          bot.y,
          bot.z,
          true,
          bot.floor,
        )
        if (bot.floor) {
          bot.vy = 6.9
          bot.floor = null
        }
      }
    }

    // Check ground & TNT hazard right under feet
    const standingTile = bot.floor
    const inDanger =
      !standingTile ||
      standingTile.state === 'ignited' ||
      standingTile.state === 'cracking' ||
      bot.y < -1.5

    let goalX = target ? target.x : 0
    let goalZ = target ? target.z : 0
    let wantJump = false

    if (bot.unstuckTimer > 0 && bot.unstuckTarget && bot.unstuckTarget.state !== 'gone') {
      goalX = bot.unstuckTarget.x
      goalZ = bot.unstuckTarget.z
      if (hypot(goalX - bot.x, goalZ - bot.z) > 1.9) wantJump = true
    } else if (inDanger) {
      const safe = this.findSafeTile(bot.x, bot.y, bot.z, true)
      if (safe) {
        goalX = safe.x
        goalZ = safe.z
        const distSafe = hypot(safe.x - bot.x, safe.z - bot.z)
        if (distSafe > 1.85 || safe.y > bot.y + 0.35) wantJump = true
      }
    } else if (bot.intent === 'center') {
      const safeCenter = this.findSafeTile(bot.x, bot.y, bot.z, true)
      if (safeCenter) {
        goalX = safeCenter.x
        goalZ = safeCenter.z
        if (hypot(goalX - bot.x, goalZ - bot.z) > 2.1 || safeCenter.y > bot.y + 0.35)
          wantJump = true
      }
    } else if (target) {
      const tdx = target.x - bot.x,
        tdz = target.z - bot.z,
        tDist = hypot(tdx, tdz) || 1
      const tx = tdx / tDist,
        tz = tdz / tDist
      // Tangent vector for natural boxing circle-strafing
      const sx = -tz * bot.strafeDir,
        sz = tx * bot.strafeDir

      if (bot.intent === 'strafe' && tDist < 4.4) {
        const radial = tDist > 2.8 ? 0.45 : tDist < 2.0 ? -0.45 : 0
        goalX = bot.x + (tx * radial + sx * 0.9) * 3.0
        goalZ = bot.z + (tz * radial + sz * 0.9) * 3.0
      } else if (bot.intent === 'bait' && tDist < 4.0) {
        goalX = bot.x + (-tx * 0.72 + sx * 0.65) * 2.6
        goalZ = bot.z + (-tz * 0.72 + sz * 0.65) * 2.6
      } else {
        // Slight angled boxing approach instead of robotic straight beeline
        goalX = target.x + sx * min(1.1, tDist * 0.28)
        goalZ = target.z + sz * min(1.1, tDist * 0.28)
      }

      // Check ahead for void gaps or jumpable ledges
      const gdx = goalX - bot.x,
        gdz = goalZ - bot.z,
        gDist = hypot(gdx, gdz) || 1
      const probeX = bot.x + (gdx / gDist) * 1.35,
        probeZ = bot.z + (gdz / gDist) * 1.35
      const hasAhead = this.blocks.some(
        (b) =>
          b.state !== 'gone' &&
          b.kind !== 6 &&
          b.kind !== 3 &&
          inside(b, probeX, probeZ, 0.36) &&
          abs(b.y - bot.y) < 1.5,
      )
      if (!hasAhead) {
        // Verify there IS a landing tile across the gap before blindly jumping into open void!
        const farX = bot.x + (gdx / gDist) * 3.1,
          farZ = bot.z + (gdz / gDist) * 3.1
        const canLandAcross = this.blocks.some(
          (b) =>
            b.state !== 'gone' &&
            b.kind !== 6 &&
            b.kind !== 3 &&
            inside(b, farX, farZ, 0.8) &&
            b.y - bot.y < 1.5 &&
            b.y > this.layout.voidY + 1,
        )
        if (canLandAcross && tDist > 2.1) {
          wantJump = true
        } else {
          // Don't suicide into void — pivot to nearest trampoline or safer center tile!
          const safe = this.findSafeTile(bot.x, bot.y, bot.z, true, bot.floor)
          if (safe) {
            goalX = safe.x
            goalZ = safe.z
            if (hypot(safe.x - bot.x, safe.z - bot.z) > 2.0) wantJump = true
          }
        }
      }
      if (target.y > bot.y + 0.5 && tDist < 4.5) wantJump = true
    }

    // Steering & acceleration (suppressed cleanly during brief hitstun!)
    const dx = goalX - bot.x,
      dz = goalZ - bot.z
    const dist = hypot(dx, dz)
    if (bot.stun <= 0 && dist > 0.22) {
      let nx = dx / dist,
        nz = dz / dist
      // Avoid running face-first into perimeter Wall-Run walls (kind: 6) or tall pillars!
      const wallAhead = this.blocks.find(
        (b) =>
          (b.kind === 6 || (b.kind === 4 && b.y > bot.y + 0.35)) &&
          inside(b, bot.x + nx * 0.85, bot.z + nz * 0.85, 0.35) &&
          bot.y < b.y - 0.15 &&
          bot.y + 1.7 > b.y - (b.h ?? 4),
      )
      if (wallAhead) {
        if (wallAhead.kind === 4 && wallAhead.y <= bot.y + 1.35) {
          wantJump = true
        } else {
          // Slide smoothly along tangent instead of getting stuck on wall!
          const tx = -nz * bot.strafeDir,
            tz = nx * bot.strafeDir
          nx = tx
          nz = tz
        }
      }
      const speedMult = bot.intent === 'bait' ? 0.78 : bot.intent === 'strafe' ? 0.88 : 1
      const maxSpeed = skill.speed * speedMult
      const accel = bot.floor ? skill.accel : skill.accel * 0.34
      bot.vx += (nx * maxSpeed - bot.vx) * min(1, accel * dt)
      bot.vz += (nz * maxSpeed - bot.vz) * min(1, accel * dt)
      const fx =
        target && hypot(target.x - bot.x, target.z - bot.z) < 4.8
          ? target.x - bot.x
          : nx
      const fz =
        target && hypot(target.x - bot.x, target.z - bot.z) < 4.8
          ? target.z - bot.z
          : nz
      const desiredYaw = atan2(-fx, -fz)
      const diff = atan2(sin(desiredYaw - bot.face), cos(desiredYaw - bot.face))
      bot.face += diff * min(1, skill.turnRate * dt)
    }

    // Jump & fair, skill-gated double-jump air recovery (no instant velocity teleport!)
    if (bot.floor) {
      bot.airFallTime = 0
      bot.triedRecover = false
      if (wantJump && bot.stun <= 0) {
        bot.vy = 7.4
        bot.floor = null
      }
    } else if (bot.vy < -2.0) {
      bot.airFallTime += dt
      if (
        !bot.triedRecover &&
        bot.jumpsLeft > 0 &&
        bot.stun <= 0 &&
        bot.airFallTime >= skill.recoverDelay
      ) {
        bot.triedRecover = true
        const chance = max(0.14, skill.recoverChance - bot.kb * 0.0045)
        if (Math.random() < chance) {
          const safe = this.findSafeTile(bot.x, bot.y - 0.8, bot.z, true)
          if (safe && hypot(safe.x - bot.x, safe.z - bot.z) < 9.5) {
            bot.jumpsLeft--
            const sx = safe.x - bot.x,
              sz = safe.z - bot.z,
              sd = hypot(sx, sz) || 1
            const c = skill.airControl
            bot.vx = bot.vx * (1 - c) + (sx / sd) * 5.9 * c
            bot.vz = bot.vz * (1 - c) + (sz / sd) * 5.9 * c
            bot.vy = 7.8
          }
        }
      }
    }

    // Throw varied, humanlike boxing punches (never while stunned or backing off!)
    if (
      target &&
      bot.stun <= 0 &&
      bot.intent !== 'bait' &&
      !bot.punch &&
      bot.punchCool <= 0 &&
      hypot(target.x - bot.x, target.z - bot.z) < 2.25 &&
      abs(target.y - bot.y) < 1.3
    ) {
      const r = Math.random()
      const idx =
        (target.kb || 0) >= 48 && r < 0.38
          ? 3
          : r < 0.42
            ? 0
            : r < 0.74
              ? 1
              : 2
      const move = BOT_COMBO[idx]
      const [cMin, cMax] = skill.punchCool
      bot.burstCount = (bot.burstCount || 0) + 1
      bot.punchCool = cMin + Math.random() * (cMax - cMin)
      if (bot.burstCount >= 2 && Math.random() < 0.65) {
        bot.burstCount = 0
        bot.intent = 'bait'
        bot.intentTimer = 0.45 + Math.random() * 0.35
      }
      bot.punch = {
        ...move,
        age: 0,
        phase: 'anticipation',
        progress: 0,
        hitDone: false,
      }
    }

    // Gravity + integration + horizontal wall pushout + tile/trampoline landing
    const prevY = bot.y
    bot.vy -= 21 * dt
    bot.x += bot.vx * dt
    bot.y += bot.vy * dt
    bot.z += bot.vz * dt

    // Keep bot from clipping into tall walls / pillars horizontally
    for (const b of this.blocks) {
      if (b.state === 'gone' || b.kind === 3 || b.kind === 11) continue
      const botY = b.y - (b.h ?? 4)
      if (bot.y >= b.y - 0.14 || bot.y + 1.7 <= botY + 0.05) continue
      const hx = b.w / 2 + 0.28,
        hz = b.d / 2 + 0.28
      const ox = bot.x - b.x,
        oz = bot.z - b.z
      const penX = hx - abs(ox),
        penZ = hz - abs(oz)
      if (penX > 0 && penZ > 0) {
        if (penX < penZ) {
          bot.x = b.x + (ox >= 0 ? hx : -hx)
          bot.vx *= -0.2
        } else {
          bot.z = b.z + (oz >= 0 ? hz : -hz)
          bot.vz *= -0.2
        }
      }
    }

    bot.floor = null
    if (bot.vy <= 0) {
      for (const b of this.blocks) {
        if (b.state === 'gone' || b.kind === 6 || b.kind === 3) continue
        if (
          inside(b, bot.x, bot.z, 0.26) &&
          prevY >= b.y - 0.18 &&
          bot.y <= b.y + 0.08
        ) {
          bot.y = b.y
          if (b.kind === 11) {
            // Trampoline rebound!
            bot.vy = 13.8
            bot.jumpsLeft = 1
            bot.triedRecover = false
            const toCenter = hypot(bot.x, bot.z) || 1
            bot.vx = (-bot.x / toCenter) * 4.2
            bot.vz = (-bot.z / toCenter) * 4.2
            audio.playCombatSfx('throw')
          } else {
            bot.vy = 0
            bot.floor = b
            bot.jumpsLeft = 1
            if (b.tnt) this.igniteTile(b, false)
          }
          break
        }
      }
    }

    // Void ring-out elimination!
    if (bot.y < this.layout.voidY) {
      bot.alive = false
      bot.rig.body.visible = false
      bot.tag.hidden = true
      audio.chime('checkpoint')
      this.game.message(bot.name + ' knocked out!')
      this.game.chat?.push('', '[Arena] 💥 ' + bot.name + ' fell into the void!', 'sys')
      return
    }

    this.animateBot(bot, dt)
  }

  resolveBotPunch(bot, move, skill = BOT_SKILLS.balanced) {
    const fx = -sin(bot.face),
      fz = -cos(bot.face)
    const dmg = Math.round(move.dmg * (skill?.dmgScale ?? 0.88))
    const force = move.force * (skill?.dmgScale ?? 0.88)
    audio.playCombatSfx(move.kind)
    // Check player hit
    if (this.localAlive) {
      const p = this.game.player
      const dx = p.x - bot.x,
        dz = p.z - bot.z,
        dist = hypot(dx, dz)
      if (dist < 2.38 && abs(p.y - bot.y) < 1.35) {
        const dot = (dx * fx + dz * fz) / max(0.001, dist)
        if (dot > 0.3) {
          this.receiveKnock(fx, fz, dmg, force, move.kind, bot.name, bot)
          return
        }
      }
    }
    // Check other bots in 1v1v1!
    for (const other of this.bots) {
      if (other === bot || !other.alive) continue
      const dx = other.x - bot.x,
        dz = other.z - bot.z,
        dist = hypot(dx, dz)
      if (dist < 2.38 && abs(other.y - bot.y) < 1.35) {
        other.kb += dmg
        other.stun = max(other.stun || 0, 0.24)
        const launch = (4.4 + force * 0.6) * (1 + other.kb / 80)
        other.vx = fx * launch
        other.vz = fz * launch
        other.vy = max(other.vy, 3.0 + (move.kind === 'uppercut' ? 4.4 : 0.7))
        other.floor = null
        audio.playCombatSfx('punchHit')
        this.spawnDebris(other.x, other.y + 1.2, other.z, 0xffd25a, 6)
        return
      }
    }
  }

  animateBot(bot, dt) {
    const { body, hip, torso, limbs, weapons, buckler } = bot.rig
    weapons.bow.visible =
      weapons.spear.visible =
      weapons.blade.visible =
      weapons.skyblade.visible =
      weapons.arc.visible =
      weapons.streak.visible =
      buckler.root.visible =
        false
    const spd = hypot(bot.vx, bot.vz)
    const run = min(1, spd / 5)
    bot.phase += dt * (6 + spd * 1.45)

    body.position.set(bot.x, bot.y, bot.z)
    body.rotation.y = bot.face
    hip.position.y =
      0.895 + 0.014 * sin(this.elapsed * 3) + run * 0.009 * sin(bot.phase * 2)
    hip.rotation.set(0, 0, 0)
    torso.rotation.set(-0.035 - run * 0.24, 0, 0)

    const air = !bot.floor
    for (const { s, thigh, shin, arm, fore } of limbs) {
      const stride = s * sin(bot.phase) * run
      thigh.rotation.set(
        air ? 0.49 + s * 0.51 : stride * 0.8 + 0.16 * run,
        0,
        s * 0.1,
      )
      shin.rotation.set(
        air ? -0.89 + s * 0.22 : -max(0, s * cos(bot.phase)) * 0.91 * run,
        0,
        0,
      )
      arm.rotation.set(
        air ? 0.55 - s * 1.1 : -stride * 0.91 - 0.21 - run * 0.3,
        0,
        s * (0.14 + 0.12 * run),
      )
      fore.rotation.set(0.31 + 0.81 * run, 0, 0)
    }

    applyBoxingPose(limbs, torso, hip, bot.punch, 0.95, this.elapsed)
  }

  step(dt) {
    if (!this.active || !this.layout) return
    this.elapsed += dt
    const p = this.game.player

    this.localParryWindow = max(0, this.localParryWindow - dt)
    this.localParryCool = max(0, this.localParryCool - dt)
    this.localGuardTime = max(0, this.localGuardTime - dt)
    p.guarding = this.localGuardTime > 0
    p.parryFlash = max(0, (p.parryFlash || 0) - dt)

    // Debris & floating popup updates
    for (const d of this.debris) {
      d.life -= dt
      d.vy -= 18 * dt
      d.mesh.position.x += d.vx * dt
      d.mesh.position.y += d.vy * dt
      d.mesh.position.z += d.vz * dt
      d.mesh.rotation.x += 10 * dt
      d.mesh.rotation.z += 7 * dt
      if (d.life <= 0) arenaRoot.remove(d.mesh)
    }
    this.debris = this.debris.filter((d) => d.life > 0)
    for (const n of this.popups) {
      n.life -= dt
      n.point.y += dt * 1.8
      if (n.life <= 0) n.label.remove()
    }
    this.popups = this.popups.filter((n) => n.life > 0)

    if (this.state === 'waiting') {
      // Free warm-up while waiting for real players in room; respawn safely if falling off
      if (p.y < this.layout.voidY) {
        p.spawn(this.game.checkpoint)
        p.voidFloor = (this.layout?.voidY ?? -7.5) - 2
      }
      const totalSlots = this.format === '1v1v1' ? 3 : 2
      const readyPeers = Array.from(net.peers.values()).filter(
        (peer) => peer.mode === 'Arena',
      )
      if (1 + readyPeers.length >= totalSlots) {
        this.buildRound(this.seed, this.layout.templateIdx)
        this.broadcastRoundStart()
      }
      return
    }

    if (this.state === 'countdown') {
      const prevSec = Math.ceil(this.timer)
      this.timer -= dt
      const nextSec = Math.ceil(this.timer)
      // Keep local player poised on starting pad during countdown
      p.x = this.game.checkpoint.x
      p.y = this.game.checkpoint.y
      p.z = this.game.checkpoint.z
      p.vx = p.vy = p.vz = 0
      p.boxingStance = 1.5
      if (nextSec !== prevSec && nextSec > 0) {
        audio.chime('start')
        this.game.message(String(nextSec) + '…')
      }
      if (this.timer <= 0) {
        this.state = 'fight'
        audio.chime('finish')
        this.game.message('FIGHT! Knock rivals off the arena!')
      }
      for (const b of this.bots) this.stepBot(b, dt)
      return
    }

    if (this.state === 'round_over') {
      this.timer -= dt
      for (const b of this.bots) this.animateBot(b, dt)
      if (this.timer <= 0) {
        this.round++
        this.enter({
          format: this.format,
          templateIdx: this.selectedTemplate,
          tntRun: this.tntRun,
          resetMatch: false,
        })
        this.broadcastRoundStart()
      }
      return
    }

    if (this.state === 'match_over') return

    // === FIGHT PHASE ===
    // 1. Check TNT-Run tile under local player's feet (and remote peers)
    if (this.localAlive && p.floor && p.floor.tnt) {
      this.igniteTile(p.floor, false)
    }
    for (const peer of net.peers.values()) {
      if (peer.mode !== 'Arena') continue
      for (const t of this.layout.tiles) {
        if (
          t.tnt &&
          t.state === 'solid' &&
          inside(t, peer.x || 0, peer.z || 0, 0.25) &&
          abs((peer.y || 0) - t.y) < 0.28
        ) {
          this.igniteTile(t, true)
        }
      }
    }

    // 2. Step all TNT-Run tile decay animations
    let blocksDirty = false
    for (const t of this.layout.tiles) {
      if (t.state === 'ignited' || t.state === 'cracking') {
        t.timer += dt
        if (t.timer >= 0.42 && t.state === 'ignited') {
          t.state = 'cracking'
          if (t.mat) t.mat.color.set(0xff384c)
        }
        const shake = t.state === 'cracking' ? 0.055 : 0.025
        if (t.mesh) {
          t.mesh.position.x = t.x + (Math.random() - 0.5) * shake
          t.mesh.position.y =
            t.y - t.h / 2 - (t.state === 'cracking' ? 0.09 : 0.02)
          t.mesh.position.z = t.z + (Math.random() - 0.5) * shake
        }
        if (t.topStrip) {
          t.topStrip.position.x = t.mesh.position.x
          t.topStrip.position.y = t.mesh.position.y + t.h / 2 + 0.025
          t.topStrip.position.z = t.mesh.position.z
        }
        if (t.timer >= 0.72) {
          t.state = 'gone'
          t.fallV = -2.2
          blocksDirty = true
          audio.playCombatSfx('tileDrop')
          this.spawnDebris(t.x, t.y, t.z, 0xff5a45, 5)
        }
      } else if (t.state === 'gone' && t.mesh && t.mesh.visible) {
        t.fallV -= 20 * dt
        t.mesh.position.y += t.fallV * dt
        t.mesh.rotation.x += 2.6 * dt
        t.mesh.rotation.z += 1.9 * dt
        if (t.topStrip) t.topStrip.visible = false
        if (t.mesh.position.y < this.layout.voidY - 5) t.mesh.visible = false
      }
    }
    if (blocksDirty) {
      this.blocks = [
        ...this.layout.solids,
        ...this.layout.tiles.filter((t) => t.state !== 'gone'),
      ]
      this.game.blocks = this.blocks
      if (p.floor && p.floor.state === 'gone') p.floor = null
    }

    // 3. Step AI bots
    for (const bot of this.bots) this.stepBot(bot, dt)

    // 4. Check local player void fall
    if (this.localAlive && p.y < this.layout.voidY) {
      this.localAlive = false
      audio.chime('start')
      this.game.message('RING OUT! You fell into the void!')
    }

    // 5. Check round winner!
    const aliveList = []
    if (this.localAlive)
      aliveList.push({ id: net.id, name: profiles.current.name || 'You', isLocal: true })
    for (const bot of this.bots)
      if (bot.alive) aliveList.push({ id: bot.id, name: bot.name })
    for (const peer of net.peers.values()) {
      if (peer.mode === 'Arena' && (peer.y ?? 0) >= this.layout.voidY)
        aliveList.push({ id: peer.id, name: peer.name || 'Rival' })
    }

    if (aliveList.length <= 1) {
      const winner = aliveList[0] || null
      this.winnerName = winner ? winner.name : 'Draw'
      if (winner) {
        const prev = this.scores.get(winner.id) || 0
        this.scores.set(winner.id, prev + 1)
      }
      const winScore = winner ? this.scores.get(winner.id) || 0 : 0
      if (winner && winScore >= this.targetWins) {
        this.state = 'match_over'
        this.matchWinner = winner.name
        const won = Boolean(winner.isLocal)
        const reward = won
          ? this.format === '1v1v1'
            ? 40
            : 25
          : 10
        if (this.game?.campaign) this.game.campaign.rewardEssence(reward)
        else profiles.addEssence(reward)
        if (won) {
          profiles.update({
            arenaWins: (profiles.current.stats.arenaWins || 0) + 1,
          })
          audio.chime('record')
        } else {
          audio.chime('finish')
        }
        this.game.chat?.push(
          '',
          '[Arena] 🏆 ' +
            winner.name +
            ' won the ' +
            this.format.toUpperCase() +
            ' Sumo match! (+' +
            reward +
            ' Essence)',
          'sys',
        )
        this.game.menu?.('arena_end')
      } else {
        this.state = 'round_over'
        this.timer = 2.4
        audio.chime(winner?.isLocal ? 'finish' : 'checkpoint')
        this.game.message(
          (winner ? '🏆 ' + winner.name + ' wins Round ' + this.round + '!' : 'Round Draw!') +
            ' · Next random arena…',
        )
      }
    }
  }

  hud() {
    if (!this.active || !this.layout) return
    const hudEl = $('arenaHud')
    if (hudEl) {
      hudEl.hidden = false
      const myName = profiles.current.name || 'You'
      const myWins = this.scores.get(net.id) || 0
      const parts = [
        myName +
          ' ' +
          (this.localAlive ? this.localKb + '%' : 'OUT') +
          ' (' +
          myWins +
          ')',
      ]
      for (const b of this.bots) {
        const w = this.scores.get(b.id) || 0
        parts.push(
          b.name + ' ' + (b.alive ? b.kb + '%' : 'OUT') + ' (' + w + ')',
        )
      }
      for (const peer of net.peers.values()) {
        if (peer.mode !== 'Arena') continue
        const w = this.scores.get(peer.id) || 0
        const alive = (peer.y ?? 0) >= this.layout.voidY
        parts.push(
          (peer.name || 'Rival') +
            ' ' +
            (alive ? 'LIVE' : 'OUT') +
            ' (' +
            w +
            ')',
        )
      }
      const totalSlots = this.format === '1v1v1' ? 3 : 2
      const readyCount =
        1 +
        Array.from(net.peers.values()).filter((peer) => peer.mode === 'Arena')
          .length
      const status =
        this.state === 'waiting'
          ? 'WAITING FOR PLAYERS (' +
            readyCount +
            '/' +
            totalSlots +
            ') · Share #room=' +
            net.room
          : this.state === 'countdown'
            ? 'STARTS IN ' + Math.max(1, Math.ceil(this.timer))
            : this.state === 'round_over'
              ? this.winnerName.toUpperCase() + ' WINS ROUND'
              : this.layout.name.toUpperCase() +
                (this.tntRun ? ' · TNT RUN' : ' · SUMO')
      hudEl.textContent =
        this.format.toUpperCase() +
        ' · R' +
        this.round +
        ' · ' +
        status +
        '   |   ' +
        parts.join('  ·  ')
    }

    // Project bot overhead KB% tags
    for (const bot of this.bots) {
      if (!bot.alive || this.game.paused) {
        bot.tag.hidden = true
        continue
      }
      this.projVec.set(bot.x, bot.y + 2.32, bot.z).project(cam)
      const onScreen =
        this.projVec.z > 0 &&
        this.projVec.z < 1 &&
        abs(this.projVec.x) < 1.02
      bot.tag.hidden = !onScreen
      if (onScreen) {
        bot.tag.style.left = (this.projVec.x + 1) * 50 + '%'
        bot.tag.style.top = (1 - this.projVec.y) * 50 + '%'
        bot.nameEl.textContent = bot.name + ' · ' + bot.kb + '% KB'
      }
    }

    // Project damage / knockback popups
    for (const n of this.popups) {
      const v = n.point.clone().project(cam)
      n.label.hidden = v.z < 0 || v.z > 1
      if (!n.label.hidden) {
        n.label.style.cssText =
          'left:' +
          (1 + v.x) * 50 +
          '%;top:' +
          (1 - v.y) * 50 +
          '%;opacity:' +
          min(1, n.life * 4)
      }
    }
  }
}

export function arenaPanel({ el, btn, grid, game, page, menu, resume, panel }) {
  const s = game.sumo
  if (page === 'arena_end') {
    const won =
      s.matchWinner.toLowerCase() ===
      (profiles.current.name || 'You').toLowerCase()
    const card = el('div', '')
    card.className = 'authCard ' + (won ? 'ok' : 'warn')
    el(
      'strong',
      won ? '🏆 Match Victory!' : '💥 ' + s.matchWinner + ' Wins the Match!',
      card,
    )
    el(
      'p',
      s.format.toUpperCase() +
        ' Sumo Parkour · Final Arena: ' +
        (s.layout?.name || 'Random') +
        ' · Total PVP Wins: ' +
        (profiles.current.stats.arenaWins || 0),
      card,
    )
    btn(
      'Play Again (New Random Arena)',
      () => {
        game.startArena({
          format: s.format,
          templateIdx: s.selectedTemplate,
          tntRun: s.tntRun,
        })
        resume()
      },
      panel,
      true,
    )
    const row = grid()
    btn(
      s.format === '1v1' ? 'Switch to 1v1v1 Brawl' : 'Switch to 1v1 Duel',
      () => {
        game.startArena({
          format: s.format === '1v1' ? '1v1v1' : '1v1',
          templateIdx: -1,
          tntRun: s.tntRun,
        })
        resume()
      },
      row,
    )
    btn('Arena Settings', () => menu('arena'), row)
    btn('Return to Hub', () => {
      game.switch('Hub')
      resume()
    })
    return
  }

  el(
    'p',
    'Knock rivals into the void using 4-hit Boxing combos (LMB), Buckler Parries (Q/F), Trampolines, and Wall-Runs while TNT-Run tiles crumble beneath your feet! Play solo vs athletic AI or with live friends / party.',
  )

  el('small', 'MATCH FORMAT')
  const fmtRow = grid()
  btn(
    '⚔️ 1v1 Sumo Duel',
    () => {
      s.format = '1v1'
      menu('arena')
    },
    fmtRow,
    s.format === '1v1',
  )
  btn(
    '🔥 1v1v1 Three-Way Brawl',
    () => {
      s.format = '1v1v1'
      menu('arena')
    },
    fmtRow,
    s.format === '1v1v1',
  )

  el('small', 'OPPONENTS (BOTS VS REAL PLAYERS)')
  const oppRow = el('div', '')
  oppRow.className = 'authTabs'
  for (const [id, label] of [
    ['bots', '🤖 Bots Only'],
    ['players', '👥 Real Players Only'],
    ['auto', '🌐 Auto Fill'],
  ]) {
    btn(
      label,
      () => {
        s.opponentMode = id
        menu('arena')
      },
      oppRow,
      s.opponentMode === id,
    )
  }

  if (s.opponentMode !== 'players') {
    el('small', 'BOT DIFFICULTY')
    const skillRow = el('div', '')
    skillRow.className = 'authTabs'
    for (const [id, cfg] of Object.entries(BOT_SKILLS)) {
      btn(
        cfg.label,
        () => {
          s.botSkill = id
          menu('arena')
        },
        skillRow,
        s.botSkill === id,
      )
    }
  } else {
    const arenaPeers = Array.from(net.peers.values()).filter(
      (p) => p.mode === 'Arena',
    ).length
    const needed = s.format === '1v1v1' ? 3 : 2
    el(
      'p',
      'Real Players Only — no AI bots will spawn. Currently ' +
        (1 + arenaPeers) +
        '/' +
        needed +
        ' fighters in #' +
        net.room +
        '. Invite friends with the room link or /p warp!',
    )
  }

  el('small', 'ARENA POOL')
  const mapRow = el('div', '')
  mapRow.className = 'authTabs'
  btn(
    '🎲 Random',
    () => {
      s.selectedTemplate = -1
      menu('arena')
    },
    mapRow,
    s.selectedTemplate === -1,
  )
  ARENA_TEMPLATES.forEach((tpl, i) => {
    btn(
      tpl.name,
      () => {
        s.selectedTemplate = i
        menu('arena')
      },
      mapRow,
      s.selectedTemplate === i,
    )
  })
  if (s.selectedTemplate >= 0) {
    el('p', ARENA_TEMPLATES[s.selectedTemplate].desc)
  }

  const ruleRow = grid()
  btn(
    s.tntRun ? '🧨 TNT-Run Crumbling Floor: ON' : '🧱 Classic Solid Sumo: ON',
    () => {
      s.tntRun = !s.tntRun
      menu('arena')
    },
    ruleRow,
    s.tntRun,
  )
  btn(
    s.opponentMode === 'players'
      ? 'Enter ' + s.format.toUpperCase() + ' Player Lobby →'
      : 'Start ' + s.format.toUpperCase() + ' Match →',
    () => {
      game.startArena({
        format: s.format,
        opponentMode: s.opponentMode,
        botSkill: s.botSkill,
        templateIdx: s.selectedTemplate,
        tntRun: s.tntRun,
      })
      resume()
    },
    ruleRow,
    true,
  )

  if (net.party?.leaderId === net.id) {
    btn('Warp Party Into This Arena (/p warp)', () => {
      game.startArena({
        format: s.format,
        opponentMode: s.opponentMode,
        botSkill: s.botSkill,
        templateIdx: s.selectedTemplate,
        tntRun: s.tntRun,
      })
      game.chat.submit('/p warp', true)
      resume()
    })
  }

  btn('All modes', () => menu('modes'))
}
