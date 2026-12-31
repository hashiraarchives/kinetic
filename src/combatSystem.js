import { playCombatSfx as sound } from './audioService.js'
import {
  rarities,
  colors,
  gear,
  display,
  variant,
  attack,
  advanceAttack,
  radius,
  parts,
  fullSet,
  power,
} from './rpgLoot.js'
import {
  T,
  group,
  mesh,
  box,
  white,
  batchGroup,
  cam,
  $,
} from './world.js'
import { inside } from './physics.js'
import { profiles } from './profileService.js'
import { net } from './netService.js'
import { remoteHitboxes, getRemoteAvatarPos } from './remoteAvatars.js'
const { hypot, sin, cos, abs, min, max, PI } = Math,
  V = T.Vector3
export const arena = group()
arena.visible = false
export const terrain = []
const glow = new T.MeshBasicMaterial({ color: 0x66f7ee }),
  ember = new T.MeshBasicMaterial({ color: 0xff6150 }),
  flame = new T.MeshBasicMaterial({ color: 0xffb347 }),
  bannerMat = new T.MeshStandardMaterial({
    color: 0x9b2434,
    flatShading: true,
    roughness: 0.85,
  }),
  goldMat = new T.MeshStandardMaterial({
    color: 0xd8a34f,
    metalness: 0.45,
    roughness: 0.35,
    flatShading: true,
  })
function plinth(x, y, z, w, d, kind = 2) {
  const h = y + 1
  terrain.push({ x, y, z, w, d, kind, h })
  const isFloor = y === 0 && w >= 30
  box(x, y - h / 2, z, w, h, d, isFloor ? 0xb99f7d : 0x5c586a, arena)
  box(
    x,
    y - 0.098,
    z,
    w + 0.015,
    0.21,
    d + 0.015,
    isFloor ? 0xcab291 : 0xd8d0c3,
    arena,
  )
  for (let s of [-1, 1]) {
    box(
      x,
      y - 0.25,
      z + (s * d) / 2,
      w,
      0.066,
      0.025,
      isFloor ? goldMat : glow,
      arena,
    )
    box(
      x + (s * w) / 2,
      y - 0.25,
      z,
      0.025,
      0.066,
      d,
      isFloor ? goldMat : glow,
      arena,
    )
  }
}
plinth(0, 0, -6, 36, 36)
for (let s of [-1, 1]) {
  plinth(6 * s, 1.3, -2, 3, 4, 4)
  plinth(9 * s, 2.9, -5, 4, 5)
  plinth(12 * s, 4.7, -9.5, 4, 4)
  plinth(12 * s, 6.45, -15, 5, 5)
  plinth(6 * s, 4.9, -17, 4, 4)
  plinth(4 * s, 3.6, -10, 0.4, 6, 6)
  for (let i = 0; i < 5; i++)
    box(s * 4, 2, -12 + i, 0.44, 0.2, 0.32, glow, arena)
  for (let j = 0; j < 5; j++) {
    const h = 6 + 4 * sin(j * 2) + j
    box(19 * s, h / 2, -23 + j * 8, 1.9, h, 2, 0xbba88c, arena)
    box(19 * s, h, -23 + j * 8, 2.15, 0.26, 2.15, 0xd8c8ae, arena)
    box(19 * s, h + 0.22, -23 + j * 8, 2, 0.12, 2, goldMat, arena)
  }
}
plinth(0, 3.2, -19, 5, 5)
plinth(0, 1.5, -15.5, 4, 2, 4)
// Central Colosseum sand medallion rings & inlaid cardinal lines
for (const [rad, thick, mat] of [
  [5.2, 0.08, goldMat],
  [9.6, 0.07, 0x8f775c],
  [14.2, 0.09, goldMat],
]) {
  const cRing = mesh(
    new T.TorusGeometry(rad, thick, 6, 48),
    mat,
    0,
    0.024,
    -6,
    arena,
    false,
  )
  cRing.rotation.x = -PI / 2
}
// Grand curved 2-tier Colosseum amphitheater colonnade ringing the arena
const brazierFlames = []
for (let i = 0; i < 24; i++) {
  const a = (i * 2 * PI) / 24
  const rx = 28.5 * sin(a),
    rz = -6 + 28.5 * cos(a)
  // Lower sandstone wall bay + pier
  const pier = box(rx, 4.4, rz, 2.1, 9.2, 2.4, 0xb9a487, arena, false)
  pier.rotation.y = a
  // Upper colonnade tier
  const upper = box(
    30.8 * sin(a),
    11.2,
    -6 + 30.8 * cos(a),
    2.4,
    6.4,
    2.8,
    0xa99276,
    arena,
    false,
  )
  upper.rotation.y = a
  // Recessed dark arch shadow & upper spectator entablature
  const mid = a + PI / 24
  const archWall = box(
    29.3 * sin(mid),
    2.2,
    -6 + 29.3 * cos(mid),
    5.6,
    4.6,
    1.1,
    0x433b44,
    arena,
    false,
  )
  archWall.rotation.y = mid
  const cornice = box(
    28.4 * sin(mid),
    8.9,
    -6 + 28.4 * cos(mid),
    7.8,
    0.9,
    2.8,
    0xd3c1a5,
    arena,
    false,
  )
  cornice.rotation.y = mid
  const crown = box(
    30.8 * sin(mid),
    14.5,
    -6 + 30.8 * cos(mid),
    8.4,
    1.0,
    3.2,
    0xc4b092,
    arena,
    false,
  )
  crown.rotation.y = mid
  if (i % 2 === 0) {
    const flag = box(
      27.1 * sin(a),
      6.8,
      -6 + 27.1 * cos(a),
      1.3,
      3.4,
      0.08,
      bannerMat,
      arena,
      false,
    )
    flag.rotation.y = a
    const trimFlag = box(
      27.04 * sin(a),
      5.2,
      -6 + 27.04 * cos(a),
      1.32,
      0.24,
      0.09,
      goldMat,
      arena,
      false,
    )
    trimFlag.rotation.y = a
  }
  if (i % 3 === 0) {
    const bx = 21.8 * sin(a),
      bz = -6 + 21.8 * cos(a)
    box(bx, 1.35, bz, 0.95, 2.7, 0.95, 0x484452, arena, false)
    box(bx, 2.85, bz, 1.35, 0.35, 1.35, goldMat, arena, false)
    brazierFlames.push([bx, 3.35, bz])
  }
}
for (let j = 0; j < 3; j++)
  mesh(
    new T.TorusGeometry(3.6 + j * 0.55, 0.055, 6, 48),
    j === 1 ? glow : goldMat,
    0,
    7,
    -24,
    arena,
  )
for (let i = -5; i <= 5; i++) {
  box(i * 3, 0.019, -6, 0.019, 0.01, 36, 0xa89275, arena)
  box(0, 0.019, i * 3 - 6, 36, 0.01, 0.019, 0xa89275, arena)
}
batchGroup(arena)
const torches = brazierFlames.map(([bx, by, bz]) => {
  const f = mesh(new T.OctahedronGeometry(0.42), flame, bx, by, bz, arena, false)
  f.scale.set(0.72, 1.35, 0.72)
  return f
})
const dynamic = group(0, 0, 0, arena),
  unit = new T.OctahedronGeometry(1),
  orb = new T.SphereGeometry(0.16, 8, 6),
  ring = new T.TorusGeometry(1, 0.035, 6, 48)
function halo(x, y, z, mat) {
  const o = mesh(ring, mat, x, y, z, dynamic, false)
  o.rotation.x = -PI / 2
  return o
}
const solid = (x, y, z) =>
  terrain.find((b) => inside(b, x, z) && y < b.y && y >= -1)
function support(x, z) {
  return terrain.reduce((h, b) => (inside(b, x, z) ? max(h, b.y) : h), -6)
}
function walkableSupport(x, z) {
  return terrain.reduce(
    (h, b) => (b.kind !== 6 && inside(b, x, z) ? max(h, b.y) : h),
    -6,
  )
}
export function enemyRadius(e) {
  return e.scale * (e.boss ? 0.78 : e.type === 'Golem' ? 0.7 : e.type === 'Sentinel' ? 0.48 : 0.42)
}
// Real-life anatomical multi-part combat hitboxes derived from live enemy pose (head, torso, arms, legs).
export function enemyHitboxes(e) {
  const pos = e.root.position,
    s = e.scale,
    yaw = e.root.rotation.y,
    sy = e.body.scale.y || 1,
    by = e.body.position.y || 0,
    brute = e.type === 'Golem'
  const cy = cos(yaw),
    siny = sin(yaw)
  const worldPt = (lx, ly, lz) =>
    new V(
      pos.x + (lx * cy + lz * siny) * s,
      pos.y + (ly * sy + by) * s,
      pos.z + (-lx * siny + lz * cy) * s,
    )
  const boxes = [
    { zone: 'head', center: worldPt(0, 1.58, 0), radius: 0.34 * s },
    { zone: 'torso', center: worldPt(0, 1.02, 0), radius: (brute ? 0.54 : 0.46) * s },
    { zone: 'legs', center: worldPt(0, 0.36, 0), radius: (brute ? 0.44 : 0.36) * s },
  ]
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1
    const ax = e.arms?.[i]?.rotation.x || 0
    // Arm reaches out from shoulder (0.49*side, 1.34, 0) along rotated forearm (-sin(ax) forward, -cos(ax) down)
    const reach = 0.46
    boxes.push({
      zone: 'arm',
      center: worldPt(
        side * (brute ? 0.62 : 0.52),
        1.34 - cos(ax) * reach,
        -sin(ax) * reach,
      ),
      radius: (brute ? 0.34 : 0.25) * s,
    })
  }
  return boxes
}
function segDistSq(a, b, p) {
  const abx = b.x - a.x,
    aby = b.y - a.y,
    abz = b.z - a.z
  const lenSq = abx * abx + aby * aby + abz * abz
  const t =
    lenSq > 1e-8
      ? min(
          1,
          max(0, ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / lenSq),
        )
      : 0
  const dx = a.x + abx * t - p.x,
    dy = a.y + aby * t - p.y,
    dz = a.z + abz * t - p.z
  return { distSq: dx * dx + dy * dy + dz * dz, t }
}
function hitBoxesSegment(a, b, zones, pad = 0) {
  let best = null
  for (const z of zones) {
    const rad = z.radius + pad
    const { distSq, t } = segDistSq(a, b, z.center)
    if (distSq <= rad * rad) {
      const score = t - (z.zone === 'head' ? 0.04 : 0)
      if (!best || score < best.score) best = { zone: z.zone, score, t }
    }
  }
  return best?.zone || null
}
function hitAnatomicalZone(a, b, e, pad = 0) {
  return hitBoxesSegment(a, b, enemyHitboxes(e), pad)
}
function enemyWallBlocked(x, y, z, r, h) {
  if (abs(x) + r > 18 || z - r < -24 || z + r > 12) return true
  for (const b of terrain) {
    if (b.y <= y + 0.2) continue
    const bot = b.y - (b.h ?? 12)
    if (bot >= y + h) continue
    if (inside(b, x, z, r)) return true
  }
  return false
}
function resolveEnemyWalls(e) {
  const pos = e.root.position,
    r = enemyRadius(e),
    h = 1.9 * e.scale
  // Clamp to Colosseum arena perimeter
  pos.x = max(-18 + r, min(18 - r, pos.x))
  pos.z = max(-24 + r, min(12 - r, pos.z))
  // 2-pass MTV pushout against any plinth/wall taller than enemy floor
  for (let pass = 0; pass < 2; pass++) {
    for (const b of terrain) {
      if (b.y <= pos.y + 0.2) continue
      const bot = b.y - (b.h ?? 12)
      if (bot >= pos.y + h) continue
      const hx = b.w / 2 + r,
        hz = b.d / 2 + r
      const dx = pos.x - b.x,
        dz = pos.z - b.z
      const penX = hx - abs(dx),
        penZ = hz - abs(dz)
      if (penX <= 0 || penZ <= 0) continue
      if (penX < penZ) pos.x = b.x + (dx >= 0 ? hx : -hx)
      else pos.z = b.z + (dz >= 0 ? hz : -hz)
    }
  }
}
const position = (p) => new V(p.x, p.y + 1.25, p.z)
const names = ['', 'Hands', 'Bow', 'Spear', 'Blade', 'Tonic', 'Skyblade']
const bowArc = new T.TorusGeometry(0.29, 0.035, 5, 16, PI)
const flashMat = new T.MeshBasicMaterial({ color: 0xffffff })
const beamMats = colors.map(
  (color) =>
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.27,
      depthWrite: false,
    }),
)
const lootMats = new Map()
function luminous(color) {
  if (!lootMats.has(color))
    lootMats.set(color, new T.MeshBasicMaterial({ color }))
  return lootMats.get(color)
}
function makeEnemy(type, x, z, wave, boss = false) {
  const brute = type === 'Golem',
    archer = type === 'Sentinel',
    y = support(x, z),
    root = group(x, y, z, dynamic)
  const tier = boss
      ? {
          level: 10 + wave,
          advanced: true,
          title: 'Imperator Champion',
          color: 0xffcc4d,
        }
      : variant(type, wave),
    core = boss
      ? 0x262030
      : tier.advanced
        ? 0x251737
        : brute
          ? 0x4e3d50
          : archer
            ? 0x52387f
            : 0x243048
  const light = luminous(tier.color),
    scale = boss
      ? 2.15
      : (brute ? 1.65 : archer ? 1.1 : 0.89) * (tier.advanced ? 1.16 : 1)
  const body = group(0, 0, 0, root)
  root.scale.setScalar(scale)
  box(0, 1, 0, 0.72, 0.8, 0.5, core, body)
  box(0, 1.56, 0, 0.58, 0.42, 0.5, core, body)
  const eyes = box(0, 1.56, 0.261, 0.44, 0.092, 0.035, light, body)
  box(0, 1, 0.258, 0.215, 0.215, 0.032, light, body).rotation.z = 0.785
  if (boss) {
    // Imperial gladiator helmet crest + gilded pauldrons + runic halberd
    box(0, 1.92, 0, 0.14, 0.34, 0.62, 0xb82435, body)
    box(0, 1.77, 0, 0.64, 0.1, 0.56, goldMat, body)
    box(0, 1.32, 0, 1.24, 0.26, 0.56, goldMat, body)
  }
  let arms = []
  for (let s of [-1, 1]) {
    const limb = group(0.49 * s, 1.34, 0, body)
    box(0, -0.32, 0, brute ? 0.44 : 0.22, 0.72, 0.35, core, limb)
    box(0, -0.62, 0, brute ? 0.48 : 0.26, 0.13, 0.39, light, limb)
    arms.push(limb)
    if (!archer) box(s * 0.19, 0.31, 0, 0.26, 0.62, 0.36, core, body)
    else
      box(0.59 * s, 1.56, 0, 0.1, 0.98, 0.11, light, body).rotation.z =
        -s * 0.45
  }
  if (boss) {
    // Champion war-halberd in right arm
    box(0, -0.58, 0.55, 0.08, 0.08, 1.85, 0x6b4530, arms[1])
    box(0, -0.58, 1.35, 0.1, 0.52, 0.34, light, arms[1])
  }
  const charge = mesh(orb, light, 0, 1.65, 0.57, body, false)
  charge.visible = false
  if (tier.advanced) {
    const aura = mesh(ring, light, 0, 1.2, 0, body, false)
    aura.rotation.x = PI / 2
    aura.scale.setScalar(boss ? 1.02 : 0.83)
    for (const arm of arms)
      box(0, -0.65, 0.27, 0.14, 0.16, brute ? 0.7 : 1.05, light, arm)
  }
  const surfaces = []
  body.traverse((obj) => {
    if (obj.isMesh) surfaces.push([obj, obj.material])
  })
  const hp = boss
    ? 520 * (1 + 0.18 * (wave - 5))
    : (brute ? 185 : archer ? 68 : 55) * (1 + 0.16 * (wave - 1))
  const label = document.createElement('div')
  label.className = 'foe'
  $('enemyBars').append(label)
  const tell = halo(x, y + 0.04, z, boss ? flame : ember)
  tell.visible = false
  return {
    type,
    boss,
    root,
    arms,
    scale,
    hp: Math.ceil(hp),
    max: Math.ceil(hp),
    tell,
    label,
    cool: boss ? 1.4 : 1.65,
    tier,
    body,
    eyes,
    charge,
    surfaces,
    hop: 0,
    stun: 0,
    slow: 0,
    attack: null,
    knock: new V(),
    flash: 0,
  }
}
function advance(o, dt) {
  o.position.addScaledVector(o.velocity, dt)
  o.position.y -= 0.5 * o.gravity * dt * dt
  o.velocity.y -= o.gravity * dt
}
export class CombatSystem {
  constructor(game) {
    this.game = game
    this.p = game.player
    this.enemies = []
    this.loot = []
    this.shots = []
    this.waves = []
    this.dots = Array.from({ length: 19 }, () => {
      const o = mesh(unit, glow, 0, 0, 0, arena, false)
      o.scale.setScalar(0.045)
      o.visible = false
      return o
    })
    net.on('pvpHit', (m) => this.onPvpHit(m))
    net.on('pvpParry', (m) => this.onPvpParry(m))
    net.on('pveDmg', (m) => this.onPveDamage(m))
  }
  onPvpHit(m) {
    if (!net.pvp || !this.live || this.game.done) return
    const res = this.hurt(m.dmg || 20, { x: m.dx || 0, z: m.dz || 0 })
    if (res === 'parry') {
      net.sendPvpParry(m.id, profiles.current.name || 'Runner')
      return
    }
    if (m.zone === 'legs') this.p.carry = 0.45
    if (this.hp <= 0) {
      const msg =
        '⚔️ ' +
        (m.from || 'Rival') +
        ' defeated ' +
        (profiles.current.name || 'Runner') +
        ' in the Colosseum!'
      this.game.chat?.push('', msg, true)
      net.sendChat('', msg, true)
    }
  }
  onPvpParry(m) {
    if (!this.live) return
    this.cool = 0.9
    this.p.attack = null
    this.p.camKick = { x: 0.9, y: -0.9 }
    sound('parry')
    this.game.message('PARRIED by ' + (m.name || 'Rival') + '!')
  }
  onPveDamage(m) {
    if (net.pvp || !this.live || m.wave !== this.wave) return
    const e = this.enemies[m.idx]
    if (!e || e.hp <= 0) return
    this.strike(
      e,
      m.dmg || 20,
      new V(m.dx || 0, 0, m.dz || -1),
      4,
      m.crit ? 1 : 0,
      m.zone || 'torso',
      true,
    )
  }
  strikePeer(peer, damage, dir, chance = 0.1, zone = 'torso') {
    const headshot = zone === 'head'
    const limb = zone === 'arm' || zone === 'legs'
    const crit = headshot || this.crit > 0 || Math.random() < chance
    this.crit = 0
    this.p.riposte = false
    const amount = Math.round(damage * (limb && !crit ? 0.78 : 1) * (crit ? 1.8 : 1))
    this.hitMark = 0.18
    this.hitKind = crit ? 'crit' : 'hit'
    sound(crit ? 'crit' : 'hit')
    const pos = getRemoteAvatarPos(peer.id) || new V(peer.x || 0, peer.y || 0, peer.z || 0)
    const pt = pos.clone().add(new V(0, headshot ? 1.75 : 1.25, 0))
    this.burst(pt, dir.clone().normalize(), crit ? 0xffc44f : 0x76fff0, 10)
    const label = document.createElement('div')
    label.className = 'popup' + (crit ? ' crit' : '')
    label.textContent = headshot
      ? '✧ Headshot ' + amount + ' ✧'
      : crit
        ? '✧ Crit ' + amount + ' ✧'
        : String(amount)
    $('enemyBars').append(label)
    this.popups.push({ label, point: pt, life: 0.76 })
    net.sendPvpHit(peer.id, {
      dmg: amount,
      crit,
      zone,
      dx: dir.x,
      dz: dir.z,
      from: profiles.current.name || 'Runner',
    })
  }
  reset(active) {
    if (this.live) this.record()
    this.owner = profiles.current
    this.live = active
    arena.visible = active
    dynamic.clear()
    $('enemyBars').replaceChildren()
    this.enemies = []
    this.shots = []
    this.loot = []
    this.waves = []
    this.p.armor = {}
    this.p.weight = 0
    this.p.set = ''
    this.p.surge = 0
    this.p.attack = null
    this.p.draw = 0
    this.p.recoil = 0
    this.p.inCombat = active
    this.p.guarding = false
    this.p.parryFlash = 0
    this.p.riposte = false
    this.p.extraJumps = 0
    this.p.maxDashCharges = 1
    this.p.skyfall = false
    this.aegis = false
    this.skyfall = false
    this.relic = ''
    this.flow = 100
    this.freeze = 0
    this.chain = 0
    this.crit = 0
    this.refill = 0
    this.guardTime = 0
    this.parryWindow = 0
    this.parryCool = 0
    this.comboStep = 0
    this.comboWindow = 0
    this.hitMark = 0
    this.hitKind = ''
    this.damageAngle = null
    this.damageAge = 0
    this.fx = []
    this.fallen = []
    this.popups = []
    this.ranks = {}
    this.quality = {}

    this.select(1)
    for (const o of this.dots) o.visible = false
    $('combat').hidden = $('inventory').hidden = $('hunt').hidden = !active
    $('sense').hidden = !active
    $('bossBar').hidden = true
    $('hitmark').className = ''
    $('damage').style.opacity = 0
    $('charge').hidden = true
    if (!active) return
    this.hp = 100
    this.score =
      this.wave =
      this.time =
      this.kills =
      this.cool =
      this.invuln =
      this.delay =
      this.flash =
      this.guard =
        0
    this.bag = [0, 1, 0, 0, 0, 0, 0]
    const { weapon, armor, relic, levels } = profiles.current.forge
    if (relic) this.applyRelic(relic)
    if (armor)
      for (const key of parts) {
        this.p.armor[key] = armor
        this.quality[key] = levels[armor]
      }
    this.equipSet()
    if (weapon) {
      const slot = gear[weapon].slot
      this.bag[slot] = slot === 2 ? 20 : slot === 3 ? 2 : 1
      this.ranks[slot] = levels[weapon]
      this.select(slot)
    }
    this.drop('Blade', -2.8, 0)
    this.drop('Shadowstalker Helmet', -6, -17)
    this.drop('Shadowstalker Chestplate', 6, -17)
    this.drop('Shadowstalker Boots', -12, -9.5)

    this.drop('Bow', -0.94, -1.47)
    this.drop('Spear', 2.9, 0)
    this.drop('Tonic', -4, 2)
    for (const [i, part] of ['Helmet', 'Chestplate', 'Boots'].entries()) {
      this.drop(
        'Windrunner ' + part,
        ...[
          [-6, -2],
          [6, -2],
          [-9, -5],
        ][i],
      )
      this.drop(
        'Vanguard ' + part,
        ...[
          [12, -9.5],
          [-12, -15],
          [0, -19],
        ][i],
      )
    }
    this.drop('Bow', 9, -5)
    this.drop('Spear', -12, -15.9)
    this.drop('Ward', 12, -15)
    this.drop('Tonic', 0, -15.5)
    this.drop('ZephyrSpurs', -9, -7, support(-9, -7), 3)
    this.drop('Skyblade', 12, -16.2, support(12, -16.2), 4)
    this.nextWave()
  }
  applyRelic(id) {
    this.relic = id
    this.p.maxDashCharges = id === 'ZephyrSpurs' ? 2 : 1
    if (id === 'ZephyrSpurs') this.p.dashCharges = 2
    this.aegis = id === 'AegisCharm'
  }
  record() {
    if (profiles.current !== this.owner) return
    const stats = profiles.current.stats
    profiles.update({
      score: max(stats.score, this.score),
      wave: max(stats.wave, this.wave),
      seconds: max(stats.seconds, Math.floor(this.time)),
      kills: max(stats.kills, this.kills),
    })
  }
  nextWave() {
    this.wave++
    this.record()
    const n = min(6, 1 + this.wave)
    for (let i = 0; i < n; i++)
      this.enemies.push(
        makeEnemy(
          'Stalker',
          (i % 2 ? 1 : -1) * (2 + Math.floor(i / 2) * 2),
          -11 - i * 1.7,
          this.wave,
        ),
      )
    this.enemies.push(makeEnemy('Sentinel', 9, -5, this.wave))
    if (this.wave >= 2) this.enemies.push(makeEnemy('Golem', 0, -13, this.wave))
    if (this.wave >= 3)
      this.enemies.push(makeEnemy('Sentinel', -9, -5, this.wave))
    if (this.wave % 5 === 0) {
      this.enemies.push(makeEnemy('Golem', 0, -16, this.wave, true))
      sound('boss')
      this.game.message(
        'Wave ' + this.wave + ' · Imperator Champion enters the Colosseum!',
      )
      return
    }
    this.game.message(
      'Wave ' +
        this.wave +
        ' · ' +
        (this.wave === 1 ? 'E to collect gear · Q/F to Parry' : 'Clear the Colosseum'),
    )
  }
  drop(name, x, z, y = support(x, z), rank = 1) {
    if (y < 0) return
    if (this.loot.length >= 80) {
      const oldest = this.loot.shift()
      dynamic.remove(oldest.root)
    }
    const mat = luminous(colors[rank - 1])
    const root = group(x, y, z, dynamic)
    const shape = mesh(unit, mat, 0, 0.76, 0, root, false)
    shape.scale.set(0.21, 0.38, 0.21)
    if (name === 'Spear') box(0, 0.58, 0, 0.045, 1.1, 0.045, white, root)
    if (name === 'Blade' || name === 'Skyblade') {
      box(0, 0.76, 0, 0.1, name === 'Skyblade' ? 1.38 : 1.02, 0.09, mat, root)
      box(0, 0.47, 0, name === 'Skyblade' ? 0.62 : 0.45, 0.06, 0.1, white, root)
    }
    if (name === 'Bow')
      mesh(bowArc, white, 0, 0.76, 0, root).rotation.z = PI / 2
    const mark = mesh(ring, mat, 0, 0.04, 0, root, false)
    mark.scale.setScalar(0.48)
    mark.rotation.x = -PI / 2
    box(0, 1.23, 0, 0.078, 2.4, 0.078, beamMats[rank - 1], root, false)
    this.loot.push({ name, root, rank })
  }
  nearby() {
    const p = position(this.p)
    p.y -= 0.53
    let best = 2.25,
      result
    for (let l of this.loot) {
      const d = p.distanceTo(l.root.position) + 0.12
      if (d < best) {
        best = d
        result = l
      }
    }
    return result
  }
  collect() {
    const item = this.nearby()
    if (!item || this.p.action === 'Hanging') return false
    const slot = names.indexOf(item.name)
    if (item.name === 'Ward') this.guard = 6
    else if (gear[item.name]?.relic) {
      this.applyRelic(item.name)
    } else if (slot > 1) {
      this.ranks[slot] = max(item.rank, this.ranks[slot] || 1)
      this.bag[slot] =
        slot === 4 || slot === 6
          ? 1
          : slot === 3
            ? 2
            : this.bag[slot] + (slot === 2 ? 20 : 1)
      if (slot !== 5) this.select(slot)
    } else {
      const [tier, part] = item.name.split(' ')
      const sameTier = this.p.armor[part] === tier
      this.p.armor[part] = tier
      this.quality[part] = sameTier
        ? max(item.rank, this.quality[part] || 1)
        : item.rank
      this.equipSet()
    }
    sound(item.rank >= 3 ? 'loot' : 'hit')
    this.loot.splice(this.loot.indexOf(item), 1)
    dynamic.remove(item.root)
    this.game.message(
      display(item.name) +
        (slot === 5
          ? ' collected'
          : item.name === 'Ward'
            ? ' active'
            : ' equipped'),
    )
    return true
  }
  equipSet() {
    this.p.set = fullSet(this.p.armor)
    if (this.p.set !== 'Shadowstalker') this.crit = 0
    this.p.weight = Object.values(this.p.armor).filter(
      (t) => t === 'Vanguard',
    ).length
  }
  get defense() {
    return Object.entries(this.p.armor).reduce(
      (v, [key, t]) =>
        v + (t === 'Vanguard' ? 18 : 9) + ((this.quality[key] || 1) - 1),
      0,
    )
  }
  movement(event) {
    if (['Vault', 'double', 'dash', 'Wall run', 'skyjump', 'bounce'].includes(event)) {
      this.flow = min(100, this.flow + (this.chain > 0 ? 16 : 10))
      this.chain = 2
      if (event !== 'Wall run' && this.p.set === 'Shadowstalker') this.crit = 3
    }
    if (event === 'skyjump') {
      const p = this.p
      this.burst(new V(p.x, p.y + 0.1, p.z), new V(0, 1, 0), 0xffd966, 10)
      this.waves.push({
        friendly: true,
        shape: halo(p.x, p.y + 0.1, p.z, flame),
        radius: 0.2,
        maxR: 4.2,
        damage: 28 * power(this.ranks[6] || 1),
        hit: new Set(),
      })
    }
    if (this.skyfall && (event === 'land' || event === 'impact')) {
      this.skyfall = false
      this.p.skyfall = false
      const p = this.p
      this.waves.push({
        friendly: true,
        shape: halo(p.x, p.y + 0.12, p.z, flame),
        radius: 0.2,
        maxR: 7.8,
        damage: 95 * power(this.ranks[6] || 1),
        hit: new Set(),
      })
      this.p.camKick = { x: 0.7, y: -1.6 }
      this.burst(new V(p.x, p.y + 0.2, p.z), new V(0, 1, 0), 0xffd966, 20)
      sound('slam')
      this.game.message('SKYFALL SLAM!')
    }
    if (event === 'roll' && this.p.set === 'Vanguard') {
      const p = this.p
      this.waves.push({
        friendly: true,
        shape: halo(p.x, p.y + 0.1, p.z, glow),
        radius: 0.1,
        hit: new Set(),
      })
      sound('slam')
    }
  }
  select(slot) {
    if (slot > 6) return
    this.slot = slot
    this.p.weapon = this.bag?.[slot] ? slot : 1
    this.p.extraJumps = slot === 6 && this.bag?.[6] ? 2 : 0
    if (this.p.floor) this.p.refreshAirJumps()
    this.p.aim = this.drawing = false
    this.p.draw = 0
    this.p.attack = null
    this.charge = 0
    delete this.p.keys.rmb
  }
  parry() {
    if (!this.live || this.game.done || this.parryCool > 0 || this.guardTime > 0)
      return false
    this.guardTime = this.aegis ? 0.52 : 0.45
    this.parryWindow = this.aegis ? 0.34 : 0.22
    this.parryCool = this.aegis ? 0.45 : 0.85
    this.p.guarding = true
    this.drawing = this.p.aim = false
    this.p.draw = 0
    this.charge = 0
    sound('guard')
    return true
  }
  snapshot() {
    const p = this.p
    return {
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
      face: p.face,
      vx: p.vx,
      vy: p.vy,
      vz: p.vz,
      action: p.action,
      weapon: p.weapon,
      draw: p.draw,
      guarding: !!p.guarding,
      parryFlash: p.parryFlash || 0,
      attack: p.attack ? { ...p.attack } : null,
      armor: { ...p.armor },
      hp: this.hp,
      flow: Math.round(this.flow),
      wave: this.wave,
      score: this.score,
    }
  }
  pointer(button, down) {
    const slot = this.slot
    if (!this.live || slot === 1 || this.game.done) return
    if (!this.bag[slot]) {
      this.drawing = false
      if (down) this.game.message('Empty slot · Collect glowing loot with E')
      return
    }
    if (
      this.cool > 0 ||
      this.p.attack ||
      (this.drawing && button === 0 && slot === 3)
    )
      return
    const p = this.p
    if (slot === 5) {
      if (button === 0 && down) {
        if (this.hp >= 100) {
          this.game.message('Health already full')
          return
        }
        this.hp = min(100, this.hp + 45)
        this.bag[5]--
        if (!this.bag[5]) p.weapon = 1
        this.cool = 0.25
      }
      return
    }
    if (button === 0 && slot !== 2 && down) {
      const maxSteps = slot === 4 ? 3 : 2
      const step = this.comboWindow > 0 ? (this.comboStep + 1) % maxSteps : 0
      this.comboStep = step
      this.comboWindow = 1.15
      const a = attack(
        slot === 3 ? 'thrust' : 'slash',
        slot === 6 ? 0.13 : 0.11,
        slot === 6 ? 0.1 : 0.082,
        slot === 3 ? 0.24 : slot === 6 ? 0.2 : 0.15,
      )
      a.step = step
      a.finisher = step === maxSteps - 1
      a.heavy = slot === 6
      p.attack = a
      return
    }
    if (button === 2 && down) {
      if (this.drawing) return
      const price = gear[names[slot]].flow
      if (this.flow < price) return this.game.message('Need ' + price + ' Flow')
      if (slot === 6) {
        if (p.action && p.action !== 'Wall run') return
        this.flow -= price
        this.cool = 0.48
        if (p.floor) {
          // Grounded Sky-Launch
          p.vy = 13.5
          p.floor = null
          p.refreshAirJumps()
          this.burst(position(p), new V(0, 1, 0), 0xffd966, 16)
          this.waves.push({
            friendly: true,
            shape: halo(p.x, p.y + 0.15, p.z, flame),
            radius: 0.2,
            maxR: 4.8,
            damage: 42 * power(this.ranks[6] || 1),
            hit: new Set(),
          })
          sound('finisher')
          this.game.message('SKY LAUNCH!')
        } else {
          // Airborne Meteoric Skyfall Slam
          this.skyfall = true
          p.skyfall = true
          p.vy = -24
          p.vx *= 0.35
          p.vz *= 0.35
          sound('throw')
        }
        return
      }
      if (slot === 4) {
        if (p.action) return
        const dx = -sin(p.yaw),
          dz = -cos(p.yaw)
        let length = 0
        for (let i = 1; i <= 60; i++) {
          const nx = p.x + i * 0.1 * dx,
            nz = p.z + i * 0.1 * dz
          if (
            abs(nx) > 17.5 ||
            nz < -23.5 ||
            nz > 11.5 ||
            terrain.some(
              (b) =>
                b.y > p.y + 0.01 &&
                b.y - (b.h ?? 12) < p.y + 1.85 &&
                inside(b, nx, nz, 0.24),
            )
          )
            break
          length = i * 0.1
        }
        if (!length) return
        p.x += dx * length
        p.z += dz * length
        p.surge = 2
        p.floor = null
        this.flow -= price
        this.cool = 0.42
        sound('throw')
        this.burst(position(p), new V(dx, 0, dz), 0x75fff1, 12)
        return
      }
      if (slot === 2) {
        this.flow -= price
        this.bag[2] = max(0, this.bag[2] - 3)
        for (const theta of [-0.14, 0, 0.14]) {
          const shot = this.aim()
          const inherited = new V(p.vx, p.vy, p.vz)
          shot.velocity
            .sub(inherited)
            .applyAxisAngle(new V(0, 1, 0), theta)
            .multiplyScalar(1.8)
            .add(inherited)
          shot.damage = 34 * power(this.ranks[2])
          shot.chance = p.floor ? 0.12 : 0.55
          this.projectile(shot)
        }
        sound('bow')
        sound('arrow')
        p.recoil = 0.18
        if (!this.bag[2]) p.weapon = 1
        this.cool = 0.4
        return
      }
    }
    if (!((slot === 2 && button === 0) || (slot === 3 && button === 2))) return
    if (down) {
      this.drawing = p.aim = true
      this.charge = 0
      if (slot === 2) sound('draw')
    } else if (this.drawing) {
      if (slot === 3) {
        this.flow -= gear.Spear.flow
        this.refill = 2.4
      }
      this.projectile(this.aim())
      if (slot === 2) sound('bow')
      sound(slot === 2 ? 'arrow' : 'throw')
      p.recoil = 0.18
      this.bag[slot]--
      this.select(slot)
      this.cool = 0.24
    }
  }
  melee(kind) {
    const dir = cam.getWorldDirection(new V()),
      origin = position(this.p),
      blade = kind === 'slash',
      sky = !!this.p.attack?.heavy,
      finisher = !!this.p.attack?.finisher,
      reach = sky
        ? 4.35
        : blade
          ? finisher
            ? 3.25
            : 2.95
          : finisher
            ? 4.1
            : 3.8
    const tip = origin.clone().addScaledVector(dir, reach)
    sound(sky || finisher ? 'finisher' : kind)
    for (const e of this.enemies) {
      const d = e.root.position
        .clone()
        .add(new V(0, e.scale, 0))
        .sub(origin)
      if (
        d.length() > reach + enemyRadius(e) * 0.45 ||
        d.clone().normalize().dot(dir) < (sky ? -0.05 : blade ? 0.24 : 0.52)
      )
        continue
      let clear = true
      for (let u = 0.1; u < 1; u += 0.1) {
        const q = origin.clone().addScaledVector(d, u)
        if (solid(q.x, q.y, q.z)) clear = false
      }
      if (clear) {
        const zone =
          hitAnatomicalZone(origin, tip, e, sky ? 0.45 : blade ? 0.34 : 0.22) ||
          'torso'
        const base = sky ? 68 : blade ? 37 : 52
        const dmg =
          base * (finisher ? 1.22 : 1) * power(this.ranks[this.slot] || 1)
        this.strike(e, dmg, dir, sky ? 10.5 : finisher ? 8.5 : 6, 0.1, zone)
        this.freeze = sky || finisher ? 0.062 : 0.045
      }
    }
    if (net.pvp) {
      for (const peer of net.peers.values()) {
        if (!peer.pvp || peer.mode !== this.game.mode) continue
        const zone = hitBoxesSegment(
          origin,
          tip,
          remoteHitboxes(peer),
          sky ? 0.45 : blade ? 0.34 : 0.22,
        )
        if (zone) {
          const base = sky ? 68 : blade ? 37 : 52
          const dmg =
            base * (finisher ? 1.22 : 1) * power(this.ranks[this.slot] || 1)
          this.strikePeer(peer, dmg, dir, 0.1, zone)
          this.freeze = sky || finisher ? 0.062 : 0.045
        }
      }
    }
  }
  punchMelee(move, origin, dir) {
    const reach = move.kind === 'jab' ? 2.55 : move.kind === 'cross' ? 2.8 : 2.65
    const tip = origin.clone().addScaledVector(dir, reach)
    let hit = false
    for (const e of this.enemies) {
      if (e.hp <= 0) continue
      const d = e.root.position
        .clone()
        .add(new V(0, e.scale, 0))
        .sub(origin)
      if (
        d.length() > reach + enemyRadius(e) * 0.45 ||
        d.clone().normalize().dot(dir) < 0.25
      )
        continue
      let clear = true
      for (let u = 0.15; u < 1; u += 0.15) {
        const q = origin.clone().addScaledVector(d, u)
        if (solid(q.x, q.y, q.z)) clear = false
      }
      if (clear) {
        const zone = hitAnatomicalZone(origin, tip, e, 0.34) || 'torso'
        this.strike(
          e,
          move.dmg,
          dir,
          move.force,
          move.kind === 'uppercut' ? 0.35 : 0.12,
          zone,
        )
        if (move.kind === 'uppercut' && e.type !== 'Golem') e.hop = 0.36
        this.flow = min(100, this.flow + 6)
        this.freeze = move.kind === 'uppercut' ? 0.055 : 0.032
        hit = true
      }
    }
    return hit
  }
  aim() {
    const p = this.p,
      dir = cam.getWorldDirection(new V()),
      origin = position(p)
    let distance = 38
    const ray = new T.Ray(cam.position, dir)
    const minDist = max(0, origin.clone().sub(cam.position).dot(dir))
    for (const e of this.enemies) {
      const point = ray.intersectSphere(
        new T.Sphere(
          e.root.position.clone().add(new V(0, e.scale, 0)),
          e.scale * 0.72,
        ),
        new V(),
      )
      if (point) {
        const hitDist = point.distanceTo(cam.position)
        if (hitDist > minDist + 0.25) distance = min(distance, hitDist)
      }
    }
    const target = ray.at(distance, new V()),
      spear = this.slot === 3
    const velocity = target
      .sub(origin)
      .normalize()
      .multiplyScalar((spear ? 12 : 16) + this.charge * (spear ? 14 : 24))
      .add(new V(p.vx, p.vy, p.vz))
    return {
      position: origin,
      velocity,
      gravity: 12,
      damage:
        ((spear ? 84 : 24) + this.charge * (spear ? 72 : 43)) *
        power(this.ranks[this.slot]),
      spear,
    }
  }
  projectile(o) {
    const shape = o.enemy
      ? mesh(orb, ember, 0, 0, 0, dynamic, false)
      : box(
          0,
          0,
          0,
          o.spear ? 0.065 : 0.033,
          o.spear ? 0.065 : 0.033,
          o.spear ? 1.5 : 0.68,
          o.spear ? glow : white,
          dynamic,
          false,
        )
    shape.position.copy(o.position)
    this.shots.push({ ...o, shape, life: 5 })
  }
  burst(origin, dir, color, count) {
    for (let i = 0; i < count && this.fx.length < 120; i++) {
      const size = count > 12 ? 0.15 : 0.063
      const shape = box(
        origin.x,
        origin.y,
        origin.z,
        size,
        size,
        size * 2,
        luminous(color),
        dynamic,
        false,
      )
      const v = dir.clone().multiplyScalar(2 + Math.random() * 3)
      v.x += Math.random() * 6 - 3
      v.z += Math.random() * 6 - 3
      v.y = 1 + Math.random() * 5
      this.fx.push({ shape, v, life: count > 12 ? 0.53 : 0.27 })
    }
  }
  effects(dt) {
    for (const o of this.fx) {
      o.life -= dt
      o.v.y -= 18 * dt
      o.shape.position.addScaledVector(o.v, dt)
      o.shape.rotation.x += 12 * dt
      o.shape.rotation.z += 6 * dt
      if (o.life <= 0) dynamic.remove(o.shape)
    }
    this.fx = this.fx.filter((o) => o.life > 0)
    for (const e of this.fallen) {
      e.age += dt
      e.root.rotation.x = -1.52 * (e.age / 0.36) ** 2
      if (e.age >= 0.1) for (const [obj, mat] of e.surfaces) obj.material = mat
      if (e.age >= 0.36) {
        dynamic.remove(e.root)
        this.burst(
          e.root.position.clone().add(new V(0, 0.42, 0)),
          e.knock.clone().normalize(),
          e.tier.color,
          21,
        )
      }
    }
    this.fallen = this.fallen.filter((e) => e.age < 0.36)
    for (const n of this.popups) {
      n.life -= dt
      n.point.y += dt * 1.9
      if (n.life <= 0) n.label.remove()
    }
    this.popups = this.popups.filter((n) => n.life > 0)
  }
  strike(e, damage, dir, force, chance = 0.1, zone = 'torso', fromNet = false) {
    if (e.hp <= 0) return
    const headshot = zone === 'head'
    const limb = zone === 'arm' || zone === 'legs'
    const crit = headshot || (!fromNet && this.crit > 0) || Math.random() < chance
    if (!fromNet) {
      this.crit = 0
      this.p.riposte = false
    }
    const zoneMult = limb && !crit ? 0.78 : 1
    const amount = fromNet
      ? Math.round(damage)
      : Math.round(damage * zoneMult * (crit ? 1.8 : 1))
    e.hp = max(0, e.hp - amount)
    if (!fromNet && !net.pvp && net.peers.size > 0) {
      const idx = this.enemies.indexOf(e)
      if (idx >= 0) {
        net.sendPveDamage({
          wave: this.wave,
          idx,
          dmg: amount,
          crit,
          zone,
          dx: dir.x,
          dz: dir.z,
          from: profiles.current.name || 'Runner',
        })
      }
    }
    e.flash = 0.1
    e.hop = 0.28
    if (zone === 'legs') e.slow = 1.4
    if (zone === 'arm' && e.attack?.phase === 'anticipation')
      e.attack.age = max(0, e.attack.age - 0.24)
    this.hitMark = 0.18
    this.hitKind = crit ? 'crit' : 'hit'
    this.p.camKick = {
      x: (Math.random() - 0.5) * (crit ? 0.9 : 0.45),
      y: crit ? 0.75 : 0.35,
    }
    for (const [obj] of e.surfaces) obj.material = flashMat
    e.knock.copy(dir).normalize().multiplyScalar(force)
    const point = e.root.position.clone().add(
      new V(0, e.scale * (headshot ? 1.72 : limb ? 0.85 : 1.38), 0),
    )
    this.burst(point, dir.clone().normalize(), crit ? 0xffc44f : 0xfff3dc, 8)
    const label = document.createElement('div')
    label.className = 'popup' + (crit ? ' crit' : '')
    label.textContent = headshot
      ? '✧ Headshot Crit ' + amount + ' ✧'
      : crit
        ? '✧ Crit ' + amount + ' ✧'
        : zone === 'legs'
          ? amount + ' · Hamstrung'
          : zone === 'arm'
            ? amount + ' · Arm'
            : String(amount)
    $('enemyBars').append(label)
    this.popups.push({ label, point, life: 0.76 })
    sound(crit ? 'crit' : 'hit')
    if (!e.hp) {
      const { x, z } = e.root.position
      this.score += e.boss
        ? 800
        : e.type === 'Golem'
          ? 350
          : e.type === 'Sentinel'
            ? 180
            : 100
      this.kills++
      const reward = e.boss
        ? 40
        : (e.tier.advanced ? 7 : 3) + (e.type === 'Golem' ? 4 : 0)
      if (this.game?.campaign) this.game.campaign.rewardEssence(reward)
      else profiles.addEssence(reward)
      const rank = e.boss
        ? 5
        : min(
            5,
            1 + Math.floor((this.wave - 1) / 3) + (Math.random() < 0.24 ? 1 : 0),
          )
      this.drop(
        ['Tonic', 'Bow', 'Ward', 'Spear', 'Blade'][this.kills % 5],
        x,
        z,
        support(x, z),
        rank,
      )
      if (rank >= 3) sound('loot')
      this.game.message(
        (e.boss ? 'Imperator defeated · ' : '') +
          '+' +
          reward +
          ' Essence · ' +
          rarities[rank - 1] +
          ' drop',
      )
      dynamic.remove(e.tell)
      e.label.remove()
      e.age = 0
      this.fallen.push(e)
      this.record()
    }
  }
  triggerParry(attacker, dir) {
    this.parryWindow = 0
    this.guardTime = 0.15
    this.parryCool = 0.25
    this.p.parryFlash = 0.28
    this.p.riposte = true
    this.invuln = 0.45
    this.flow = min(100, this.flow + 25)
    this.crit = max(this.crit, 2.5)
    this.freeze = 0.075
    this.hitMark = 0.26
    this.hitKind = 'parry'
    this.p.camKick = { x: 0.55, y: 1.0 }
    sound('parry')
    this.burst(
      position(this.p),
      new V(-(dir?.x || 0), 0.4, -(dir?.z || 0)),
      0xffdf6b,
      14,
    )
    if (attacker && attacker.hp > 0) {
      attacker.stun = 1.8
      attacker.attack = null
      attacker.knock
        .set(-(dir?.x || 0), 0, -(dir?.z || 0))
        .normalize()
        .multiplyScalar(7)
    }
    if (this.aegis) {
      const p = this.p
      this.waves.push({
        friendly: true,
        shape: halo(p.x, p.y + 0.12, p.z, glow),
        radius: 0.2,
        maxR: 5.2,
        damage: 35,
        hit: new Set(),
      })
    }
    this.game.message('PERFECT PARRY · Riposte ready!')
  }
  hurt(amount, dir, attacker = null) {
    if (this.invuln > 0 || this.guard > 0 || this.game.done) return false
    if (this.parryWindow > 0 && (dir?.x || dir?.z || attacker)) {
      this.triggerParry(attacker, dir)
      return 'parry'
    }
    let scale = 1
    if (this.guardTime > 0 && this.flow >= 15 && (dir?.x || dir?.z || attacker)) {
      this.flow -= 15
      scale = 0.5
      sound('guard')
      this.burst(position(this.p), new V(0, 1, 0), 0x7dfcff, 6)
      this.game.message('Guarded · 50% damage reduced')
    }
    this.hp = max(
      0,
      this.hp - Math.ceil(amount * scale * (1 - this.defense / 100)),
    )
    this.invuln = 0.66
    this.flash = 0.44 * scale
    if (dir?.x || dir?.z) {
      this.damageAngle = Math.atan2(-dir.x, -dir.z)
      this.damageAge = 0.85
    }
    this.p.camKick = { x: (dir?.x || 0) * 1.1, y: -1.1 * scale }
    this.p.vx += dir.x * 6 * scale
    this.p.vz += dir.z * 6 * scale
    this.p.vy = max(this.p.vy, 2.8 * scale)
    this.p.carry = 0.25
    if (!this.hp) {
      this.game.done = true
      this.record()
      this.game.menu('defeat')
    }
    return true
  }
  enemy(e, dt) {
    const pos = e.root.position,
      p = this.p,
      d = new V(p.x - pos.x, 0, p.z - pos.z),
      range = d.length(),
      height = p.y - pos.y
    d.normalize()
    const heavy = e.type === 'Golem',
      ranged = e.type === 'Sentinel'
    e.root.rotation.y = Math.atan2(d.x, d.z)
    const eRad = enemyRadius(e),
      eHeight = 1.9 * e.scale
    const move = (dir, s, canClimb = false) => {
      const x = pos.x + dir.x * s,
        z = pos.z + dir.z * s
      if (canClimb && e.hop <= 0) {
        const reach = s + eRad + 0.16
        const lx = pos.x + dir.x * reach,
          lz = pos.z + dir.z * reach
        const stepH = walkableSupport(lx, lz)
        if (
          stepH >= 0 &&
          ((height > 0.35 && stepH > pos.y + 0.2 && stepH <= pos.y + 2) ||
            (height < -0.35 && stepH < pos.y - 0.2)) &&
          !enemyWallBlocked(lx, stepH, lz, eRad, eHeight)
        ) {
          pos.x = lx
          pos.z = lz
          pos.y = stepH
          e.hop = 0.28
          return
        }
      }
      if (
        abs(support(x, pos.z) - pos.y) < 0.2 &&
        !enemyWallBlocked(x, pos.y, pos.z, eRad, eHeight)
      )
        pos.x = x
      if (
        abs(support(pos.x, z) - pos.y) < 0.2 &&
        !enemyWallBlocked(pos.x, pos.y, z, eRad, eHeight)
      )
        pos.z = z
    }
    move(e.knock, dt)
    e.knock.multiplyScalar(Math.exp(-5 * dt))
    e.cool -= dt
    e.flash -= dt
    e.hop = max(0, e.hop - dt)
    e.stun = max(0, e.stun - dt)
    e.slow = max(0, (e.slow || 0) - dt)
    if (e.flash <= 0 && e.flash > -dt * 2)
      for (const [obj, mat] of e.surfaces) obj.material = mat
    if (e.stun > 0) {
      e.attack = null
      e.cool = 0.5
    } else if (e.attack) {
      const a = e.attack
      if (advanceAttack(a, dt)) {
        if (ranged) {
          const start = pos.clone().add(new V(0, 1.65 * e.scale, 0))
          this.projectile({
            position: start,
            velocity: e.target
              .clone()
              .sub(start)
              .normalize()
              .multiplyScalar(7.4),
            gravity: 0,
            enemy: true,
          })
          sound('arrow')
        } else if (heavy) {
          this.waves.push({
            shape: halo(pos.x, pos.y + 0.09, pos.z, ember),
            radius: 0.1,
            hit: false,
          })
          sound('slam')
        } else {
          e.dir = e.target.clone().sub(pos)
          e.dir.y = 0
          e.dir.normalize()
          sound('thrust')
        }
      }
      if (a.phase === 'strike' && !heavy && !ranged) {
        move(e.dir, dt * 11)
        if (
          range < 1.3 &&
          height < 0.91 &&
          height > -1.7 &&
          p.action !== 'Vault'
        )
          this.hurt(19, d, e)
      }
      if (a.phase === 'done') {
        e.attack = null
        e.cool = ranged ? 2.1 : heavy ? 1.92 : 1
      }
    } else if (e.cool <= 0 && (ranged || range < (heavy ? radius : 3.55))) {
      e.attack = attack(
        e.type,
        ranged ? 0.93 : heavy ? 1.18 : 0.4,
        heavy || ranged ? 0.14 : 0.32,
        heavy ? 0.58 : 0.38,
      )
      e.target = position(p)
      sound(e.type)
    } else if (!ranged && range > 1.2) {
      const x = pos.x,
        z = pos.z,
        slowMult = e.slow > 0 ? 0.58 : 1
      move(
        d,
        dt * (heavy ? 2 : 3.3 + min(1.8, this.wave * 0.24)) * slowMult,
        !heavy,
      )
      if (hypot(x - pos.x, z - pos.z) < dt * 0.45)
        move(new V(-d.z, 0, d.x), dt * 2.9 * slowMult, !heavy)
    }
    resolveEnemyWalls(e)
    const a = e.attack,
      wind = a?.phase === 'anticipation',
      strike = a?.phase === 'strike'
    const u = wind ? a.progress : strike ? 1 - a.progress : 0
    e.tell.visible = wind
    e.tell.position.copy(pos)
    e.tell.position.y += 0.06
    e.tell.scale.setScalar(
      heavy ? radius * min(1, 0.12 + u * 1.22) : ranged ? 1.15 : 1.5,
    )
    e.body.position.y =
      0.34 * sin((PI * e.hop) / 0.28) + (ranged ? 0.12 * sin(this.time * 3) : 0)
    e.body.scale.y = e.stun ? 0.68 : heavy || ranged ? 1 : 1 - 0.38 * u
    e.body.rotation.x = e.stun
      ? 0.52
      : a?.phase === 'recovery'
        ? 0.32 * (1 - a.progress)
        : strike
          ? 0.32
          : 0
    e.eyes.scale.y = 0.092 + u * 0.15
    if (e.flash <= 0) e.eyes.material = wind ? flashMat : luminous(e.tier.color)
    e.charge.visible = ranged && wind
    e.charge.scale.setScalar(2.6 - 1.55 * u)
    if (e.flash <= 0)
      e.charge.material = u > 0.74 ? flashMat : luminous(e.tier.color)
    for (const arm of e.arms)
      arm.rotation.x = -0.18 - u * (heavy ? 2.78 : ranged ? 1.95 : 1.22)
  }
  vaultTarget() {
    const p = this.p
    if (
      !p.floor ||
      p.action ||
      !p.keys.KeyE ||
      !p.keys.KeyW ||
      !p.sprint ||
      p.cool > 0
    )
      return
    const nx = sin(p.yaw),
      nz = cos(p.yaw)
    for (const e of this.enemies) {
      const q = e.root.position,
        dx = p.x - q.x,
        dz = p.z - q.z,
        d = dx * nx + dz * nz
      if (
        e.type !== 'Stalker' ||
        e.hp <= 0 ||
        abs(p.y - q.y) > 0.25 ||
        d < 0.15 ||
        d > 1.45 ||
        abs(dx * nz - dz * nx) > 0.64
      )
        continue
      if (solid(q.x - nx, p.y + 0.5, q.z - nz)) continue
      p.grab(
        { x: q.x, z: q.z, y: q.y + 1.24, w: 0.6, d: 0.6 },
        { nx, nz, gap: d },
        'Vault',
      )
      break
    }
  }
  step(dt) {
    const p = this.p
    this.time += dt
    this.cool -= dt
    this.invuln -= dt
    this.flash -= dt
    this.guard -= dt
    this.effects(dt)
    this.chain = max(0, this.chain - dt)
    this.crit = max(0, this.crit - dt)
    if (this.crit <= 0) p.riposte = false
    this.guardTime = max(0, this.guardTime - dt)
    this.parryWindow = max(0, this.parryWindow - dt)
    this.parryCool = max(0, this.parryCool - dt)
    p.guarding = this.guardTime > 0
    p.parryFlash = max(0, (p.parryFlash || 0) - dt)
    this.comboWindow = max(0, this.comboWindow - dt)
    this.hitMark = max(0, this.hitMark - dt)
    this.damageAge = max(0, this.damageAge - dt)
    this.flow = min(100, this.flow + dt * (this.chain > 0 ? 12 : 5))
    p.surge = max(0, p.surge - dt)
    p.recoil = max(0, p.recoil - dt)
    if (this.refill > 0) {
      this.refill -= dt
      if (this.refill <= 0) {
        this.bag[3] = 2
        if (this.slot === 3) p.weapon = 3
      }
    }
    if (p.attack) {
      if (advanceAttack(p.attack, dt)) this.melee(p.attack.kind)
      if (this.freeze > 0) return
      if (p.attack.phase === 'done') p.attack = null
    }
    if (
      !this.bag[2] &&
      !this.bag[3] &&
      !this.loot.some((i) => i.name === 'Bow' || i.name === 'Spear')
    )
      this.drop('Bow', 0, -1.5)
    if (this.drawing) p.draw = this.charge = min(1, this.charge + dt * 1.65)
    for (const e of this.enemies) if (e.hp > 0) this.enemy(e, dt)
    this.enemies = this.enemies.filter((e) => e.hp > 0)
    // Enemy-to-enemy separation & player solid body collision (prevents ghosting through Golems)
    for (let i = 0; i < this.enemies.length; i++) {
      const a = this.enemies[i],
        ra = enemyRadius(a)
      for (let j = i + 1; j < this.enemies.length; j++) {
        const b = this.enemies[j],
          rb = enemyRadius(b)
        if (abs(a.root.position.y - b.root.position.y) > 1.4) continue
        const dx = b.root.position.x - a.root.position.x,
          dz = b.root.position.z - a.root.position.z
        const dist = hypot(dx, dz),
          minDist = (ra + rb) * 0.85
        if (dist > 0.001 && dist < minDist) {
          const push = (minDist - dist) * 0.5
          const nx = dx / dist,
            nz = dz / dist
          if (a.type !== 'Sentinel') {
            a.root.position.x -= nx * push
            a.root.position.z -= nz * push
            resolveEnemyWalls(a)
          }
          if (b.type !== 'Sentinel') {
            b.root.position.x += nx * push
            b.root.position.z += nz * push
            resolveEnemyWalls(b)
          }
        }
      }
      if (
        !p.action &&
        a.attack?.phase !== 'strike' &&
        abs(p.y - a.root.position.y) < 1.5 * a.scale
      ) {
        const dx = p.x - a.root.position.x,
          dz = p.z - a.root.position.z
        const dist = hypot(dx, dz),
          minDist = ra * 0.72 + 0.24
        if (dist > 0.001 && dist < minDist) {
          const nx = dx / dist,
            nz = dz / dist
          if (a.type === 'Golem') {
            p.x = a.root.position.x + nx * minDist
            p.z = a.root.position.z + nz * minDist
          } else if (a.type !== 'Sentinel') {
            a.root.position.x = p.x - nx * minDist
            a.root.position.z = p.z - nz * minDist
            resolveEnemyWalls(a)
          }
        }
      }
    }
    for (const s of this.shots) {
      const prevPos = s.position.clone()
      advance(s, dt)
      s.life -= dt
      s.shape.position.copy(s.position)
      s.shape.lookAt(s.position.clone().add(s.velocity))
      const { x, y, z } = s.position
      if (s.enemy) {
        if (hypot(p.x - x, p.z - z) < 0.65 && y >= p.y && y < p.y + 1.95) {
          const hitDir = s.velocity.clone().normalize()
          const res = this.hurt(16, hitDir)
          if (res === 'parry') {
            // Reflect Sentinel arcane orb straight back as a high-damage player projectile!
            s.enemy = false
            s.velocity.multiplyScalar(-2.4)
            s.damage = 75
            s.chance = 1
            s.life = 4
            s.shape.material = glow
          } else {
            s.life = 0
          }
        }
      } else {
        let hitAny = false
        for (const e of this.enemies) {
          const zone = hitAnatomicalZone(
            prevPos,
            s.position,
            e,
            s.spear ? 0.14 : 0.09,
          )
          if (zone) {
            this.strike(
              e,
              s.damage,
              s.velocity.clone().normalize(),
              s.spear ? 7 : 3,
              s.chance,
              zone,
            )
            s.life = 0
            hitAny = true
            break
          }
        }
        if (!hitAny && net.pvp) {
          for (const peer of net.peers.values()) {
            if (!peer.pvp || peer.mode !== this.game.mode) continue
            const zone = hitBoxesSegment(
              prevPos,
              s.position,
              remoteHitboxes(peer),
              s.spear ? 0.14 : 0.09,
            )
            if (zone) {
              this.strikePeer(
                peer,
                s.damage,
                s.velocity.clone().normalize(),
                s.chance,
                zone,
              )
              s.life = 0
              break
            }
          }
        }
      }
      if (s.life <= 0 || solid(x, y, z) || y < -3) {
        dynamic.remove(s.shape)
        s.life = 0
      }
    }
    this.shots = this.shots.filter((s) => s.life > 0)
    for (const w of this.waves) {
      const limit = w.maxR || radius
      w.radius += dt * 7.4
      w.shape.scale.setScalar(w.radius)
      const a = w.shape.position,
        d = new V(p.x - a.x, 0, p.z - a.z)
      if (w.friendly) {
        for (const e of this.enemies) {
          const delta = e.root.position.clone().sub(a)
          if (
            !w.hit.has(e) &&
            abs(delta.y) < 2.2 &&
            delta.length() < w.radius + 0.35
          ) {
            w.hit.add(e)
            const kn = delta.length() > 0.01 ? delta.normalize() : new V(0, 0, -1)
            if (w.damage) this.strike(e, w.damage, kn, 11, 0.15, 'torso')
            else e.knock.copy(kn).multiplyScalar(12)
            e.stun = max(e.stun, 1.5)
          }
        }
      } else if (
        d.length() <= limit &&
        !w.hit &&
        abs(d.length() - w.radius) < 0.53 &&
        abs(p.y - a.y) < 0.49
      ) {
        this.hurt(34, d.normalize())
        w.hit = true
      }
      if (w.radius >= limit) dynamic.remove(w.shape)
    }
    this.waves = this.waves.filter((w) => w.radius < (w.maxR || radius))
    if (this.enemies.every((e) => e.hp <= 0) && !this.game.done) {
      if (!this.delay) {
        this.delay = 3
        this.score += 250
        this.hp = min(100, this.hp + 20)
        this.record()
        this.game.message('Wave clear · +250')
      }
      this.delay -= dt
      if (this.delay <= 0) {
        this.delay = 0
        this.nextWave()
      }
    }
  }
  hud() {
    for (const n of this.popups) {
      const v = n.point.clone().project(cam)
      n.label.hidden = v.z < 0 || v.z > 1
      if (!n.label.hidden)
        n.label.style.cssText =
          'left:' +
          (1 + v.x) * 50 +
          '%;top:' +
          (1 - v.y) * 50 +
          '%;opacity:' +
          min(1, n.life * 4)
    }
    for (const l of this.loot) {
      l.root.rotation.y = this.time * 2
      l.root.children[0].position.y = 0.77 + 0.14 * sin(this.time * 3)
    }
    for (let i = 0; i < torches.length; i++) {
      const f = torches[i]
      f.rotation.y = this.time * 2.6 + i
      const pulse = 0.88 + 0.24 * sin(this.time * 9 + i * 1.7)
      f.scale.set(0.68 * pulse, 1.32 * pulse, 0.68 * pulse)
    }
    // Battle Senses: compute directional threat intensities (front/right/back/left)
    const sense = [0, 0, 0, 0]
    const addBearing = (worldAngle, strength) => {
      // Relative to player facing (-sin(yaw), -cos(yaw))
      let rel = Math.atan2(
        sin(worldAngle - this.p.yaw),
        cos(worldAngle - this.p.yaw),
      )
      // rel = 0 means directly in front; +PI/2 left, -PI/2 right, ±PI behind
      const a = -rel
      if (abs(a) < PI * 0.35) sense[0] = max(sense[0], strength)
      else if (a >= PI * 0.35 && a <= PI * 0.65) sense[1] = max(sense[1], strength)
      else if (a <= -PI * 0.35 && a >= -PI * 0.65) sense[3] = max(sense[3], strength)
      else sense[2] = max(sense[2], strength)
    }
    for (const e of this.enemies) {
      if (e.hp > 0 && e.attack?.phase === 'anticipation') {
        const ang = Math.atan2(
          this.p.x - e.root.position.x,
          this.p.z - e.root.position.z,
        )
        addBearing(ang, 0.45 + e.attack.progress * 0.55)
      }
    }
    for (const s of this.shots) {
      if (!s.enemy) continue
      const dx = s.position.x - this.p.x,
        dz = s.position.z - this.p.z
      if (hypot(dx, dz) < 18) addBearing(Math.atan2(-dx, -dz), 0.85)
    }
    if (this.damageAge > 0 && this.damageAngle != null)
      addBearing(this.damageAngle, min(1, this.damageAge * 1.4))
    const dirs = ['senseN', 'senseE', 'senseS', 'senseW']
    for (let i = 0; i < 4; i++) $(dirs[i]).style.opacity = sense[i].toFixed(2)
    const hm = $('hitmark')
    hm.className = this.hitMark > 0 ? 'on ' + this.hitKind : ''
    const boss = this.enemies.find((e) => e.boss && e.hp > 0)
    const bossEl = $('bossBar')
    bossEl.hidden = !boss
    if (boss) {
      const cue =
        boss.stun > 0
          ? ' · STAGGERED'
          : boss.attack?.phase === 'anticipation'
            ? ' · SLAM INCOMING (JUMP OR PARRY)'
            : ''
      $('bossName').textContent =
        boss.tier.title + ' · ' + boss.hp + ' / ' + boss.max + cue
      $('bossFill').style.width = max(0, (boss.hp / boss.max) * 100) + '%'
    }
    for (const e of this.enemies) {
      const point = e.root.position.clone()
      point.y += 2.2 * e.scale
      point.project(cam)
      e.label.hidden =
        point.z > 1 || point.z < 0 || abs(point.x) > 0.98 || e.hp <= 0
      if (!e.label.hidden) {
        const cue =
          e.stun > 0
            ? 'STUN'
            : e.attack?.phase === 'anticipation'
              ? { Golem: 'JUMP', Sentinel: 'DODGE', Stalker: 'LUNGE' }[e.type]
              : ''
        e.label.textContent =
          '[Lv.' +
          e.tier.level +
          '] ' +
          e.tier.title +
          '  ' +
          e.hp +
          '/' +
          e.max +
          (cue ? ' · ' + cue : '')
        e.label.style.cssText =
          'left:' +
          (point.x + 1) * 50 +
          '%;top:' +
          (1 - point.y) * 50 +
          '%;--hp:' +
          max(0, e.hp / e.max) * 100 +
          '%;color:' +
          (cue ? '#ffbd79' : 'white')
      }
    }
    const selected = names[this.slot],
      weapon = gear[selected]
    $('ability').textContent =
      weapon && this.bag[this.slot]
        ? display(selected) +
          ' · ' +
          weapon.flow +
          ' Flow' +
          (this.parryCool > 0
            ? ' · Parry ' + this.parryCool.toFixed(1) + 's'
            : ' · Q/F Parry')
        : this.refill > 0 && this.slot === 3
          ? 'Recharging · ' + this.refill.toFixed(1) + ' s'
          : this.parryCool > 0
            ? 'Parry ' + this.parryCool.toFixed(1) + 's'
            : 'Q/F · Buckler Parry'
    $('flow').value = this.flow
    $('gear').textContent =
      'Flow ' +
      Math.floor(this.flow) +
      ' / 100  ·  ' +
      (this.p.set || 'No full set') +
      (this.crit > 0
        ? ' · CRIT ' + this.crit.toFixed(1)
        : this.p.surge > 0
          ? ' · SURGE'
          : '')
    $('health').value = this.hp
    $('armor').value = this.defense
    $('vitals').textContent =
      'HP ' +
      this.hp +
      '   /   ARM ' +
      this.defense +
      (this.guard > 0 ? ' · WARD' : '')
    $('damage').style.opacity = max(0, this.flash)
    $('hunt').textContent =
      'Wave ' +
      this.wave +
      '   /   ' +
      this.score +
      ' pts   /   ' +
      Math.floor(this.time) +
      ' s'
    const nearby = this.nearby()
    if (nearby) {
      const [tier, part] = nearby.name.split(' ')
      const worn = part && this.p.armor[part]
      const swapNote =
        worn && worn !== tier
          ? ' (replaces ' +
            rarities[(this.quality[part] || 1) - 1] +
            ' ' +
            worn +
            ')'
          : ''
      $('cue').hidden = false
      $('cue').style.color = colors[nearby.rank - 1]
      $('cue').textContent =
        'E · ' +
        rarities[nearby.rank - 1] +
        ' ' +
        display(nearby.name) +
        swapNote +
        ' · ' +
        (gear[nearby.name]?.info ||
          gear[tier]?.info ||
          (nearby.name === 'Ward' ? '6 s immunity' : '+45 HP'))
    }
    $('charge').hidden = !this.drawing
    $('charge').value = this.charge
    let path = this.drawing ? this.aim() : null
    for (const dot of this.dots) {
      dot.visible = !!path
      if (path) {
        advance(path, 0.055)
        dot.position.copy(path.position)
        if (solid(path.position.x, path.position.y, path.position.z))
          path = null
      }
    }
    const text = this.bag.map((v, i) =>
      i
        ? i +
          ' ' +
          names[i] +
          (i > 1 && !(i === 4 && v) && !(i === 6 && v) ? ' ×' + v : '')
        : '',
    )
    if (
      this.signature !==
      text.join() + this.slot + JSON.stringify(this.ranks)
    ) {
      this.signature = text.join() + this.slot + JSON.stringify(this.ranks)
      $('inventory').innerHTML = text
        .slice(1)
        .map(
          (v, i) =>
            '<span style="--tier:' +
            colors[(this.ranks[i + 1] || 1) - 1] +
            '" title="' +
            display(names[i + 1]) +
            '" class="' +
            (this.slot === i + 1 ? 'on' : '') +
            '">' +
            v +
            '</span>',
        )
        .join('')
    }
  }
}
