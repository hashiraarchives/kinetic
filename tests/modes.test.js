import assert from 'node:assert/strict'
import { test } from 'node:test'
// Exercise the production game modules with a DOM stub. No browser or GPU is required.
test('Hub, training, timed courses, creative editing, adventure and input routing', async () => {
  const map = {}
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
      querySelector: el,
      addEventListener() {},
      body: el(),
    },
    window: { addEventListener() {} },
    innerHeight: 900,
    innerWidth: 1440,
    devicePixelRatio: 1,
    onresize: null,
    requestAnimationFrame(fn) {
      globalThis.frameFn = fn
    },
    localStorage: {
      setItem(k, v) {
        this[k] = v
      },
      getItem(k) {
        return this[k]
      },
    },
  })
  const { game: g } = await import('../src/game.js')
  const { renderView } = await import('../src/animation.js')
  const { cam, school, scene, route } = await import('../src/world.js')

  const p = g.player,
    k = p.keys,
    b = g.builder

  function tick(n = 1) {
    for (let i = 0; i < n; i++) g.step(1 / 120)
    renderView(p, 0.01, 1, g.first, g.blocks)
    g.hud(0.01)
  }
  function until(fn, n = 320) {
    for (let i = 0; i < n && !fn(); i++) tick()
    if (!fn())
      console.log(
        'failed',
        p.x,
        p.y,
        p.z,
        p.action,
        map.notice.textContent,
        g.lesson,
      )
    assert(fn())
  }
  tick()
  assert.equal(g.mode, 'Hub')
  const { anchors, steps } = await import('../src/plaza.js')
  const { inside } = await import('../src/physics.js')
  assert(anchors.length >= 40)
  for (const [x, y, z] of anchors) {
    assert(g.blocks.some((b) => inside(b, x, z) && b.y === y))
    assert(
      !g.blocks.some(
        (b) =>
          inside(b, x, z, 0.19) &&
          b.y > y + 0.01 &&
          b.y - (b.h ?? 12) < y + 1.86,
      ),
    )
  }
  // Replay the Skyline route continuously. Each tuple is run-up ticks, sprint, flip.
  const launches = [
    [27, 0, 1],
    [19, 0, 1],
    [4, 0, 1],
    [18, 0, 1],
    [4, 0, 1],
    [11, 0, 1],
    [21, 1, 0],
    [4, 0, 1],
    [10, 1, 0],
    [3, 0, 1],
    [25, 0, 0],
    [4, 0, 1],
    [13, 1, 0],
    [10, 1, 0],
    [12, 1, 0],
  ]
  p.spawn(steps[0])
  tick()
  const race = g.rooftop.race
  assert(race.active)
  for (const [i, [run, sprint, flip]] of launches.entries()) {
    const target = steps[i + 1]
    p.yaw = Math.atan2(p.x - target.x, p.z - target.z)
    k.KeyW = true
    k.ShiftLeft = !!sprint
    for (let t = 0; t < 230; t++) {
      if (t === run || (flip && t === run + 38)) p.jump = 0.14
      g.step(1 / 120)
      if (t > run + 3 && p.floor) break
    }
    k.KeyW = k.ShiftLeft = false
    tick(25)
    assert(
      Math.hypot(p.x - target.x, p.z - target.z, p.y - target.y) < 0.25,
      'Skyline jump ' + (i + 1),
    )
    if (i === 2) {
      g.reset()
      tick()
      assert.equal(p.y, target.y)
    }
  }
  assert.equal(race.splits.length, 5)
  assert(!race.active)
  p.spawn(steps[0])
  tick()
  assert(race.active)
  p.spawn({ x: 0, y: 0, z: 2 })
  k.KeyW = true
  until(() => g.mode === 'Play')
  assert(!race.active)
  console.log('Portal passed')
  for (let n = 0; n < 5; n++) {
    g.switch('Training', n)
    tick()
    k.KeyW = true
    if (n === 0) k.ShiftLeft = k.KeyE = true
    if (n === 1) k.KeyE = true
    if (n === 2) {
      until(() => p.z < -13.45)
      p.jump = 0.14
      tick(4)
      k.KeyC = true
    }
    if (n === 3) {
      until(() => p.z < -21.88)
      p.jump = 0.14
      k.KeyE = true
      until(() => p.action === 'Hanging')
      k.KeyD = true
      tick(30)
      assert(p.x > 0.1)
      p.jump = 0.14
    }
    if (n === 4) {
      k.KeyW = false
      p.trick('KeyC')
      for (let j = 0; j < 245; j++) {
        k.KeyD = p.lean < -0.06
        k.KeyA = p.lean > 0.06
        tick()
      }
      k.KeyD = k.KeyA = false
      assert(g.balanced)
      p.trick('KeyC')
      k.rmb = true
      p.jump = 0.14
    }
    until(() => g.done)
    console.log('lesson', n + 1, 'passed')
  }
  g.switch('Play')
  tick()
  for (let i = 0; i < 5; i++) {
    let target = route[i],
      d = Math.hypot(target.x - p.x, target.z - p.z)
    p.yaw = Math.atan2(p.x - target.x, p.z - target.z)
    k.KeyW = k.ShiftLeft = true
    tick(Math.round(((d - 5.1) / 7.8) * 120 + 15))
    p.jump = 0.14
    until(() => g.next === i + 1)
    g.reset()
    tick()
  }
  assert(g.done)
  console.log('Summit passed')
  g.paused = false
  g.switch('Creative')
  tick()
  for (let i = 2; i <= 9; i++) {
    g.select(i)
    tick()
    assert(b.candidate)
    b.rotate()
    tick()
    assert(b.candidate)
  }
  g.select(2)
  g.edit(true)
  tick()
  assert.equal(b.pieces.length, 1)
  g.edit(false)
  assert.equal(b.pieces.length, 0)
  b.load(
    JSON.stringify({
      version: 1,
      pieces: [
        [9, 0, 0, -2, 0],
        [8, 0, 0, -6, 0],
        [9, 0, 0, -10, 0],
        [2, -4, 0, 2, 0],
        [3, 6, 0, 3, 1],
        [4, 3, 0, 3, 0],
        [5, 0, 0, 3, 0],
        [6, 9, 0, 3, 2],
        [7, 14, 0, 3, 1],
      ],
    }),
  )
  const str = b.serialize()
  b.save()
  b.pieces = []
  b.load()
  assert.equal(b.serialize(), str)
  for (const bad of [
    'null',
    '{}',
    '{"version":1,"pieces":[[2,0,0,0,0]]}',
    '{"version":1,"pieces":[[2,4,0,0,0],[2,4,0,0,0]]}',
  ])
    assert.throws(() => b.load(bad))
  assert.equal(str, b.serialize())
  g.switch('Play', 0, true)
  tick()
  k.KeyW = true
  until(() => g.checkpoint.kind === 8)
  g.reset()
  tick()
  k.KeyW = true
  until(() => g.done)
  console.log('Custom course passed')
  g.paused = false
  g.switch('Creative')
  tick()
  p.toggleFlight()
  k.Space = true
  tick(120)
  assert(p.y > 6)
  k.Space = false
  g.select(1)
  assert(!p.flight)
  k.KeyC = true
  until(() => p.action === 'Roll')
  g.reset()
  b.load('{"version":1,"pieces":[[7,0,0,-5,0],[6,3,0,-5,1],[2,-5,0,-5,0]]}')
  g.switch('Creative')
  p.spawn({ x: 0, y: 8, z: -5 })
  until(() => p.floor)
  assert(p.floor.kind === 7)
  p.spawn({ x: -5, y: 2, z: -5.8 })
  tick()
  k.KeyE = true
  tick()
  assert(p.action === 'Hanging')
  k.KeyC = true
  tick()
  assert(!p.action)
  g.reset()
  p.spawn({ x: 2.47, y: 0, z: -3.1 })
  tick()
  k.KeyW = k.KeyE = k.ShiftLeft = true
  p.jump = 0.14
  until(() => p.action === 'Wall run')
  p.jump = 0.14
  tick()
  assert(p.vx < -3 && p.vy > 4)
  console.log('Flight, roll, landing mat, drop, wall run and kick passed')
  g.switch('Hub')
  tick()
  for (let [mode, x] of [
    ['Creative', 4.8],
    ['Training', -4.8],
    ['Adventure', 9.55],
  ]) {
    p.spawn({ x, y: 0, z: -8 })
    k.KeyW = true
    until(() => g.mode === mode)
    g.switch('Hub')
  }
  p.spawn({ x: -9.55, y: 0, z: -8 })
  k.KeyW = true
  until(() => g.page === 'wardrobe')
  g.paused = false
  g.switch('Hub')
  const { bind } = await import('../src/input.js')
  const handlers = {}
  document.addEventListener = window.addEventListener = (k, f) =>
    (handlers[k] = f)
  const canvas = {
    addEventListener: document.addEventListener,
    requestPointerLock() {
      document.pointerLockElement = canvas
      handlers.pointerlockchange()
    },
  }
  document.exitPointerLock = () => {
    document.pointerLockElement = null
    handlers.pointerlockchange()
  }
  g.input = bind(canvas, g)
  const press = (code) => {
    handlers.keydown({ target: canvas, code, preventDefault() {} })
    handlers.keyup({ code })
  }
  g.switch('Creative')
  canvas.onmousedown({ button: 0 })
  assert(document.pointerLockElement === canvas)
  for (const mode of ['Creative', 'Adventure']) {
    for (let slot = 1; slot <= (mode === 'Creative' ? 9 : 5); slot++) {
      g.switch(mode)
      press('Digit' + slot)
      press('KeyD')
      press('KeyD')
      assert(p.dashCooldown > 1)
    }
  }
  g.switch('Creative')
  press('KeyV')
  assert(g.first)
  press('Digit3')
  press('KeyQ')
  assert.equal(b.slot, 3)
  handlers.wheel({ preventDefault() {}, deltaY: -1 })
  assert.equal(b.slot, 2)
  press('Space')
  press('Space')
  assert(p.flight)
  press('Digit1')
  assert(!p.flight)
  tick()
  canvas.onmousedown({ button: 2 })
  press('KeyC')
  assert.equal(p.action, 'Handstand')
  press('KeyC')
  assert(!p.action)
  press('Space')
  tick(3)
  assert.equal(p.action, 'Backflip')
  press('KeyM')
  assert(g.paused && !document.pointerLockElement)
  console.log('Input routing passed')
  g.paused = false
  g.switch('Adventure')
  canvas.requestPointerLock()
  const c = g.combat
  tick()
  assert.equal(c.enemies.length, 3)
  press('KeyE')
  assert.equal(c.slot, 2)
  canvas.onmousedown({ button: 0 })
  tick(110)
  assert(c.charge > 0.99)
  p.vx = 4
  p.vy = 3
  let fired = c.aim()
  p.vx = p.vy = 0
  const still = c.aim()
  assert.equal(fired.velocity.x - still.velocity.x, 4)
  assert.equal(fired.velocity.y - still.velocity.y, 3)
  handlers.mouseup({ button: 0 })
  assert.equal(c.shots.length, 1)
  assert.equal(c.bag[2], 19)
  p.x = 2.9
  press('KeyE')
  assert.equal(c.slot, 3)
  tick(40)
  canvas.onmousedown({ button: 2 })
  tick(40)
  handlers.mouseup({ button: 2 })
  assert.equal(c.bag[3], 1)
  p.x = -6
  p.z = -2
  p.y = 1.3
  press('KeyE')
  assert.equal(c.defense, 9)
  p.x = 12
  p.z = -9.5
  p.y = 4.7
  press('KeyE')
  assert.equal(c.defense, 18)
  assert.equal(p.weight, 1)
  for (let e of c.enemies) c.strike(e, 500, fired.velocity, 1)
  tick(365)
  assert.equal(c.wave, 2)
  assert(c.enemies.some((e) => e.type === 'Golem'))
  console.log('Adventure, pickups, weapons, armor and wave passed')
  const { profiles } = await import('../src/profileService.js')
  const { forge, radius } = await import('../src/rpgLoot.js')
  g.switch('Hub')
  p.x = 19
  p.z = 1
  tick()
  press('KeyE')
  assert.equal(g.page, 'forge')
  assert(!document.pointerLockElement)
  profiles.addEssence(300)
  forge(profiles, 'Blade', true)
  forge(profiles, 'Shadowstalker', true)
  g.resume()
  g.switch('Adventure')
  tick()
  assert.equal(c.slot, 4)
  assert.equal(p.set, 'Shadowstalker')
  assert(g.controls.hidden)
  press('KeyB')
  assert(!g.controls.hidden)
  c.pointer(2, true)
  assert.equal(p.z, -6)
  assert.equal(p.surge, 2)
  assert.equal(c.flow, 65)
  g.event('dash')
  assert.equal(c.flow, 75)
  assert.equal(c.crit, 3)
  g.event('Wall run')
  assert.equal(c.flow, 91)
  tick(54)
  const target = c.enemies[0]
  target.root.position.set(0, 0, p.z - 2)
  target.hp = target.max = 100
  c.pointer(0, true)
  tick(13)
  assert.equal(target.hp, 100)
  tick()
  assert.equal(target.hp, 33)
  assert.equal(c.crit, 0)
  assert.equal(c.freeze, 0.045)
  assert.match(c.popups[0].label.textContent, /Crit/)
  assert.equal(target.flash, 0.1)
  assert(c.fx.length >= 8)
  const age = p.attack.age
  tick(5)
  assert.equal(p.attack.age, age)
  tick(16)
  assert.equal(p.attack.phase, 'recovery')
  assert(target.flash <= 0)
  assert(target.body.position.y > 0)
  const balance = profiles.current.hunt.essence
  c.strike(target, 500, fired.velocity, 3, 0)
  tick(10)
  assert(target.root.rotation.x < 0)
  assert(profiles.current.hunt.essence > balance)
  tick(40)
  assert(!target.root.parent)
  assert(c.fx.length > 12)
  g.switch('Adventure')
  tick()
  c.collect()
  c.pointer(2, true)
  assert.equal(c.shots.length, 3)
  assert.equal(c.flow, 70)
  assert(c.shots[0].velocity.x !== c.shots[2].velocity.x)
  tick(50)
  p.floor = null
  c.pointer(2, true)
  assert.equal(c.shots.at(-1).chance, 0.55)
  c.flow = 0
  c.cool = 0
  c.pointer(2, true)
  assert.equal(c.flow, 0)
  g.switch('Adventure')
  tick()
  p.x = 2.9
  c.collect()
  c.pointer(2, true)
  tick(40)
  c.pointer(2, false)
  assert(c.shots[0].spear)
  assert.equal(c.flow, 75)
  tick(290)
  assert.equal(c.bag[3], 2)
  forge(profiles, 'Vanguard', true)
  g.switch('Adventure')
  tick()
  const [a, boss, sentry] = c.enemies
  a.root.position.set(0, 0, -2)
  a.cool = sentry.cool = 0
  tick(25)
  assert(a.body.scale.y < 1)
  assert(sentry.charge.visible)
  const scale = sentry.charge.scale.x
  tick(28)
  assert.equal(a.attack.phase, 'strike')
  assert(sentry.charge.scale.x < scale)
  tick(65)
  assert(c.shots.some((s) => s.enemy))
  p.y = 6
  p.vy = -14
  p.floor = null
  k.KeyC = true
  tick(45)
  k.KeyC = false
  assert(c.waves.some((w) => w.friendly))
  boss.root.position.set(0, 0, -2)
  tick(34)
  assert(boss.stun > 0)
  g.switch('Adventure')
  c.nextWave()
  const heavy = c.enemies.find((e) => e.type === 'Golem')
  heavy.root.position.set(0, 0, -4)
  heavy.cool = 0
  tick(127)
  assert.equal(heavy.tell.scale.x, radius)
  assert(heavy.arms[0].rotation.x < -2)
  tick(19)
  assert(c.waves.some((w) => !w.friendly))
  g.switch('Hub')
  assert(!p.set)
  assert(!c.shots.length)
  g.switch('Play')
  k.KeyW = true
  tick(4)
  assert(g.controls.hidden)
  press('KeyB')
  assert(!g.controls.hidden)
  console.log(
    'Armory, equipment, crit timing, telegraphs, Flow, shockwaves and HUD passed',
  )
  g.switch('Hub')
  g.menu('events')
  const render = globalThis.frameFn
  globalThis.frameFn = null
  render(performance.now())
  assert(globalThis.frameFn, 'preview keeps the animation loop alive')
  g.resume()
  tick()
  g.menu('wardrobe')
  g.menu('profile')
  g.menu('login')
  console.log('Wardrobe and profile menus passed')
})
