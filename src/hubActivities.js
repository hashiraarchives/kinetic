import { T, group, mesh, cam, $ } from './world.js'
import { hub } from './hub.js'
import { anchors, pads, pedestal, theme, updateSigns, steps } from './plaza.js'
import {
  batchSize,
  bonus,
  deal,
  gather,
  RoofRun,
  hubConfig,
  milestones,
} from './hubEvents.js'
import { profiles } from './profileService.js'
import { audio } from './audioService.js'
import {
  trophyPedestal,
  campaignSummary,
  refreshHubTrophies,
} from './playLevels.js'
const form = new T.SphereGeometry(1, 12, 9),
  band = new T.TorusGeometry(0.3, 0.021, 6, 20),
  spark = new T.OctahedronGeometry(0.063)
const amber = new T.MeshBasicMaterial({ color: 0xffc648 }),
  glow = new T.MeshBasicMaterial({ color: 0xfffbe2 })
function egg() {
  const root = group(0, 0, 0, hub)
  mesh(form, amber, 0, 0, 0, root, false).scale.set(0.281, 0.39, 0.281)
  mesh(band, glow, 0, 0, 0, root, false).rotation.x = 1.8
  const star = mesh(spark, glow, 0, 0.57, 0, root, false)
  return { root, star }
}
const distance = (p, [x, y, z]) => Math.hypot(p.x - x, p.y - y, p.z - z)
export class HubActivities {
  eggs = Array.from({ length: batchSize }, egg)
  race = new RoofRun()
  constructor(game) {
    this.game = game
  }
  enter(active) {
    this.race.cancel()
    this.game.ghost?.stop()
    $('hubInfo').hidden = !active
    $('race').hidden = true
    theme(active ? profiles.current.hunt.theme : 'Classic')
    if (!active) return
    const h = profiles.current.hunt
    if (!h.ids.length || h.ids.some((id) => !anchors[id])) {
      deal(h, anchors.length)
      profiles.update({})
    }
    this.arrange()
    refreshHubTrophies(true)
    this.time = this.chime = 0
    this.near = ''
  }
  arrange() {
    this.eggs.forEach(({ root }, i) => {
      const id = profiles.current.hunt.ids[i]
      root.visible = id != null
      if (root.visible) root.position.set(...anchors[id])
    })
  }
  use() {
    if (this.game.mode !== 'Hub') return false
    if (this.near === 'Wardrobe') {
      this.game.menu('wardrobe')
      return true
    }
    if (this.near === 'Forge') {
      this.game.menu('forge')
      return true
    }
    if (this.near === 'Trophies') {
      this.game.menu('courses')
      return true
    }
    if (this.near === 'Pedestal') {
      const h = profiles.current.hunt,
        reward = h.found
      deal(h, anchors.length)
      profiles.addEssence(reward)
      this.arrange()
      audio.chime('egg')
      this.game.message(
        'Fresh batch · 15 eggs' + (reward ? ' · +' + reward + ' Essence' : ''),
      )
      return true
    }
    return false
  }
  step(dt, p) {
    this.time += dt
    this.chime -= dt
    this.near =
      distance(p, [pedestal.x, 0, pedestal.z]) < 2.4
        ? 'Pedestal'
        : distance(p, [trophyPedestal.x, 0, trophyPedestal.z]) < 3.6
          ? 'Trophies'
          : distance(p, [-19, 0, 1]) < 3
            ? 'Wardrobe'
            : distance(p, [19, 0, 1]) < 3
              ? 'Forge'
              : ''
    const h = profiles.current.hunt
    for (const id of h.ids) {
      const pos = anchors[id]
      if (!pos) continue
      const d = distance(p, pos)
      if (d < 0.98) {
        const got = gather(profiles, id, anchors.length)
        const sum = campaignSummary(profiles.current)
        const magnetExtra = sum.hasMagnet
          ? Math.max(1, Math.round(got.reward * 0.25))
          : 0
        if (magnetExtra) profiles.addEssence(magnetExtra)
        const totalGot = got.reward + magnetExtra
        this.arrange()
        audio.chime(got.complete ? 'record' : 'egg')
        this.game.message(
          'Eggs Found: ' +
            got.found +
            '/15 · Lifetime Total: ' +
            h.total +
            ' · +' +
            totalGot +
            ' Essence' +
            (magnetExtra ? ' (✨ Magnet)' : '') +
            (got.unlock
              ? ' · ' + got.unlock.title + ' unlocked'
              : got.complete
                ? ' · New batch'
                : ''),
        )
        this.game.toast = 3
        break
      }
      if (d < 3.5 && this.chime <= 0) {
        audio.chime('near')
        this.chime = 5
      }
    }
    const result = this.race.step(dt, p, pads, profiles)
    if (result) {
      const run = this.race
      this.game.checkpoint = pads[run.pad]
      this.guide = run.pad * 3 + 1
      audio.chime(result)
      let deltaStr = ''
      if (result === 'start') {
        this.game.ghost?.start('skyline')
      } else if (result === 'checkpoint') {
        const d = this.game.ghost?.checkpoint(run.pad - 1, run.elapsed)
        deltaStr = this.game.ghost?.formatDelta(d) || ''
      } else {
        const d = this.game.ghost?.finish(run.elapsed, result === 'record')
        deltaStr = this.game.ghost?.formatDelta(d) || ''
      }
      this.game.message(
        result === 'start'
          ? 'Skyline · Run started'
          : result === 'checkpoint'
            ? 'CP ' +
              run.pad +
              ' · Split ' +
              run.last.toFixed(2) +
              's' +
              (deltaStr ? ' (' + deltaStr + ')' : '')
            : (result === 'record' ? 'Personal best' : 'Finish') +
              ' · ' +
              run.elapsed.toFixed(2) +
              's' +
              (deltaStr ? ' (' + deltaStr + ')' : ''),
      )
      if (!run.active) {
        this.game.checkpoint = pads[0]
        this.game.toast = 4
      }
    }
    if (this.race.active) this.game.ghost?.record(this.race.elapsed, p, dt)
    if (
      this.race.active &&
      this.guide < this.race.next * 3 &&
      distance(p, Object.values(steps[this.guide])) < 2.2
    )
      this.guide++
  }
  hud(p) {
    const h = profiles.current.hunt,
      run = this.race
    updateSigns(cam)
    this.eggs.forEach(({ root, star }, i) => {
      const id = h.ids[i]
      const pos = id != null ? anchors[id] : null
      if (!pos) {
        root.visible = false
        return
      }
      if (!root.visible) {
        root.visible = true
        root.position.set(...pos)
      }
      const t = this.time + i * 2
      root.position.y = pos[1] + 0.8 + 0.119 * Math.sin(t * 2.5)
      root.rotation.y = t * 1.4
      star.scale.setScalar(
        (distance(p, pos) < 4 ? 2 : 1) * (0.92 + 0.4 * Math.sin(t * 6)),
      )
    })
    $('eggStats').textContent =
      h.found + '/15 eggs   ·   ' + h.essence + ' Essence'
    $('themeName').textContent =
      h.theme + '   ·   +' + bonus(h.theme) + ' / egg'
    $('race').hidden = !run.active
    if (run.active) {
      $('race').textContent =
        'SKYLINE　' +
        run.elapsed.toFixed(2) +
        ' s　·　' +
        (run.next === 5 ? 'Finish' : 'CP ' + run.next + '/4') +
        '　·　Split ' +
        (run.elapsed - (run.splits.at(-1) || 0)).toFixed(2)
      const target = steps[this.guide]
      const aim = new T.Vector3(target.x, target.y + 1, target.z).project(cam)
      const m = $('marker')
      m.hidden = false
      m.textContent = Math.round(distance(p, [target.x, p.y, target.z])) + ' m'
      const behind = aim.z > 1 || aim.z < 0
      m.style.left = behind
        ? aim.x > 0
          ? '5%'
          : '95%'
        : Math.max(5, Math.min(95, (aim.x + 1) * 50)) + '%'
      m.style.top = behind
        ? '50%'
        : Math.max(23, Math.min(87, (1 - aim.y) * 50)) + '%'
    }
    if (this.near) {
      const sum = campaignSummary(profiles.current)
      $('cue').hidden = false
      $('cue').textContent = {
        Pedestal: 'E · Refresh eggs  /  +' + h.found + ' Essence',
        Trophies:
          'E · Play Trophies & Hub Bonuses (' +
          sum.totalStars +
          '/' +
          sum.maxStars +
          ' ★)',
        Wardrobe: 'E · Wardrobe',
        Forge: 'E · Armory and Forge',
      }[this.near]
    }
  }
}
export function eventsPanel({ el, btn, grid, game, menu, resume, panel }) {
  const h = profiles.current.hunt
  el(
    'p',
    'Preview a theme in the Event Plaza. The extra Essence per egg rotates every 10 minutes.',
  )
  const choices = grid()
  for (const name of Object.keys(hubConfig)) {
    btn(
      name + '  +' + bonus(name),
      () => {
        h.theme = name
        profiles.update({})
        theme(name)
        menu('events')
      },
      choices,
      name === h.theme,
    )
  }
  el(
    'p',
    h.found +
      '/15 this batch · ' +
      h.total +
      ' lifetime · ' +
      h.essence +
      ' Essence',
  )
  el(
    'p',
    'Find all 15 for 30 extra Essence, or press E at the pedestal to refresh for one extra per egg found.',
  )
  const unlocked = milestones.filter((m) => h.total >= m.count)
  if (unlocked.length) {
    const g = grid()
    for (const field of ['title', 'trail']) {
      const label = el('label', field === 'title' ? 'Title' : 'Trail', g),
        sel = el('select', '', label)
      for (const m of [{ title: 'Default', color: '' }, ...unlocked]) {
        const opt = el('option', m.title, sel)
        opt.value =
          m.title === 'Default' ? '' : field === 'trail' ? m.color : m.title
      }
      sel.value = h[field]
      sel.onchange = () => {
        h[field] = sel.value
        profiles.update({})
      }
    }
  }
  const next = milestones[unlocked.length]
  if (next)
    el(
      'p',
      'Next unlock · ' +
        next.title +
        ' trail and title at ' +
        next.count +
        ' eggs',
    )
  const g = grid()
  btn(
    'Visit plaza',
    () => {
      game.switch('Hub')
      game.player.spawn({ x: 0, y: 0, z: 11, yaw: Math.PI })
      resume()
    },
    g,
  )
  btn(
    'Skyline start',
    () => {
      game.switch('Hub')
      game.player.spawn({ x: 1.8, y: 0, z: 0.84, yaw: -Math.PI / 4 })
      resume()
    },
    g,
  )
  btn('Return to Hub', () => resume(), panel, true)
}
