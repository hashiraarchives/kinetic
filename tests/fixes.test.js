import assert from 'node:assert/strict'
import { test } from 'node:test'

function installDomStub() {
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
    requestAnimationFrame() {},
    localStorage: {
      setItem(k, v) {
        this[k] = v
      },
      getItem(k) {
        return this[k]
      },
    },
  })
  return map
}

test('high-impact bug fixes: pointer lock recovery, combat aim/ammo/tonic/armor, void fall, stalker verticality, and creative batching', async () => {
  installDomStub()
  const { game: g } = await import('../src/game.js')
  const { bind } = await import('../src/input.js')
  const { renderView } = await import('../src/animation.js')
  const { profiles } = await import('../src/profileService.js')
  const { forge } = await import('../src/rpgLoot.js')

  const p = g.player
  const c = g.combat

  // 1. Transient pointer lock rejection should not permanently block mouse capture.
  const handlers = {}
  document.addEventListener = window.addEventListener = (k, f) =>
    (handlers[k] = f)
  let rejectNext = true
  const canvas = {
    addEventListener: document.addEventListener,
    requestPointerLock() {
      if (rejectNext) {
        rejectNext = false
        return Promise.reject(new Error('SecurityError'))
      }
      document.pointerLockElement = canvas
      handlers.pointerlockchange()
      return Promise.resolve()
    },
  }
  document.exitPointerLock = () => {
    document.pointerLockElement = null
    handlers.pointerlockchange()
  }
  g.input = bind(canvas, g)
  g.paused = false
  canvas.onmousedown({ button: 0 })
  await Promise.resolve()
  assert.equal(document.pointerLockElement, undefined)
  // Next click should succeed instead of being permanently stuck in fallback mode.
  canvas.onmousedown({ button: 0 })
  assert.equal(document.pointerLockElement, canvas)

  // 2. Bow RMB fan shot consumes arrows instead of giving infinite ammo.
  g.switch('Adventure')
  g.step(1 / 120)
  c.collect() // picks up Bow (20 arrows)
  assert.equal(c.slot, 2)
  assert.equal(c.bag[2], 20)
  c.pointer(2, true)
  assert.equal(c.shots.length, 3)
  assert.equal(c.bag[2], 17)

  // 3. Tonic is not wasted when already at 100 HP.
  c.bag[5] = 2
  c.select(5)
  c.hp = 100
  c.cool = 0
  c.pointer(0, true)
  assert.equal(c.bag[5], 2)
  c.hp = 60
  c.pointer(0, true)
  assert.equal(c.bag[5], 1)
  assert.equal(c.hp, 100)

  // 4. Picking up a lower-rank armor piece of the same set preserves higher forged rank.
  profiles.addEssence(400)
  forge(profiles, 'Vanguard', true)
  forge(profiles, 'Vanguard', true) // Rank 2 Vanguard
  g.switch('Adventure')
  g.step(1 / 120)
  assert.equal(c.quality.Helmet, 2)
  // Move onto ground Common Vanguard Helmet at (12, 4.7, -9.5)
  p.x = 12
  p.y = 4.7
  p.z = -9.5
  assert.equal(c.collect(), true)
  assert.equal(c.p.armor.Helmet, 'Vanguard')
  assert.equal(c.quality.Helmet, 2)

  // 5. Third-person aim ignores enemies standing behind the player (between camera and player).
  g.switch('Adventure')
  p.spawn({ x: 0, y: 0, z: 0, yaw: 0 })
  renderView(p, 0.016, 1, false, g.blocks)
  const behindEnemy = c.enemies[0]
  behindEnemy.root.position.set(0, 0, 2.2) // Between camera (z ~ 4.55) and player (z = 0)
  c.enemies = [behindEnemy]
  c.select(2)
  c.bag[2] = 10
  const shot = c.aim()
  assert(
    shot.velocity.z < 0,
    'Arrow must fire forward (-Z), not backward (+Z) toward enemy behind player',
  )

  // 6. Stalker can hop onto adjacent elevated plinths when pursuing a higher player.
  g.switch('Adventure')
  const stalker = c.enemies.find((e) => e.type === 'Stalker')
  stalker.root.position.set(4.35, 0, -2)
  stalker.cool = 10
  stalker.hop = 0
  p.spawn({ x: 6, y: 1.3, z: -2 })
  for (let i = 0; i < 60; i++) c.enemy(stalker, 1 / 120)
  assert(
    stalker.root.position.y >= 1.2,
    'Stalker should climb up onto the y=1.3 plinth to chase the player',
  )

  // 7. Falling into the void in Adventure deals damage instead of giving a free reset.
  g.switch('Adventure')
  c.invuln = 0
  c.guard = 0
  const hpBefore = c.hp
  g.event('fail', 'Missed landing')
  assert(c.hp < hpBefore, 'Falling out of the arena should reduce HP')

  // 8. Creative rebuild batches repeated piece meshes into InstancedMeshes.
  g.switch('Creative')
  const b = g.builder
  b.load(
    JSON.stringify({
      version: 1,
      pieces: Array.from({ length: 12 }, (_, i) => [2, -10 + i * 2, 0, -4, 0]),
    }),
  )
  assert(
    b.objects.children.some((o) => o.isInstancedMesh),
    'Creative rebuild should instance repeated meshes',
  )
  assert(
    b.objects.children.length < 12,
    'Batched object count should be much smaller than piece count',
  )
})
