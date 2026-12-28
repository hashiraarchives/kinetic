import { audio } from './audioService.js'
import { HubActivities } from './hubActivities.js'
import { profiles } from './profileService.js'
import { CombatSystem, terrain } from './combatSystem.js'
import {
  park,
  parkBlocks,
  school,
  trainingBlocks,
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
const hudVec = new T.Vector3()
drills.push([
  'Inversion flow',
  'Hold right click + C to enter a handstand. Balance for two seconds using A / D.',
  -27,
  trainingBlocks[3],
])
export class Game {
  builder = new Builder()
  player = new Player((e, b) => this.event(e, b))
  hint = $('hint')
  controls = $('controls')
  first = false
  paused = false
  stepIndex = 0
  constructor() {
    this.combat = new CombatSystem(this)
    this.rooftop = new HubActivities(this)
    this.ghost = new GhostSystem()
    settings.apply(this)
    this.switch('Hub')
  }
  message(str) {
    $('notice').textContent = str
    this.toast = 2
  }
  toggleControls() {
    this.controls.hidden = !this.controls.hidden
    this.manualControls = true
  }
  switch(mode, lesson = 0, custom = false) {
    this.mode = mode
    this.manualControls = false
    this.controls.hidden = mode === 'Adventure'
    this.adventure = mode === 'Adventure'
    this.combat.reset(this.adventure)
    this.lesson = lesson
    this.custom = custom
    this.play = mode === 'Play'
    this.creative = mode === 'Creative'
    this.training = mode === 'Training'
    hub.visible = mode === 'Hub'
    this.rooftop.enter(hub.visible)
    park.visible = this.play && !custom
    school.visible = this.training
    this.builder.root.visible = this.creative || custom
    this.blocks = this.adventure
      ? terrain
      : hub.visible
        ? courtyard
        : park.visible
          ? parkBlocks
          : school.visible
            ? trainingBlocks
            : this.builder.blocks
    this.builder.select(1)
    if (!this.adventure) this.select(1)
    if (this.play && !custom) this.ghost.start('summit')
    else this.ghost.stop()
    this.time = this.next = 0
    this.running = this.done = false
    this.balanced = false
    this.gates = this.builder.gates
    this.checkpoint = this.training
      ? { x: 0, y: drills[lesson][3].y, z: drills[lesson][2] }
      : hub.visible
        ? { x: 0, y: 0, z: 2 }
        : custom
          ? { ...this.gates[0], yaw: (this.gates[0].q * Math.PI) / 2 }
          : { x: 0, y: 0, z: 0 }
    this.reset()
    if (this.creative) this.player.pitch = 0.44
    $('mode').textContent = custom ? 'My course' : mode
    $('coach').hidden = !this.training
    $('clock').hidden = !this.play
    $('hotbar').hidden = !this.creative
    $('item').hidden = !this.creative
    $('objective').hidden = this.training
    $('marker').hidden = true
    $('notice').textContent = ''
    if (this.adventure) this.message('Wave 1 · E to collect gear')
  }
  reset() {
    this.input?.clear()
    if (this.adventure) {
      this.combat.select(this.combat.slot)
      this.combat.invuln = 1
    }
    this.player.spawn(this.checkpoint)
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
    this.builder.aim(cam, this.player)
    let info = this.builder.edit(place)
    if (info) return this.message(info)
    this.blocks = this.builder.blocks
    this.gates = this.builder.gates
    if (!this.blocks.includes(this.checkpoint) && this.checkpoint.kind)
      this.checkpoint = { x: 0, y: 0, z: 0 }
    if (this.player.edge && !this.blocks.includes(this.player.edge))
      this.player.action = ''
    if (place && this.builder.slot === 9)
      this.message(
        this.gates.length === 1 ? 'Start gate placed' : 'Finish gate placed',
      )
  }
  undoRedo(redo = false) {
    if (!this.creative) return
    const info = redo ? this.builder.redo() : this.builder.undo()
    this.blocks = this.builder.blocks
    this.gates = this.builder.gates
    if (!this.blocks.includes(this.checkpoint) && this.checkpoint.kind)
      this.checkpoint = { x: 0, y: 0, z: 0 }
    if (this.player.edge && !this.blocks.includes(this.player.edge))
      this.player.action = ''
    this.message(info)
  }
  advance() {
    if (this.training && this.done)
      this.switch('Training', (this.lesson + 1) % drills.length)
  }
  event(e, b) {
    audio.movement(e, b)
    if (this.adventure) this.combat.movement(e)
    if (e === 'fail') {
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
        (this.lesson === 4 && this.balanced && e === 'flip')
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
    if (this.play && !this.custom && b === route[this.next]) {
      audio.chime(this.next === route.length - 1 ? 'finish' : 'checkpoint')
      const delta = this.ghost.checkpoint(this.next, this.time)
      const dStr = this.ghost.formatDelta(delta)
      this.checkpoint = b
      this.next++
      if (this.next === route.length) this.finish()
      else
        this.message(
          'Checkpoint ' + this.next + ' / 5' + (dStr ? ' · ' + dStr : ''),
        )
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
    const prevBest = this.custom ? 0 : profiles.current.stats.best
    this.best = profiles.best(
      this.time,
      this.custom ? this.builder.serialize() : null,
    )
    if (!this.custom) {
      this.lastDelta = this.ghost.finish(
        this.time,
        !prevBest || this.time <= prevBest,
      )
    } else this.lastDelta = null
    this.menu('finish')
  }
  step(dt) {
    let p = this.player
    if (this.mode === 'Hub') animateHub(dt)
    if (this.done) return
    if (this.adventure && this.combat.freeze > 0) {
      const stopped = Math.min(dt, this.combat.freeze)
      this.combat.freeze -= stopped
      dt -= stopped
      if (dt <= 0) return
    }
    if (this.adventure) this.combat.vaultTarget()
    p.step(dt, this.blocks)
    if (this.adventure) this.combat.step(dt)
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
    }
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
    if (this.mode === 'Hub' && !this.rooftop.race.active) obj = 'Central Plaza'
    if (this.creative) {
      this.builder.aim(cam, p)
      obj =
        slot === 1
          ? 'Test course'
          : this.builder.pieces.length + ' / 400 pieces'
      $('item').textContent =
        slot === 1
          ? 'Empty hands · Parkour'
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
      } else {
        obj = 'Checkpoint ' + this.next + ' / 5'
        marker = route[this.next]
      }
    }
    if (this.training) {
      const [title, tip] = drills[this.lesson]
      $('lesson').textContent = 'LESSON  0' + (this.lesson + 1) + ' / 05'
      $('name').textContent = title
      $('tip').textContent = this.done
        ? 'Complete · Press Enter for ' +
          (this.lesson === 4 ? 'the first lesson' : 'the next lesson')
        : this.balanced
          ? 'Exit with right click + C. Then hold right click and press Space to backflip.'
          : tip
      if (!this.done) {
        if (this.lesson === 0 && p.z < -1) cue = 'Shift + W + E  ·  Vault'
        if (this.lesson === 1 && p.z < -6) cue = 'E  ·  Climb'
        if (this.lesson === 2 && p.z < -12.35)
          cue = p.floor ? 'Space  ·  Jump' : 'C  ·  Brace'
        if (this.lesson === 3 && p.z < -20.9)
          cue = p.floor ? 'Space  ·  Jump' : 'E  ·  Catch'
        if (this.lesson === 4 && p.action === 'Handstand')
          cue = this.balanced ? 'RMB + C  ·  Exit' : 'A / D  ·  Balance'
      } else cue = 'Enter  ·  Continue'
    }
    if (p.action === 'Hanging')
      cue = 'A / D  ·  Shimmy     Space  ·  Pull up     C  ·  Drop'
    else if (p.action === 'Wall run') cue = 'Space  ·  Wall kick'
    else if (p.action && p.action !== 'Handstand') cue = ''
    $('objective').textContent = obj
    $('cue').style.color = ''
    $('cue').textContent = cue
    $('cue').hidden = !cue
    $('marker').hidden = true
    $('dashFill').style.transform = 'scaleX(' + (1 - p.dashCooldown / 1.2) + ')'
    if (this.mode === 'Hub') this.rooftop.hud(p)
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
      tag.textContent = [profiles.current.hunt.title, profiles.current.name]
        .filter(Boolean)
        .join(' · ')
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
