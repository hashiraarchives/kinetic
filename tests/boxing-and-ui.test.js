import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'

function installDomStub() {
  const map = {}
  const selectors = {}
  const storage = new Map()
  function el(tag = 'div') {
    const node = {
      tagName: String(tag).toUpperCase(),
      remove() {},
      focus() {},
      blur() {},
      scrollTop: 0,
      scrollHeight: 500,
      clientHeight: 200,
      style: {},
      classList: {
        set: new Set(),
        add(c) {
          this.set.add(c)
        },
        remove(c) {
          this.set.delete(c)
        },
        toggle(c, v) {
          if (v === undefined) {
            if (this.set.has(c)) this.set.delete(c)
            else this.set.add(c)
          } else if (v) this.set.add(c)
          else this.set.delete(c)
        },
      },
      children: [],
      append(...nodes) {
        this.children.push(...nodes)
      },
      replaceChildren(...nodes) {
        this.children = [...nodes]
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
    return node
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
      body: el('body'),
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
  return { map, selectors, storage }
}

test('4-hit Boxing combo (Jab, Cross, Hook, Uppercut), boxing kinematics, Adventure unarmed hits, and clean chat/auth UI', async () => {
  const { selectors } = installDomStub()
  const { game: g } = await import('../src/game.js')
  const { applyBoxingPose, boxingEnvelope, limbs, torso, hip } = await import(
    '../src/avatarRenderer.js'
  )
  const { net } = await import('../src/netService.js')

  // 1. Expression bar is removed from index.html
  const html = readFileSync(
    new URL('../src/index.html', import.meta.url),
    'utf8',
  )
  assert(!html.includes('chatEmotes'), 'Expression bar below chatbox should be removed')

  // 2. Auth popup renders Sign In / Create Account / Local PIN tabs + password toggle + inline status
  g.menu('login')
  const article = selectors['article']
  const walk = (n, out = []) => {
    out.push(n)
    for (const c of n.children || []) walk(c, out)
    return out
  }
  const nodes = walk(article)
  assert(nodes.some((n) => n.className === 'authTabs'))
  assert(nodes.some((n) => n.className === 'pwToggle'))
  assert(nodes.some((n) => n.className === 'authStatus'))

  // Toggle Show/Hide password cleanly works
  const pwToggle = nodes.find((n) => n.className === 'pwToggle')
  const pwWrap = nodes.find((n) => n.className === 'pwWrap')
  const pwInput = pwWrap.children.find((c) => c.tagName === 'INPUT')
  assert.equal(pwInput.type, 'password')
  pwToggle.onclick()
  assert.equal(pwInput.type, 'text')
  assert.equal(pwToggle.textContent, 'Hide')
  pwToggle.onclick()
  assert.equal(pwInput.type, 'password')
  g.resume()

  // 3. 4-hit Boxing combo cycles Jab -> Cross -> Hook -> Uppercut -> Jab
  g.switch('Hub')
  const seen = []
  for (let i = 0; i < 5; i++) {
    const move = g.punch()
    assert.ok(move, 'Expected punch #' + i + ' to trigger')
    seen.push(move.kind)
    assert(g.player.boxingStance > 1)
    // Advance until punch reaches strike & finishes
    let hitStrike = false
    for (let f = 0; f < 45; f++) {
      g.step(1 / 60)
      if (g.player.punch?.phase === 'strike') hitStrike = true
      if (!g.player.punch) break
    }
    assert(hitStrike, 'Punch ' + move.kind + ' should pass through strike phase')
  }
  assert.deepEqual(seen, ['jab', 'cross', 'hook', 'uppercut', 'jab'])

  // 4. Boxing kinematics produce crisp non-NaN anatomical poses for every move
  for (const kind of ['jab', 'cross', 'hook', 'uppercut']) {
    for (const phase of ['anticipation', 'strike', 'recovery']) {
      torso.rotation.set(0, 0, 0)
      hip.position.set(0, 0.9, 0)
      for (const l of limbs) {
        l.arm.rotation.set(0, 0, 0)
        l.fore.rotation.set(0, 0, 0)
      }
      const env = boxingEnvelope({ kind, phase, progress: 0.6 })
      assert(Number.isFinite(env.ext) && Number.isFinite(env.wind))
      applyBoxingPose(limbs, torso, hip, { kind, phase, progress: 0.6 }, 1, 1.2)
      assert(Number.isFinite(torso.rotation.y))
      assert(Number.isFinite(limbs[0].arm.rotation.x))
      assert(Number.isFinite(limbs[1].arm.rotation.x))
    }
  }
  // Verify Jab drives left arm straight out while Right Cross twists torso opposite way
  torso.rotation.set(0, 0, 0)
  applyBoxingPose(limbs, torso, hip, { kind: 'jab', phase: 'strike', progress: 0.6 }, 1, 0)
  const jabTorsoY = torso.rotation.y
  const jabLeftArmX = limbs[0].arm.rotation.x
  torso.rotation.set(0, 0, 0)
  applyBoxingPose(limbs, torso, hip, { kind: 'cross', phase: 'strike', progress: 0.6 }, 1, 0)
  const crossTorsoY = torso.rotation.y
  const crossRightArmX = limbs[1].arm.rotation.x
  assert(jabLeftArmX > 1.35, 'Left jab should extend lead arm forward')
  assert(crossRightArmX > 1.4, 'Right cross should extend rear arm forward')
  assert(jabTorsoY < 0 && crossTorsoY > 0, 'Jab and Cross should counter-rotate torso')

  // 5. Unarmed boxing punch hits enemies in Adventure Slot 1 (Hands)
  g.switch('Adventure')
  g.select(1)
  const foe = g.combat.enemies[0]
  assert.ok(foe)
  const hpBefore = foe.hp
  // Place player facing enemy at boxing range
  g.player.x = foe.root.position.x
  g.player.y = foe.root.position.y
  g.player.z = foe.root.position.z + 1.8
  g.player.yaw = 0
  g.player.pitch = 0
  g.punchCool = 0
  g.punch()
  for (let f = 0; f < 20; f++) g.step(1 / 60)
  assert(foe.hp < hpBefore, 'Unarmed boxing punch should damage Colosseum enemy in reach')

  // 6. Regression test: restoring a cloud profile with <15 remaining Hub eggs never crashes HUD/frame on reload!
  const { profiles } = await import('../src/profileService.js')
  g.switch('Hub')
  assert.equal(g.rooftop.eggs.filter((e) => e.root.visible).length, 15)
  profiles.applyCloudProfile(
    {
      name: 'Jor',
      outfit: { top: '#ff6125' },
      hunt: {
        ids: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        found: 2,
        total: 2,
        essence: 54,
        theme: 'Classic',
        title: '',
        trail: '',
      },
      forge: { armor: '', relic: 'ZephyrSpurs', levels: { ZephyrSpurs: 1 }, weapon: '' },
      stats: { best: 0, roof: 0, wave: 3, kills: 13, score: 2460, medals: 0, seconds: 95 },
      courses: [],
    },
    { id: 'test-uid', email: 'jor@example.com' },
  )
  // Even BEFORE applyActiveProfile(), hud() & step() must not throw on shrunk egg batch!
  assert.doesNotThrow(() => {
    g.step(1 / 60)
    g.hud(1 / 60)
  })
  // After applyActiveProfile(), exactly 13 eggs are visible and ZephyrSpurs relic is active
  g.applyActiveProfile()
  assert.equal(g.rooftop.eggs.filter((e) => e.root.visible).length, 13)
  assert.equal(g.player.maxDashCharges, 2)
  profiles.guest()

  net.disconnect(true)
})
