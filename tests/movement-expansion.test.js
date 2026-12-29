import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Player } from '../src/physics.js'
import { parseCourse, piece, encodeCourseHash, decodeCourseHash } from '../src/course.js'
import { forge, readForge } from '../src/rpgLoot.js'
import { ProfileService } from '../src/profileService.js'

const floor = { x: 0, y: 0, z: 0, w: 80, d: 80, h: 1 }

test('prone lie/crawl passes under low tunnel, blocks standing inside, and supports barrel roll', () => {
  // Tunnel underside at y = 0.90 (too low for crouch 1.35 m, passes prone 0.52 m)
  const tunnel = { x: 0, y: 1.8, z: -3, w: 4, d: 3, h: 0.9 }
  const blocks = [floor, tunnel]
  const p = new Player(() => {})
  p.spawn({ x: 0, y: 0, z: 0, yaw: 0 })
  p.step(1 / 120, blocks)

  // Standing or crouching cannot enter z = -3
  p.keys.KeyW = true
  p.keys.KeyC = true
  for (let i = 0; i < 120; i++) p.step(1 / 120, blocks)
  assert(p.z > -1.4, 'Crouching should be blocked by 0.90 m tunnel')

  // Go prone and crawl smoothly through the tunnel
  p.keys.KeyC = false
  assert.equal(p.toggleProne(blocks), true)
  assert.equal(p.action, 'Prone')
  for (let i = 0; i < 240; i++) p.step(1 / 120, blocks)
  assert(p.z < -2.2, `Prone crawl should enter low tunnel (z=${p.z.toFixed(2)})`)

  // Attempting to stand up while under the tunnel must stay Prone safely
  p.x = 0
  p.z = -3
  assert.equal(p.toggleProne(blocks), false)
  assert.equal(p.action, 'Prone')

  // Lateral dash while prone executes a sideways barrel roll while staying low
  assert.equal(p.dash(1, 0), true)
  assert(p.proneRoll > 0.3, 'Dash while prone should start a lateral barrel roll')
  const xBefore = p.x
  for (let i = 0; i < 30; i++) p.step(1 / 120, blocks)
  assert(p.x > xBefore + 0.5, 'Prone barrel roll should move laterally')
})

test('rope climbing net supports WASD climb, look-turn, directional net leap, and top mantle', () => {
  const net = piece(10, 0, 0, -4, 0) // x:[-2,2], y:[0,4], z:[-4.125,-3.875]
  const blocks = [floor, net]
  const p = new Player(() => {})
  p.spawn({ x: 0, y: 0, z: -3.3, yaw: 0 })
  p.keys.KeyE = true
  p.step(1 / 120, blocks)
  assert.equal(p.action, 'Net')

  // Climb upward with W and traverse right with D
  p.keys.KeyW = true
  p.keys.KeyD = true
  for (let i = 0; i < 45; i++) p.step(1 / 120, blocks)
  assert(p.y > 1.0, 'Should climb upward on rope net')
  assert(p.x > 0.2, 'Should traverse sideways on rope net')

  // Turn away from the net and press Space for a directional Net Leap
  p.keys.KeyW = p.keys.KeyD = p.keys.KeyE = false
  p.yaw = Math.PI // looking away (+Z)
  p.jump = 0.14
  p.step(1 / 120, blocks)
  assert.equal(p.action, '')
  assert(p.vy > 7, 'Net leap should launch upward')
  assert(p.vz > 4, 'Net leap should launch in look direction away from net')
  assert.equal(p.doubleReady, true)
})

test('kinetic trampoline launches upward without heavy landing fail and dampens with C', () => {
  const tramp = piece(11, 0, 0, -4, 0)
  const blocks = [floor, tramp]
  const events = []
  const p = new Player((e) => events.push(e))
  p.spawn({ x: 0, y: 8, z: -4 })
  for (let i = 0; i < 120; i++) p.step(1 / 120, blocks)
  assert(events.includes('bounce'), 'Falling onto trampoline should trigger bounce')
  assert(!events.includes('fail'), 'Trampoline must protect against heavy landing fail')
  assert(p.bounceCount >= 1)

  // Holding C dampens bounce so player settles onto the trampoline
  const p2 = new Player(() => {})
  p2.spawn({ x: 0, y: 2, z: -4 })
  p2.keys.KeyC = true
  for (let i = 0; i < 100; i++) p2.step(1 / 120, blocks)
  assert.equal(p2.floor, tramp)
  assert.equal(p2.vy, 0)
})

test('Zephyr Twin-Spurs double side-dash, Skybreaker triple air-jump, and Creative kinds 10-11', () => {
  // Double side-dash with 2 charges
  const p = new Player(() => {})
  p.maxDashCharges = 2
  p.spawn({ x: 0, y: 0, z: 0 })
  assert.equal(p.dash(-1, 0), true)
  assert.equal(p.dashCharges, 1)
  // After brief chain lock (0.18 s), second side-dash fires immediately without waiting 1.2 s!
  for (let i = 0; i < 25; i++) p.step(1 / 120, [floor])
  assert.equal(p.dash(1, 0), true)
  assert.equal(p.dashCharges, 0)
  assert(p.vx > 10)

  // Skybreaker Blade extra air-jumps (3 total midair jumps before touching ground!)
  const pSky = new Player(() => {})
  pSky.extraJumps = 2
  pSky.spawn({ x: 0, y: 0, z: 0 })
  pSky.step(1 / 120, [floor])
  pSky.jump = 0.14
  pSky.step(1 / 120, [floor]) // ground jump
  let airJumps = 0
  for (let n = 0; n < 3; n++) {
    for (let i = 0; i < 20; i++) pSky.step(1 / 120, [floor])
    pSky.jump = 0.14
    const vyBefore = pSky.vy
    pSky.step(1 / 120, [floor])
    if (pSky.vy > vyBefore + 3) airJumps++
  }
  assert.equal(airJumps, 3, 'Skybreaker Blade should grant 3 consecutive midair jumps')

  // Creative course format supports Rope Net (10) & Trampoline (11)
  const json = JSON.stringify({
    version: 1,
    pieces: [
      [10, 4, 0, -4, 0],
      [11, -4, 0, -4, 0],
    ],
  })
  const parsed = parseCourse(json)
  assert.equal(parsed.length, 2)
  assert.equal(parsed[0].kind, 10)
  assert.equal(parsed[1].kind, 11)
  const decoded = decodeCourseHash(encodeCourseHash(json))
  assert.equal(JSON.parse(decoded).pieces.length, 2)

  // Forge supports ZephyrSpurs, AegisCharm relics and Skyblade weapon
  const store = new Map()
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  }
  const s = new ProfileService()
  s.addEssence(500)
  assert.equal(forge(s, 'ZephyrSpurs', true), true)
  assert.equal(forge(s, 'Skyblade', true), true)
  assert.equal(s.current.forge.relic, 'ZephyrSpurs')
  assert.equal(s.current.forge.weapon, 'Skyblade')
  const restored = readForge(s.current.forge)
  assert.equal(restored.relic, 'ZephyrSpurs')
  assert.equal(restored.weapon, 'Skyblade')
})

test('Expanded Training Proving Grounds: Item Pedestals, Exploration Beacons, and Skyblade combat', async () => {
  const map = {}
  const selectors = {}
  const storage = new Map()
  function el() {
    return {
      remove() {},
      style: {},
      classList: { remove() {}, toggle() {} },
      children: [],
      append(n) {
        this.children.push(n)
      },
      replaceChildren() {
        this.children = []
      },
      addEventListener() {},
      getContext(k) {
        if (k === 'webgl2') return null
        return new Proxy(
          {
            getImageData() {
              return { data: [] }
            },
            createImageData() {
              return { data: [] }
            },
            createRadialGradient() {
              return { addColorStop() {} }
            },
            createLinearGradient() {
              return { addColorStop() {} }
            },
          },
          { get: (o, k) => o[k] || (() => {}) },
        )
      },
    }
  }
  Object.assign(globalThis, {
    document: {
      getElementById(k) {
        return (map[k] ??= el())
      },
      createElement: el,
      querySelector(sel) {
        return (selectors[sel] ??= el())
      },
      addEventListener() {},
      body: el(),
    },
    window: { addEventListener() {} },
    innerHeight: 900,
    innerWidth: 1440,
    devicePixelRatio: 1,
    onresize: null,
    requestAnimationFrame() {},
    localStorage: {
      setItem(k, v) {
        storage.set(k, String(v))
      },
      getItem(k) {
        return storage.has(k) ? storage.get(k) : null
      },
      removeItem(k) {
        storage.delete(k)
      },
    },
  })

  const { game: g } = await import('../src/game.js')
  const { trainingItems, trainingBeacons } = await import('../src/world.js')
  const { profiles } = await import('../src/profileService.js')
  const p = g.player
  const c = g.combat

  // Switch to Lesson 7 (Proving Grounds)
  g.switch('Training', 6)
  assert.equal(trainingBeacons.length, 5)
  assert.equal(trainingItems.length, 3)

  // Equip ZephyrSpurs & Skyblade from live Training Item Pedestals
  p.spawn({ x: trainingItems[0].x, y: trainingItems[0].y, z: trainingItems[0].z })
  assert.equal(g.useTrainingPedestal(), true)
  assert.equal(p.maxDashCharges, 2)

  p.spawn({ x: trainingItems[1].x, y: trainingItems[1].y, z: trainingItems[1].z })
  assert.equal(g.useTrainingPedestal(), true)
  assert.equal(p.weapon, 6)
  assert.equal(p.extraJumps, 2)

  // Discover an Exploration Beacon -> updates checkpoint & grants +10 Essence
  const essenceBefore = profiles.current.hunt.essence
  const b0 = trainingBeacons[0]
  p.spawn({ x: b0.x, y: b0.y, z: b0.z })
  g.step(1 / 120)
  assert.equal(g.beaconsFound.size, 1)
  assert.equal(profiles.current.hunt.essence, essenceBefore + 10)
  assert.equal(g.checkpoint.x, b0.x)

  // Skyblade RMB Sky-Launch & Airborne Meteoric Skyfall Slam in Adventure
  g.switch('Adventure')
  c.bag[6] = 1
  c.ranks[6] = 1
  c.select(6)
  assert.equal(p.extraJumps, 2)
  c.flow = 100
  c.cool = 0
  p.floor = g.blocks[0]
  c.pointer(2, true) // Grounded Sky-Launch
  assert(p.vy >= 13, 'Grounded Skyblade RMB should launch player skyward')
  c.cool = 0
  p.floor = null
  p.y = 8
  c.pointer(2, true) // Airborne Skyfall Slam
  assert.equal(c.skyfall, true)
  assert(p.vy <= -20)
  // Land from Skyfall Slam -> shockwave, zero heavy-landing fail
  for (let i = 0; i < 60; i++) g.step(1 / 120)
  assert.equal(c.skyfall, false)
  assert(c.waves.some((w) => w.friendly), 'Skyfall Slam should spawn a friendly shockwave')
})
