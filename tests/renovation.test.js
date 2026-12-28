import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Player } from '../src/physics.js'
import { ProfileService } from '../src/profileService.js'
import { AudioService } from '../src/audioService.js'
import { deal, gather, RoofRun, bonus } from '../src/hubEvents.js'
const base = { x: 0, z: 0, w: 150, d: 150, y: 0 }
function tick(p, n = 1, blocks = [base]) {
  for (let i = 0; i < n; i++) p.step(1 / 120, blocks)
}
const jump = (p) => {
  p.jump = 0.14
  tick(p)
}
test('jump rises 25–35 percent higher, falls faster, settles without bounce', () => {
  const p = new Player(() => {})
  tick(p)
  jump(p)
  let high = 0,
    up = 0,
    down = 0
  while (!p.floor && up + down < 180) {
    high = Math.max(high, p.y)
    if (p.vy > 0) up++
    else down++
    tick(p)
  }
  assert(high / 1.045 > 1.25 && high / 1.045 < 1.35)
  assert(up > down && down > 30)
  for (let i = 0; i < 50; i++) {
    tick(p)
    assert.equal(p.y, 0)
    assert.equal(p.vy, 0)
  }
  assert.equal(p.landing, 1)
})
test('front flip is single use until ground, wall run or grab', () => {
  const p = new Player(() => {})
  tick(p)
  jump(p)
  tick(p, 36)
  jump(p)
  assert(p.frontTime > 0 && !p.doubleReady && p.vy > 6 && p.vz < 0)
  const vy = p.vy
  jump(p)
  assert(p.vy < vy)
  tick(p, 140)
  assert(p.doubleReady && p.floor)
  p.doubleReady = false
  p.grab({ y: 2, x: 0, z: -2 }, { nx: 0, nz: 1, gap: 0.45 }, 'Hanging')
  assert(p.doubleReady)
  p.spawn({ x: 0, y: 1, z: 0 })
  p.doubleReady = false
  p.keys.KeyE = p.keys.KeyW = p.keys.ShiftLeft = true
  p.airTime = 0.2
  p.vz = -6
  tick(p, 1, [base, { kind: 6, x: 0.6, y: 4, z: 0, w: 0.3, d: 8 }])
  assert.equal(p.action, 'Wall run')
  assert(p.doubleReady)
})
test('dash recharges in 1.2 seconds, camera strafe preserves speed and braking stops quickly', () => {
  const p = new Player(() => {})
  tick(p)
  assert(p.dash(-1, 0))
  assert(p.vx < -10)
  tick(p, 143)
  assert(!p.dash(1, 0))
  tick(p)
  assert(p.dash(1, 0))
  tick(p, 60)
  assert.equal(p.speed, 0)
  p.vz = -7
  jump(p)
  p.keys.KeyD = true
  for (let i = 0; i < 20; i++) {
    p.look(5, 0)
    tick(p)
  }
  assert(p.vx > 1 && p.speed >= 7)
})
test('rooftop splits are ordered, replayable, cancellable and preserve the best', () => {
  const pads = [0, 1, 2].map((x) => ({ x: x * 4, y: 0, z: 0 })),
    run = new RoofRun(),
    service = new ProfileService()
  const hit = (n, t) => run.step(t, { ...pads[n], floor: base }, pads, service)
  assert.equal(hit(0, 0), 'start')
  hit(2, 1)
  assert(run.active)
  assert.equal(hit(1, 3), 'checkpoint')
  assert.equal(hit(2, 4), 'record')
  assert.equal(service.current.stats.roof, 8)
  hit(0, 0)
  hit(1, 6)
  assert.equal(hit(2, 8), 'finish')
  assert.equal(service.current.stats.roof, 8)
  hit(0, 0)
  run.cancel()
  assert(!run.active && run.elapsed === 0)
})
test('15 eggs per batch, repeatable, with separate persistent profiles and milestone rewards', async () => {
  const store = new Map()
  globalThis.localStorage = {
    getItem: (k) => store.get(k),
    setItem: (k, v) => store.set(k, v),
  }
  const service = new ProfileService()
  await service.login('Sky', '1234')
  const h = service.current.hunt
  deal(h, 51)
  for (let n = 0; n < 4; n++) {
    assert.equal(new Set(h.ids).size, 15)
    const last = h.ids.slice()
    for (const id of last) gather(service, id, 51)
    assert.equal(h.found, 0)
    assert.equal(h.total, (n + 1) * 15)
  }
  gather(service, h.ids[0], 51)
  assert(h.essence > 250 && h.title)
  const state = structuredClone(h)
  await service.login('Valley', '7777')
  assert.equal(service.current.hunt.total, 0)
  await service.login('Sky', '1234')
  assert.deepEqual(service.current.hunt, state)
  assert.notEqual(bonus('Winter Frost', 0), bonus('Winter Frost', 600000))
})
test('Web Audio is lazy and idempotent. All mode schedulers and SFX run without errors', () => {
  const a = new AudioService()
  assert(!a.ctx)
  let started = 0
  const param = () => ({
    setTargetAtTime() {},
    exponentialRampToValueAtTime() {},
    linearRampToValueAtTime() {},
    setValueAtTime() {},
  })
  const node = () => ({
    connect() {},
    stop() {},
    start() {
      started++
    },
    gain: param(),
    frequency: param(),
  })
  globalThis.AudioContext = class {
    state = 'running'
    sampleRate = 8000
    currentTime = 0
    createOscillator = node
    createGain = node
    createBiquadFilter = node
    createBufferSource = node
    createBuffer() {
      return { getChannelData: () => new Float32Array(16000) }
    }
  }
  assert(a.unlock())
  const c = a.ctx
  assert(a.unlock())
  assert.equal(c, a.ctx)
  for (const mode of ['Hub', 'Training', 'Play', 'Creative', 'Adventure']) {
    for (let i = 0; i < 100; i++) {
      c.currentTime += 0.05
      a.update({
        player: { speed: 9 },
        adventure: mode === 'Adventure',
        training: mode === 'Training',
        play: mode === 'Play',
        combat: { delay: i > 50 ? 1 : 0 },
      })
    }
  }
  a.chime('egg')
  for (const type of [
    'Stalker',
    'Sentinel',
    'Golem',
    'slam',
    'hit',
    'crit',
    'bow',
    'draw',
    'throw',
    'thrust',
    'arrow',
    'loot',
    'slash',
  ])
    a.playCombatSfx(type)
  a.movement('step', base)
  a.set('mute', true)
  assert(a.levels.mute && started > 50)
})
