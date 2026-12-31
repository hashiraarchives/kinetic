import { audio } from './audioService.js'
import { HubActivities } from './hubActivities.js'
import { profiles } from './profileService.js'
import { CombatSystem, terrain } from './combatSystem.js'
import {
  park,
  parkBlocks,
  school,
  trainingBlocks,
  trainingItems,
  trainingBeacons,
  sanctuaryPlaza,
  route,
  drills,
  cam,
  $,
  T,
} from './world.js'
import { courtyard, hub, portals, animateHub } from './hub.js'
import { Player, inside } from './physics.js'
import { Builder, items } from './building.js'
import { GhostSystem } from './ghost.js'
import { settings } from './settings.js'
import { ChatSystem } from './chat.js'
import { HousingSystem } from './housing.js'
import { net } from './netService.js'
import { EXPRESSIONS } from './avatarRenderer.js'
import { remoteHitboxes } from './remoteAvatars.js'
import { SumoArenaSystem } from './sumoArena.js'
import {
  PlayCampaignSystem,
  PLAY_LEVELS,
  campaignSummary,
  refreshHubTrophies,
  animateHubTrophies,
} from './playLevels.js'

export const BOXING_COMBO = [
  {
    kind: 'jab',
    label: 'Left Jab',
    hand: 0,
    a: 0.042,
    s: 0.095,
    r: 0.108,
    dmg: 14,
    force: 3.6,
    kick: [-0.22, 0.14],
  },
  {
    kind: 'cross',
    label: 'Right Cross',
    hand: 1,
    a: 0.058,
    s: 0.105,
    r: 0.125,
    dmg: 20,
    force: 5.4,
    kick: [0.34, 0.18],
  },
  {
    kind: 'hook',
    label: 'Left Hook',
    hand: 0,
    a: 0.072,
    s: 0.105,
    r: 0.135,
    dmg: 24,
    force: 6.5,
    kick: [-0.46, 0.2],
  },
  {
    kind: 'uppercut',
    label: 'Right Uppercut',
    hand: 1,
    a: 0.082,
    s: 0.115,
    r: 0.155,
    dmg: 32,
    force: 8.4,
    kick: [0.24, 0.56],
  },
]
const PUNCH_BLOCKED_ACTIONS = new Set([
  'Hanging',
  'Climb',
  'Pull-up',
  'Vault',
  'Roll',
  'Prone',
  'Net',
  'Handstand',
  'Cartwheel',
])
const hudVec = new T.Vector3()
drills.push(
  [
    'Inversion flow',
    'Hold right click + C to enter a handstand. Balance for two seconds using A / D.',
    -27,
    trainingBlocks[3],
  ],
  [
    'Crawl, bounce & net',
    'Press X to lie prone and crawl under the low duct. Hit the trampoline, then press E on the rope net and climb to the Sanctuary.',
    -30.5,
    trainingBlocks[3],
  ],
  [
    'Proving Grounds',
    'Open exploration! Press E at pedestals to test Double-Dash Spurs or the Skybreaker Blade, then discover all 5 glowing Beacons in any order.',
    -50,
    sanctuaryPlaza,
  ],
)
export class Game {
  builder = new Builder()
  player = new Player((e, b) => this.event(e, b))
  hint = $('hint')
  controls = $('controls')
  first = false
  paused = false
  chatting = false
  stepIndex = 0
  selfBubble = ''
  selfBubbleUntil = 0
  punchCombo = 0
  punchWindow = 0
  punchCool = 0
  constructor() {
    this.combat = new CombatSystem(this)
    this.rooftop = new HubActivities(this)
    this.ghost = new GhostSystem()
    this.chat = new ChatSystem(this)
    this.housing = new HousingSystem(this)
    this.sumo = new SumoArenaSystem(this)
    this.campaign = new PlayCampaignSystem(this)
    this.playLevel = 0
    this.player.expr = 'neutral'
    settings.apply(this)
    this.switch('Hub')
  }
  setExpression(id) {
    const found = EXPRESSIONS.find(([k]) => k === id)
    if (!found) return false
    this.player.expr = found[0]
    this.message(found[3] + ' ' + found[1])
    this.broadcastState(true)
    return true
  }
  togglePvp() {
    net.pvp = !net.pvp
    const msg = net.pvp
      ? '⚔️ Colosseum PVP enabled — weapons can duel rival PVP players'
      : '🛡️ Co-op PVE mode active — team up against waves'
    this.chat.push('', msg, true)
    this.message(net.pvp ? 'PVP enabled ⚔️' : 'Co-op PVE mode')
    this.broadcastState(true)
    return net.pvp
  }
  broadcastState(force = false) {
    const p = this.player
    net.sendState(
      {
        name: profiles.current.name || 'Guest',
        title: profiles.current.hunt.title || '',
        mode: this.mode,
        x: Math.round(p.x * 100) / 100,
        y: Math.round(p.y * 100) / 100,
        z: Math.round(p.z * 100) / 100,
        yaw: Math.round(p.yaw * 100) / 100,
        face: Math.round(p.face * 100) / 100,
        vx: Math.round(p.vx * 10) / 10,
        vy: Math.round(p.vy * 10) / 10,
        vz: Math.round(p.vz * 10) / 10,
        grounded: !!p.floor,
        action: p.action || '',
        weapon: p.weapon || 1,
        draw: Math.round((p.draw || 0) * 100) / 100,
        guarding: !!p.guarding,
        parryFlash: Math.round((p.parryFlash || 0) * 100) / 100,
        attack: p.attack
          ? { kind: p.attack.kind, phase: p.attack.phase, step: p.attack.step || 0 }
          : null,
        punch: p.punch
          ? {
              kind: p.punch.kind,
              phase: p.punch.phase,
              progress: Math.round((p.punch.progress || 0) * 100) / 100,
              step: p.punch.step || 0,
            }
          : null,
        boxing: (p.boxingStance || 0) > 0,
        expr: p.expr || 'neutral',
        crown: !!p.crown,
        hp: this.adventure ? this.combat.hp : 100,
        pvp: !!net.pvp,
        armor: p.armor || {},
        outfit: profiles.current.outfit,
      },
      force,
    )
  }
  message(str) {
    $('notice').textContent = str
    this.toast = 2
  }
  toggleControls() {
    this.controls.hidden = !this.controls.hidden
    this.manualControls = true
  }
  applyHubPerks() {
    const sum = campaignSummary(profiles.current)
    const p = this.player
    p.crown = sum.hasCrown
    if (this.mode === 'Hub') {
      p.speedMult = sum.hasStride ? 1.15 : 1
      p.extraJumps = sum.hasSkyhop ? 1 : 0
      p.refreshAirJumps()
      refreshHubTrophies(true)
    } else if (!this.adventure && !this.trainingSkyblade) {
      p.speedMult = 1
      p.extraJumps = 0
      p.refreshAirJumps()
    } else {
      p.speedMult = 1
    }
    return sum
  }
  applyActiveProfile() {
    if (!this.adventure) {
      const f = profiles.current.forge
      this.player.maxDashCharges = f.relic === 'ZephyrSpurs' ? 2 : 1
      this.player.dashCharges = Math.min(
        this.player.maxDashCharges,
        Math.max(this.player.dashCharges || 0, this.player.maxDashCharges),
      )
    }
    this.applyHubPerks()
    if (this.mode === 'Hub') {
      this.rooftop.enter(true)
    }
    this.broadcastState(true)
  }
  startArena(opts = {}) {
    this._pendingArena = opts
    this.switch('Arena')
    this.sumo.broadcastRoundStart()
  }
  switch(mode, lesson = 0, custom = false) {
    this.mode = mode
    this.manualControls = false
    this.controls.hidden = mode === 'Adventure'
    this.adventure = mode === 'Adventure'
    this.arenaMode = mode === 'Arena'
    this.combat.reset(this.adventure)
    if (!this.arenaMode) this.sumo.leave()
    this.lesson = lesson
    this.custom = custom
    this.play = mode === 'Play'
    this.creative = mode === 'Creative'
    this.training = mode === 'Training'
    if (!(this.play && !custom)) this.campaign.leave()
    hub.visible = mode === 'Hub'
    this.rooftop.enter(hub.visible)
    park.visible = this.play && !custom && lesson === 0
    school.visible = this.training
    this.builder.root.visible = this.creative || custom
    let playInst = null
    if (this.play && !custom) {
      this.playLevel = Math.max(0, Math.min(PLAY_LEVELS.length - 1, lesson))
      playInst = this.campaign.enter(this.playLevel)
    }
    this.blocks = this.adventure
      ? terrain
      : hub.visible
        ? courtyard
        : playInst
          ? playInst.blocks
          : school.visible
            ? trainingBlocks
            : this.arenaMode
              ? this.sumo.blocks
              : this.builder.blocks
    this.builder.select(1)
    if (!this.adventure) this.select(1)
    if (playInst)
      this.ghost.start(
        this.playLevel === 0 ? 'summit' : 'play_' + playInst.def.id,
      )
    else this.ghost.stop()
    this.time = this.next = 0
    this.running = this.done = false
    this.balanced = false
    this.beaconsFound = new Set()
    this.trainingRelic = ''
    this.trainingSkyblade = false
    if (this.training) {
      for (const b of trainingBeacons) b.mat.color.set(0x48f5d6)
    }
    if (!this.adventure) {
      const f = profiles.current.forge
      this.player.maxDashCharges = f.relic === 'ZephyrSpurs' ? 2 : 1
      this.player.dashCharges = this.player.maxDashCharges
      this.player.extraJumps = 0
      this.player.weapon = 1
    }
    this.gates = this.builder.gates
    this.checkpoint = this.training
      ? { x: 0, y: drills[lesson][3].y, z: drills[lesson][2] }
      : hub.visible
        ? { x: 0, y: 0, z: 2 }
        : custom
          ? { ...this.gates[0], yaw: (this.gates[0].q * Math.PI) / 2 }
          : playInst
            ? { ...playInst.spawn }
            : { x: 0, y: 0, z: 0 }
    this.player.voidFloor = playInst ? playInst.def.voidY : -5
    if (this.arenaMode) {
      const opts = this._pendingArena || {}
      this._pendingArena = null
      this.sumo.enter(opts)
      this.blocks = this.sumo.blocks
      this.player.voidFloor = (this.sumo.layout?.voidY ?? -7.5) - 2
    } else {
      this.reset()
    }
    this.applyHubPerks()
    if (this.creative) this.player.pitch = 0.44
    $('mode').textContent = this.arenaMode
      ? 'PVP ' + this.sumo.format.toUpperCase()
      : custom
        ? 'My course'
        : playInst
          ? 'Play · ' + playInst.def.num + ' ' + playInst.def.name
          : mode
    $('coach').hidden = !this.training
    $('clock').hidden = !this.play
    $('playHud').hidden = !playInst
    $('hotbar').hidden = !this.creative
    $('item').hidden = !this.creative
    $('objective').hidden = this.training
    $('marker').hidden = true
    $('notice').textContent = ''
    document.body.classList?.toggle('combatActive', this.adventure)
    this.broadcastState?.(true)
    if (this.adventure) this.message('Wave 1 · E to collect gear')
  }
  reset() {
    if (this.arenaMode) {
      this.sumo.enter({ resetMatch: false })
      this.blocks = this.sumo.blocks
      this.player.voidFloor = (this.sumo.layout?.voidY ?? -7.5) - 2
      return
    }
    this.input?.clear()
    if (this.adventure) {
      this.combat.select(this.combat.slot)
      this.combat.invuln = 1
    }
    if (this.play && !this.custom) {
      this.campaign.onRespawn()
    }
    this.player.spawn(this.checkpoint)
    if (this.play && !this.custom) {
      this.player.voidFloor = this.campaign.def.voidY
    }
    if (this.mode === 'Hub') {
      this.applyHubPerks()
    }
    const race = this.rooftop.race
    if (this.mode === 'Hub' && race.active) {
      race.pad = race.next - 1
      this.rooftop.guide = (race.next - 1) * 3 + 1
    }
    if (this.training && !this.done) this.balanced = false
  }
  select(slot) {
    if (this.adventure) {
      this.combat.select(slot)
      return
    }
    if (!this.creative && slot !== 1) return
    this.builder.select(slot)
    delete this.player.keys.rmb
    if (slot === 1 && this.player.flight) this.player.toggleFlight()
    if (slot !== 1 && ['Handstand', 'Cartwheel'].includes(this.player.action))
      this.player.action = ''
    Array.from($('hotbar').children).forEach((el, i) =>
      el.classList.toggle('selected', i === slot - 1),
    )
  }
  edit(place) {
    if (!this.creative || this.builder.slot === 1) return
    if (!this.housing.canEdit())
      return this.message('Guest mode · Host must enable /house cobuild to edit')
    this.builder.aim(cam, this.player)
    let info = this.builder.edit(place)
    if (info) return this.message(info)
    this.blocks = this.builder.blocks
    this.gates = this.builder.gates
    if (!this.blocks.includes(this.checkpoint) && this.checkpoint.kind)
      this.checkpoint = { x: 0, y: 0, z: 0 }
    if (this.player.edge && !this.blocks.includes(this.player.edge))
      this.player.action = ''
    this.housing.broadcastEdit()
    if (place && this.builder.slot === 9)
      this.message(
        this.gates.length === 1 ? 'Start gate placed' : 'Finish gate placed',
      )
  }
  undoRedo(redo = false) {
    if (!this.creative) return
    if (!this.housing.canEdit())
      return this.message('Guest mode · Host must enable /house cobuild to edit')
    const info = redo ? this.builder.redo() : this.builder.undo()
    this.blocks = this.builder.blocks
    this.gates = this.builder.gates
    if (!this.blocks.includes(this.checkpoint) && this.checkpoint.kind)
      this.checkpoint = { x: 0, y: 0, z: 0 }
    if (this.player.edge && !this.blocks.includes(this.player.edge))
      this.player.action = ''
    this.housing.broadcastEdit()
    this.message(info)
  }
  advance() {
    if (this.training && this.done)
      this.switch('Training', (this.lesson + 1) % drills.length)
    else if (
      this.play &&
      !this.custom &&
      this.done &&
      this.playLevel < PLAY_LEVELS.length - 1
    )
      this.switch('Play', this.playLevel + 1, false)
  }
  useTrainingPedestal() {
    if (!this.training) return false
    const p = this.player
    const near = trainingItems.find(
      (i) => Math.hypot(p.x - i.x, p.y - i.y, p.z - i.z) < 2.6,
    )
    if (!near) return false
    if (near.id === 'ZephyrSpurs') {
      this.trainingRelic = 'ZephyrSpurs'
      p.maxDashCharges = 2
      p.dashCharges = 2
      audio.chime('egg')
      this.message('Zephyr Twin-Spurs equipped · Double Side-Dash active!')
    } else if (near.id === 'Skyblade') {
      this.trainingSkyblade = true
      p.weapon = 6
      p.extraJumps = 2
      p.refreshAirJumps()
      audio.chime('record')
      this.message('Skybreaker Odachi equipped · 3× Air-Jump Blade active!')
    } else {
      this.trainingRelic = ''
      this.trainingSkyblade = false
      p.maxDashCharges = 1
      p.dashCharges = 1
      p.weapon = 1
      p.extraJumps = 0
      p.refreshAirJumps()
      audio.chime('start')
      this.message('Relics cleared · Pure parkour mode')
    }
    return true
  }
  event(e, b) {
    audio.movement(e, b)
    if (this.adventure) this.combat.movement(e)
    if (e === 'fail') {
      if (this.arenaMode) return
      if (this.adventure) {
        this.combat.hurt(20, { x: 0, z: 0 })
        if (this.done) return
      }
      this.reset()
      this.message(b)
      return
    }
    if (e === 'toast') {
      this.message(b)
      return
    }
    if (this.training && !this.done) {
      if (this.lesson === 4 && e === 'balance') {
        this.balanced = true
        this.message('Balanced · Exit with right click + C')
      }
      if (
        (this.lesson === 0 && e === 'Vault') ||
        (this.lesson === 1 && e === 'Climb' && b === trainingBlocks[1]) ||
        (this.lesson === 3 && e === 'Pull-up' && b === trainingBlocks[3]) ||
        (this.lesson === 4 && this.balanced && e === 'flip') ||
        (this.lesson === 5 && e === 'land' && b === sanctuaryPlaza)
      )
        this.complete()
      if (this.lesson === 2 && e === 'land' && b === trainingBlocks[2]) {
        const p = this.player
        if (Math.abs(p.z + 16.94) > 0.88 || Math.abs(p.x) > 1.16)
          return this.event('fail', 'Aim for the mint box')
        if (!p.keys.KeyC) return this.event('fail', 'Hold C before landing')
        this.complete()
      }
    }
    if (e !== 'land') return
    if (this.play && !this.custom) {
      const cps = this.campaign.checkpoints
      if (cps[this.next]?.block === b) {
        const isLast = this.next === cps.length - 1
        audio.chime(isLast ? 'finish' : 'checkpoint')
        const delta = this.ghost.checkpoint(this.next, this.time)
        const dStr = this.ghost.formatDelta(delta)
        const cpGot = this.campaign.markCheckpoint(this.next)
        this.checkpoint = { x: b.x, y: b.y, z: b.z }
        this.next++
        if (this.next === cps.length) this.finish()
        else
          this.message(
            'Checkpoint ' +
              this.next +
              ' / ' +
              cps.length +
              (cpGot ? ' · +' + cpGot + ' Essence' : '') +
              (dStr ? ' · ' + dStr : ''),
          )
      }
    }
    if (
      (this.creative || this.custom) &&
      b.kind === 8 &&
      this.checkpoint !== b
    ) {
      this.checkpoint = b
      this.message('Checkpoint saved')
    }
  }
  complete() {
    this.done = true
    this.player.action = ''
    this.player.vx = this.player.vz = 0
    this.player.floor = this.blocks.find(
      (b) =>
        inside(b, this.player.x, this.player.z) &&
        Math.abs(this.player.y - b.y) < 0.05,
    )
    this.message('Lesson complete')
    profiles.update({
      medals: profiles.current.stats.medals | (1 << this.lesson),
    })
  }
  finish() {
    this.running = false
    this.done = true
    if (this.custom) {
      this.best = profiles.best(this.time, this.builder.serialize())
      this.lastDelta = null
    } else {
      const sum = this.campaign.recordFinish(this.time)
      const rec = sum.afterSum.campaign.levels[sum.def.id]
      this.best = rec?.best || this.time
      this.lastDelta = this.ghost.finish(this.time, sum.isNewBest)
      if (sum.afterSum.hasCrown) this.player.crown = true
      this.broadcastState(true)
    }
    this.menu('finish')
  }
  step(dt) {
    let p = this.player
    if (this.mode === 'Hub') {
      animateHub(dt)
      animateHubTrophies(this.rooftop.time || 0)
    }
    if (this.done) return
    if (this.adventure && this.combat.freeze > 0) {
      const stopped = Math.min(dt, this.combat.freeze)
      this.combat.freeze -= stopped
      dt -= stopped
      if (dt <= 0) return
    }
    if (this.adventure) this.combat.vaultTarget()
    if (!this.arenaMode || (this.sumo.localAlive && this.sumo.state !== 'countdown')) {
      p.step(dt, this.blocks)
    } else if (this.arenaMode && !this.sumo.localAlive) {
      // Eliminated spectator hover while remaining 1v1v1 fighters finish the round
      p.vx *= 0.85
      p.vz *= 0.85
      p.vy = 0
      p.y += (5.2 - p.y) * Math.min(1, dt * 4)
    }
    this.stepPunch(dt)
    if (this.adventure) this.combat.step(dt)
    if (this.arenaMode) this.sumo.step(dt)
    if (this.mode === 'Hub') {
      this.rooftop.step(dt, p)
      for (const [name, x] of portals)
        if (
          Math.abs(p.x - x) < 1.77 &&
          Math.abs(p.z + 9.5) < 0.81 &&
          p.y < 3.8
        ) {
          this.rooftop.race.cancel()
          this.ghost.stop()
          if (name === 'Wardrobe') {
            this.checkpoint = { x: 0, y: 0, z: 2 }
            p.z = -8.3
            p.vx = p.vz = 0
            this.menu('wardrobe')
            break
          }
          if (name === 'Arena') {
            this.checkpoint = { x: 0, y: 0, z: 2 }
            p.z = -8.3
            p.vx = p.vz = 0
            this.menu('arena')
            break
          }
          this.switch(name)
          this.message(name)
          break
        }
    }
    if (this.play && !this.done) {
      if (p.speed > 0.1 || p.vy > 0) this.running = true
      if (this.running) {
        this.time += dt
        if (!this.custom) this.ghost.record(this.time, p, dt)
      }
      if (!this.custom) this.campaign.step(dt, p)
      if (this.running && !this.manualControls) this.controls.hidden = true
      if (this.custom) {
        const end = this.gates[1]
        if (inside(end, p.x, p.z) && p.y >= end.y - 0.15 && p.y < end.y + 3.4)
          this.finish()
      }
    }
    if (this.training && !this.done) {
      if (this.lesson === 0 && p.z < -3.3 && p.action !== 'Vault')
        this.event('fail', 'Sprint with Shift + W and hold E')
      if (this.lesson === 1 && p.z < -8.2 && !p.action)
        this.event('fail', 'Use E to climb the wall')
      if (this.lesson === 4 && p.y < 3)
        this.event('fail', 'Stay on the upper platform')
      if (this.lesson === 5 && p.y < 2)
        this.event('fail', 'Stay on the crawl & trampoline deck')
    }
    if (this.training) {
      // Proving Grounds exploration beacons (active in Lesson 7 or if exploring freely)
      for (const b of trainingBeacons) {
        if (
          !this.beaconsFound.has(b.id) &&
          Math.hypot(p.x - b.x, p.z - b.z) < 1.8 &&
          Math.abs(p.y - b.y) < 1.2
        ) {
          this.beaconsFound.add(b.id)
          b.mat.color.set(0xffd266)
          this.checkpoint = { x: b.x, y: b.y, z: b.z }
          profiles.addEssence(10)
          audio.chime(this.beaconsFound.size === trainingBeacons.length ? 'record' : 'checkpoint')
          this.message(
            'Beacon · ' +
              b.name +
              ' (' +
              this.beaconsFound.size +
              '/' +
              trainingBeacons.length +
              ') · +10 Essence',
          )
          if (
            this.lesson === 6 &&
            this.beaconsFound.size === trainingBeacons.length &&
            !this.done
          ) {
            profiles.update({
              medals: profiles.current.stats.medals | (1 << this.lesson),
            })
            this.message('All 5 Proving Grounds Beacons discovered! Keep exploring!')
          }
        }
      }
      if (this.lesson === 6 && p.y < 2) this.event('fail', 'Returned to last Beacon')
    }
  }
  punch() {
    const p = this.player
    if (
      this.paused ||
      this.done ||
      this.chatting ||
      this.punchCool > 0 ||
      PUNCH_BLOCKED_ACTIONS.has(p.action)
    )
      return null
    if (
      p.punch &&
      !(p.punch.phase === 'recovery' && p.punch.progress > 0.32)
    )
      return null
    const step =
      this.punchWindow > 0 ? (this.punchCombo + 1) % BOXING_COMBO.length : 0
    const move = BOXING_COMBO[step]
    this.punchCombo = step
    this.punchWindow = 0.95
    this.punchCool = 0.13
    p.boxingStance = 1.25
    p.face = p.yaw
    p.punch = {
      ...move,
      step,
      phase: 'anticipation',
      age: 0,
      progress: 0,
      hitDone: false,
    }
    this.broadcastState(true)
    return p.punch
  }
  stepPunch(dt) {
    const p = this.player
    this.punchWindow = Math.max(0, this.punchWindow - dt)
    this.punchCool = Math.max(0, this.punchCool - dt)
    if (p.boxingStance > 0) p.boxingStance = Math.max(0, p.boxingStance - dt)
    const a = p.punch
    if (!a) return
    if (PUNCH_BLOCKED_ACTIONS.has(p.action)) {
      p.punch = null
      return
    }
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
        this.resolvePunchHit(a)
      }
    } else if (a.age < t3) {
      a.phase = 'recovery'
      a.progress = (a.age - t2) / a.r
    } else {
      a.phase = 'done'
      a.progress = 1
      p.punch = null
    }
  }
  resolvePunchHit(move) {
    const p = this.player
    audio.playCombatSfx(move.kind)
    p.camKick = { x: move.kick[0] * 0.45, y: move.kick[1] * 0.45 }
    const origin = new T.Vector3(p.x, p.y + 1.48, p.z)
    const cp = Math.cos(p.pitch)
    const dir = new T.Vector3(
      -Math.sin(p.yaw) * cp,
      -Math.sin(p.pitch),
      -Math.cos(p.yaw) * cp,
    ).normalize()

    // 0. Sumo PVP Arena fighters (AI bots & live multiplayer rivals)
    if (this.arenaMode) {
      if (this.sumo.hitTarget(move, origin, dir)) return 'arena'
    }

    // 1. Colosseum enemies when unarmed in Adventure
    if (this.adventure && this.combat.enemies.length) {
      if (this.combat.punchMelee(move, origin, dir)) {
        audio.playCombatSfx('punchHit')
        return 'enemy'
      }
    }

    // 2. Multiplayer peers (PVP boxing strike or friendly sparring impact!)
    const reach = move.kind === 'jab' ? 2.55 : move.kind === 'cross' ? 2.8 : 2.65
    const tip = origin.clone().addScaledVector(dir, reach)
    for (const peer of net.peers.values()) {
      if (peer.mode !== this.mode) continue
      const zones = remoteHitboxes(peer)
      let hitZone = null
      let hitCenter = null
      for (const z of zones) {
        const ab = tip.clone().sub(origin)
        const lenSq = ab.lengthSq()
        const t =
          lenSq > 1e-8
            ? Math.max(0, Math.min(1, z.center.clone().sub(origin).dot(ab) / lenSq))
            : 0
        const closest = origin.clone().addScaledVector(ab, t)
        const rad = z.radius + 0.28
        if (closest.distanceToSquared(z.center) <= rad * rad) {
          hitZone = z.zone
          hitCenter = z.center
          break
        }
      }
      if (hitZone) {
        audio.playCombatSfx('punchHit')
        p.camKick = { x: move.kick[0], y: move.kick[1] }
        p.punchImpact = {
          x: hitCenter.x,
          y: hitCenter.y,
          z: hitCenter.z,
          color: net.pvp && peer.pvp ? 0xffb84d : 0x7ef7e6,
          power: move.step === 3 ? 1.5 : 1,
        }
        if (net.pvp && peer.pvp) {
          this.combat.strikePeer(
            peer,
            move.dmg,
            dir,
            move.kind === 'uppercut' ? 0.35 : 0.12,
            hitZone,
          )
        }
        return 'peer'
      }
    }

    // 3. Solid world blocks (tactile Minecraft-style hit impact + spark burst!)
    if (this.blocks?.length) {
      for (let d = 0.45; d <= 2.35; d += 0.12) {
        const px = origin.x + dir.x * d,
          py = origin.y + dir.y * d,
          pz = origin.z + dir.z * d
        const hitBlock = this.blocks.find(
          (b) =>
            !(b.h <= 0.16) &&
            py < b.y + 0.04 &&
            py > b.y - (b.h ?? 12) - 0.04 &&
            Math.abs(px - b.x) < b.w / 2 + 0.06 &&
            Math.abs(pz - b.z) < b.d / 2 + 0.06,
        )
        if (hitBlock) {
          audio.playCombatSfx('punchHit')
          p.camKick = { x: move.kick[0] * 0.85, y: move.kick[1] * 0.85 }
          p.punchImpact = {
            x: px - dir.x * 0.08,
            y: py - dir.y * 0.08,
            z: pz - dir.z * 0.08,
            color: 0xffe4b8,
            power: move.step === 3 ? 1.35 : 0.9,
          }
          return 'block'
        }
      }
    }
    return 'air'
  }
  hud(dt) {
    let p = this.player,
      k = p.keys,
      slot = this.builder.slot
    if ((this.toast -= dt) <= 0) $('notice').textContent = ''

    $('speed').textContent = p.speed.toFixed(1)
    $('meter').style.width = Math.min(100, p.speed * 12.8) + '%'
    $('state').textContent = p.flight
      ? 'Flying'
      : p.action === 'Prone'
        ? p.proneRoll > 0
          ? 'Barrel roll'
          : p.speed > 0.15
            ? 'Crawling'
            : 'Lying prone'
        : p.action === 'Net'
          ? 'Climbing net'
          : (p.frontTime > 0 ? 'Front flip' : p.action) ||
            (!p.floor
              ? 'Airborne'
              : k.KeyC
                ? 'Crouching'
                : p.speed > 5
                  ? 'Sprinting'
                  : p.speed > 0.1
                    ? 'Moving'
                    : 'Grounded')
    $('balance').hidden = p.action !== 'Handstand'
    $('needle').style.left = 50 + p.lean * 100 + '%'
    $('clock').textContent = this.time.toFixed(2) + ' s'
    let cue = '',
      obj = '',
      marker = null
    if (this.mode === 'Hub' && !this.rooftop.race.active) {
      const sum = campaignSummary(profiles.current)
      obj = sum.unlocked.length
        ? 'Central Plaza  ·  ' +
          sum.unlocked.map((b) => b.icon).join(' ') +
          '  ' +
          sum.totalStars +
          '★'
        : 'Central Plaza'
    }
    if (this.creative) {
      this.builder.aim(cam, p)
      const houseTag = this.housing.active
        ? 'House ' + this.housing.active.code + ' · '
        : ''
      obj =
        houseTag +
        (slot === 1
          ? 'Test course'
          : this.builder.pieces.length + ' / 400 pieces')
      $('item').textContent =
        slot === 1
          ? 'Empty hands · Parkour & Boxing (LMB)'
          : slot === 9
            ? ['Start gate', 'Finish gate', 'Both gates placed'][
                this.gates.length
              ]
            : items[slot][0]
    } else this.builder.grid.visible = false
    if (this.play) {
      if (this.custom) {
        obj = 'Reach the finish gate'
        marker = this.gates[1]
        $('playHud').hidden = true
      } else {
        const cps = this.campaign.checkpoints
        const starsGot = this.campaign.starsHit.filter(Boolean).length
        obj =
          this.campaign.def.num +
          ' ' +
          this.campaign.def.name +
          ' · CP ' +
          this.next +
          ' / ' +
          cps.length
        marker = cps[this.next]?.block
        const ph = $('playHud')
        ph.hidden = false
        ph.textContent =
          '⭐ ' +
          starsGot +
          '/3   ·   ' +
          this.campaign.paceTag(this.time) +
          (this.campaign.falls === 0 ? '   ·   ✨ FLAWLESS' : '')
      }
    } else {
      $('playHud').hidden = true
    }
    if (this.training) {
      const [title, tip] = drills[this.lesson]
      $('lesson').textContent =
        'LESSON  0' + (this.lesson + 1) + ' / 0' + drills.length
      $('name').textContent =
        this.lesson === 6
          ? title + ' · ' + this.beaconsFound.size + '/' + trainingBeacons.length
          : title
      $('tip').textContent = this.done
        ? 'Complete · Press Enter for ' +
          (this.lesson === drills.length - 1
            ? 'the first lesson'
            : 'the next lesson')
        : this.balanced
          ? 'Exit with right click + C. Then hold right click and press Space to backflip.'
          : tip
      const tNow = performance.now() / 1000
      for (const item of trainingItems) {
        if (item.orb) {
          item.orb.rotation.y = tNow * 2
          item.orb.position.y = item.y + 1.45 + 0.12 * Math.sin(tNow * 3)
        }
      }
      for (const b of trainingBeacons) {
        b.crystal.rotation.y = tNow * 2.2
        b.crystal.position.y = b.y + 1.35 + 0.14 * Math.sin(tNow * 2.8 + b.id)
      }
      const nearPed = trainingItems.find(
        (i) => Math.hypot(p.x - i.x, p.y - i.y, p.z - i.z) < 2.6,
      )
      if (nearPed) cue = 'E · ' + nearPed.label
      else if (!this.done) {
        if (this.lesson === 0 && p.z < -1) cue = 'Shift + W + E  ·  Vault'
        if (this.lesson === 1 && p.z < -6) cue = 'E  ·  Climb'
        if (this.lesson === 2 && p.z < -12.35)
          cue = p.floor ? 'Space  ·  Jump' : 'C  ·  Brace'
        if (this.lesson === 3 && p.z < -20.9)
          cue = p.floor ? 'Space  ·  Jump' : 'E  ·  Catch'
        if (this.lesson === 4 && p.action === 'Handstand')
          cue = this.balanced ? 'RMB + C  ·  Exit' : 'A / D  ·  Balance'
        if (this.lesson === 5) {
          if (p.z > -39.5) cue = 'X  ·  Lie prone & crawl under tunnel'
          else if (p.z > -44) cue = 'Bounce on Trampoline · Hold Space for boost'
          else cue = 'E  ·  Grab Rope Net & climb up'
        }
      } else cue = 'Enter  ·  Continue'
    }
    if (p.action === 'Hanging')
      cue = 'A / D  ·  Shimmy     Space  ·  Pull up     C  ·  Drop'
    else if (p.action === 'Net')
      cue = 'W A S D  ·  Climb net     Look + Space  ·  Net leap     C  ·  Drop'
    else if (p.action === 'Prone')
      cue = 'W A S D  ·  Crawl     A×2 / D×2  ·  Barrel roll     X / Space  ·  Stand'
    else if (p.action === 'Wall run') cue = 'Space  ·  Wall kick'
    else if (p.action && p.action !== 'Handstand') cue = ''
    $('objective').textContent = obj
    $('cue').style.color = ''
    $('cue').textContent = cue
    $('cue').hidden = !cue
    $('marker').hidden = true
    const maxC = p.maxDashCharges || 1
    const dashFrac =
      maxC > 1
        ? (p.dashCharges + (p.dashCharges < maxC ? 1 - p.dashCooldown / 1.05 : 0)) /
          maxC
        : 1 - p.dashCooldown / 1.2
    $('dashFill').style.transform = 'scaleX(' + Math.max(0, Math.min(1, dashFrac)) + ')'
    $('dashLabel').textContent =
      maxC > 1 ? 'DASH ×' + p.dashCharges : 'DASH'
    if (this.mode === 'Hub') this.rooftop.hud(p)
    if (this.arenaMode) this.sumo.hud()
    if (this.adventure && !this.manualControls)
      this.controls.hidden = !this.combat.delay
    if (this.adventure) this.combat.hud()
    const tag = $('nameTag'),
      vtag = hudVec.set(p.x, p.y + 2.39, p.z).project(cam)
    tag.hidden =
      this.first ||
      (this.adventure && this.combat.drawing) ||
      !profiles.current.outfit.tag ||
      vtag.z > 1 ||
      vtag.z < 0
    if (!tag.hidden) {
      const baseTag = [
        p.crown ? '👑' : '',
        profiles.current.hunt.title,
        profiles.current.name,
      ]
        .filter(Boolean)
        .join(' · ')
      const bubble =
        this.selfBubble && Date.now() < this.selfBubbleUntil
          ? '💬 ' + this.selfBubble + '  ·  '
          : ''
      tag.textContent = bubble + baseTag
      tag.style.left = (vtag.x + 1) * 50 + '%'
      tag.style.top = (1 - vtag.y) * 50 + '%'
    }
    if (marker) {
      let v = hudVec
        .set(marker.x, marker.y + (this.custom ? 4 : 1.4), marker.z)
        .project(cam)
      if (v.z < 1 && v.z > 0 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1) {
        let el = $('marker')
        el.hidden = false
        el.style.left = (v.x + 1) * 50 + '%'
        el.style.top = (1 - v.y) * 50 + '%'
        el.textContent =
          Math.round(Math.hypot(p.x - marker.x, p.z - marker.z)) + ' m'
      }
    }
  }
}
