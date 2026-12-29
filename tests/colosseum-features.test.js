import assert from 'node:assert/strict'
import { test } from 'node:test'
import { encodeCourseHash, decodeCourseHash } from '../src/course.js'
import { SettingsService } from '../src/settings.js'
import { Player } from '../src/physics.js'

function installDomStub() {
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
    requestAnimationFrame(fn) {
      globalThis.__frameFn = fn
    },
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
  return { map, storage }
}

test('settings persist and apply sensitivity, invertY, FOV, and shadows', () => {
  installDomStub()
  const s = new SettingsService()
  s.set('sensitivity', 2)
  s.set('invertY', true)
  s.set('fov', 80)
  s.set('shadows', false)

  const reloaded = new SettingsService()
  assert.equal(reloaded.data.sensitivity, 2)
  assert.equal(reloaded.data.invertY, true)
  assert.equal(reloaded.data.fov, 80)
  assert.equal(reloaded.data.shadows, false)

  const p = new Player(() => {})
  const sun = { castShadow: true }
  const r = { shadowMap: { enabled: true } }
  reloaded.apply({ player: p }, sun, r)
  assert.equal(sun.castShadow, false)
  assert.equal(r.shadowMap.enabled, false)
  assert.equal(p.baseFov, 80)

  const pitchBefore = p.pitch
  p.look(100, 100)
  assert(p.pitch < pitchBefore, 'invertY should reverse vertical pitch direction')
  assert(Math.abs(p.yaw + 100 * 0.0025 * 2) < 1e-6)
})

test('shareable course hashes encode, decode, and reject invalid payloads', () => {
  const sample = JSON.stringify({
    version: 1,
    pieces: [
      [9, 0, 0, -3, 0],
      [2, 4, 0, -5, 1],
      [9, 0, 0, -10, 0],
    ],
  })
  const hash = encodeCourseHash(sample)
  assert(hash.startsWith('#course='))
  const decoded = decodeCourseHash(hash)
  assert.ok(decoded)
  assert.equal(JSON.parse(decoded).pieces.length, 3)
  assert.equal(decodeCourseHash('#course=not_valid_base64!!!'), null)
  assert.equal(decodeCourseHash(''), null)
})

test('Creative undo/redo, speedrun ghosts, Buckler parry/reflect, 3-hit combos, Wave 5 boss, Blink clamp, and PVP snapshot', async () => {
  const { map, storage } = installDomStub()
  const { game: g } = await import('../src/game.js')
  const { renderView } = await import('../src/animation.js')
  const p = g.player
  const c = g.combat

  // 1. Creative undo / redo + draft autosave
  g.switch('Creative')
  g.builder.load('{"version":1,"pieces":[]}')
  g.select(2)
  g.step(1 / 120)
  renderView(p, 0.016, 1, false, g.blocks)
  g.hud(0.016)
  g.edit(true)
  assert.equal(g.builder.pieces.length, 1)
  assert.equal(g.builder.dirty, true)
  assert.ok(storage.get('kinetic.draft.v1'))
  g.undoRedo(false)
  assert.equal(g.builder.pieces.length, 0)
  g.undoRedo(true)
  assert.equal(g.builder.pieces.length, 1)
  g.builder.save('UndoTest')
  assert.equal(g.builder.dirty, false)
  assert.equal(storage.has('kinetic.draft.v1'), false)

  // 2. Speedrun Ghost recording, playback, and split delta
  g.switch('Play')
  for (let i = 0; i < 60; i++) {
    p.vz = -6
    g.step(1 / 120)
  }
  g.ghost.checkpoint(0, 1.5)
  g.ghost.finish(5.0, true)
  g.switch('Play')
  assert.ok(g.ghost.playback, 'PB ghost should load for replay')
  const fasterDelta = g.ghost.checkpoint(0, 1.2)
  assert(fasterDelta < 0, 'Faster checkpoint split should produce negative delta')
  assert.equal(g.ghost.formatDelta(fasterDelta), '-0.30s')
  g.ghost.updatePlayback(0.2, 0.016)
  assert.equal(g.ghost.mesh.root.visible, true)

  // 3. Colosseum Buckler Perfect Parry (melee stun + riposte + 0 damage)
  g.switch('Adventure')
  g.step(1 / 120)
  const foe = c.enemies[0]
  c.invuln = 0
  c.hp = 100
  c.flow = 50
  assert.equal(c.parry(), true)
  const res = c.hurt(25, { x: 0, z: 1 }, foe)
  assert.equal(res, 'parry')
  assert.equal(c.hp, 100, 'Perfect parry should negate all damage')
  assert(foe.stun >= 1.5, 'Perfect parry should stagger the melee attacker')
  assert(c.crit > 2, 'Perfect parry should grant Riposte guaranteed crit')
  assert.equal(c.flow, 75, 'Perfect parry should restore +25 Flow')

  // 4. Buckler Perfect Parry reflects enemy Sentinel projectiles!
  c.parryCool = 0
  c.guardTime = 0
  c.invuln = 0
  assert.equal(c.parry(), true)
  c.shots.length = 0
  const { T } = await import('../src/world.js')
  c.projectile({
    position: new T.Vector3(p.x, p.y + 1.0, p.z - 0.2),
    velocity: new T.Vector3(0, 0, 8),
    gravity: 0,
    enemy: true,
  })
  c.step(1 / 120)
  assert.equal(c.shots.length, 1)
  assert.equal(c.shots[0].enemy, false, 'Parried orb should become a player projectile')
  assert(c.shots[0].velocity.z < 0, 'Parried orb should reverse direction back toward sender')

  // 5. Gladius 3-hit combo progression (step 0 -> 1 -> 2 finisher)
  g.switch('Adventure')
  c.bag[4] = 1
  c.ranks[4] = 1
  c.select(4)
  c.cool = 0
  c.pointer(0, true)
  assert.equal(p.attack.step, 0)
  assert.equal(p.attack.finisher, false)
  p.attack = null
  c.pointer(0, true)
  assert.equal(p.attack.step, 1)
  p.attack = null
  c.pointer(0, true)
  assert.equal(p.attack.step, 2)
  assert.equal(p.attack.finisher, true)

  // 6. Blink Blade clamps safely inside arena perimeter instead of blinking into the void
  p.spawn({ x: 16.5, y: 0, z: -6, yaw: -Math.PI / 2 }) // facing +X cliff edge
  c.flow = 100
  c.cool = 0
  p.attack = null
  c.pointer(2, true)
  assert(p.x <= 17.55, 'Blink Blade must stop inside the Colosseum perimeter')

  // 7. Wave 5 spawns the Imperator Champion Boss + boss bar + Legendary drop
  g.switch('Adventure')
  c.wave = 4
  c.enemies.length = 0
  c.nextWave()
  assert.equal(c.wave, 5)
  const boss = c.enemies.find((e) => e.boss)
  assert.ok(boss, 'Wave 5 must spawn an Imperator Champion boss')
  c.hud()
  assert.equal(map.bossBar.hidden, false)

  // 8. PVP-ready serializable combat snapshot
  const snap = c.snapshot()
  assert.equal(typeof JSON.stringify(snap), 'string')
  assert.equal(snap.wave, 5)
  assert.ok('guarding' in snap && 'weapon' in snap && 'hp' in snap)

  // 9. Golem respects full body radius against Colosseum plinths (no shoulder/wall phasing)
  const { enemyRadius, enemyHitboxes, terrain } = await import('../src/combatSystem.js')
  g.switch('Adventure')
  c.nextWave() // Wave 2 includes Golem
  const golem = c.enemies.find((e) => e.type === 'Golem')
  assert.ok(golem)
  golem.root.position.set(2.5, 0, -2)
  golem.cool = 10
  p.spawn({ x: 6, y: 1.3, z: -2 }) // player stands on y=1.3 plinth at x=[4.5, 7.5]
  for (let i = 0; i < 150; i++) c.enemy(golem, 1 / 120)
  const plinth = terrain.find((b) => b.x === 6 && b.z === -2)
  const gRad = enemyRadius(golem)
  assert(
    golem.root.position.x <= plinth.x - plinth.w / 2 - gRad + 0.02,
    `Golem phased into plinth wall (x=${golem.root.position.x.toFixed(2)}, max=${(plinth.x - plinth.w / 2 - gRad).toFixed(2)})`,
  )

  // 10. Anatomical multi-part hitboxes distinguish headshot vs leg shot
  const boxes = enemyHitboxes(golem)
  const headBox = boxes.find((b) => b.zone === 'head')
  const legBox = boxes.find((b) => b.zone === 'legs')
  assert(headBox && legBox && headBox.center.y > legBox.center.y)
  c.shots.length = 0
  golem.hp = golem.max = 500
  c.projectile({
    position: legBox.center.clone().add(new T.Vector3(0, 0, 0.25)),
    velocity: new T.Vector3(0, 0, -24),
    gravity: 0,
    damage: 40,
    chance: 0,
  })
  c.step(1 / 120)
  assert(golem.slow > 1, 'Leg hit should hamstring/slow the enemy')

  // 11. Expanded Hub has 90+ validated anchors & default FOV is 80
  const { anchors } = await import('../src/plaza.js')
  assert(anchors.length >= 90, `Expected >=90 expanded Hub anchors, got ${anchors.length}`)
  const freshSettings = new SettingsService()
  assert.equal(freshSettings.data.fov, 80)

  // 12. Welcome popup stays stable across animation frames and dismisses cleanly on click
  const prevLoc = globalThis.location
  globalThis.location = { hash: '' }
  try {
    g.menu('welcome')
    assert.equal(g.paused, true)
    assert.equal(map.overlay.hidden, false)
    const panelChildren = document.querySelector('article').children
    assert(panelChildren.length > 0)
    const enterBtn = panelChildren.find((n) => n.textContent === 'Enter Central Hub')
    assert.ok(enterBtn, 'Welcome panel should render Enter Central Hub button')
    // Running real animation frame while welcome is open must NOT rebuild the panel
    assert.equal(typeof globalThis.__frameFn, 'function')
    globalThis.__frameFn(performance.now())
    assert.strictEqual(
      document.querySelector('article').children.find((n) => n.textContent === 'Enter Central Hub'),
      enterBtn,
      'Welcome button DOM node must persist across frames so clicks register',
    )
    enterBtn.onclick()
    assert.equal(g.paused, false, 'Clicking Enter Central Hub should unpause game')
    assert.equal(map.overlay.hidden, true, 'Clicking Enter Central Hub should hide overlay')
  } finally {
    globalThis.location = prevLoc
  }
})
