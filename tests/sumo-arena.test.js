import assert from 'node:assert/strict'
import { test } from 'node:test'

function installDomStub() {
  const map = {}
  const selectors = {}
  const storage = new Map()
  function el(tag = 'div') {
    return {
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

test('Deterministic procedural Sumo & TNT-Run arena layouts generate cleanly for all 5 templates in 1v1 and 1v1v1', async () => {
  installDomStub()
  const { ARENA_TEMPLATES, generateArenaLayout } = await import(
    '../src/sumoArena.js'
  )
  assert.equal(ARENA_TEMPLATES.length, 5)
  for (let i = 0; i < ARENA_TEMPLATES.length; i++) {
    for (const fmt of ['1v1', '1v1v1']) {
      const a = generateArenaLayout(424242, fmt, i, true)
      const b = generateArenaLayout(424242, fmt, i, true)
      assert.equal(a.spawns.length, fmt === '1v1v1' ? 3 : 2)
      assert.equal(a.tiles.length, b.tiles.length, 'Same seed must produce identical tile count')
      assert(a.tiles.some((t) => t.tnt), 'TNT-Run mode should produce crumbling TNT tiles')
      assert(a.solids.length >= 1, 'Arena should include solid parkour/trampoline anchors')
      const solidOnly = generateArenaLayout(424242, fmt, i, false)
      assert(solidOnly.tiles.every((t) => !t.tnt), 'Classic Sumo mode keeps tiles solid')
    }
  }
})

test('1v1 & 1v1v1 Sumo Arenas: TNT tile decay, Boxing knockback, Buckler parry, ring-out victory, net sync & /sumo warps', async () => {
  const { map } = installDomStub()
  const { game: g } = await import('../src/game.js')
  const { net } = await import('../src/netService.js')
  const { profiles } = await import('../src/profileService.js')

  // 1. Slash command /sumo 1v1v1 starts a 3-fighter arena with 2 athletic AI rivals
  g.chat.submit('/sumo 1v1v1', true)
  assert.equal(g.mode, 'Arena')
  assert.equal(g.arenaMode, true)
  assert.equal(g.sumo.format, '1v1v1')
  assert.equal(g.sumo.bots.length, 2)
  assert.equal(g.sumo.state, 'countdown')

  // Advance past countdown into FIGHT phase
  for (let i = 0; i < 180; i++) g.step(1 / 60)
  assert.equal(g.sumo.state, 'fight')

  // 2. TNT-Run crumbling tile lifecycle: ignite -> cracking -> gone (removed from blocks!)
  const tile = g.sumo.layout.tiles.find((t) => t.tnt && t.state === 'solid')
  assert.ok(tile, 'Expected an active TNT tile')
  const blocksBefore = g.blocks.length
  g.sumo.igniteTile(tile, false)
  assert.equal(tile.state, 'ignited')
  for (let i = 0; i < 30; i++) g.step(1 / 60)
  assert.equal(tile.state, 'cracking')
  for (let i = 0; i < 30; i++) g.step(1 / 60)
  assert.equal(tile.state, 'gone')
  assert(g.blocks.length < blocksBefore, 'Gone TNT tile must be removed from physics blocks')

  // 3. Multiplayer TNT tile sync works via net.receive('arena', ...)
  const syncTile = g.sumo.layout.tiles.find((t) => t.tnt && t.state === 'solid')
  if (syncTile) {
    net.receive('arena', {
      id: 'peer_rival',
      seq: 99,
      action: 'tile',
      seed: g.sumo.seed,
      tileId: syncTile.id,
    })
    assert.equal(syncTile.state, 'ignited')
  }

  // 4. Boxing punch in Arena launches rival with Sumo knockback & increases KB%
  const bot = g.sumo.bots[0]
  bot.alive = true
  bot.x = 0
  bot.y = 0
  bot.z = -1.6
  bot.vx = bot.vy = bot.vz = 0
  bot.kb = 0
  bot.guardTime = 0
  bot.dashCool = 2
  bot.parryCool = 2
  bot.invuln = 0
  bot.hitstun = 0.4
  g.player.x = 0
  g.player.y = 0
  g.player.z = 0
  g.player.yaw = 0
  g.player.pitch = 0
  g.punchCool = 0
  g.punch()
  for (let i = 0; i < 20; i++) g.step(1 / 60)
  assert(bot.kb > 0, 'Boxing punch should build rival Sumo KB%')
  assert(bot.vy > 0 || Math.hypot(bot.vx, bot.vz) > 1, 'Boxing punch should knock rival back')

  // 5. Buckler Parry in Arena negates incoming knockback and counter-shoves attacker!
  g.sumo.localKb = 0
  g.sumo.localParryCool = 0
  g.sumo.localGuardTime = 0
  assert.equal(g.sumo.parry(), true)
  const kbBotBefore = bot.kb
  g.sumo.receiveKnock(0, 1, 20, 5, 'cross', bot.name, bot)
  assert.equal(g.sumo.localKb, 0, 'Perfect Parry should negate incoming Sumo KB%')
  assert(bot.kb > kbBotBefore, 'Perfect Parry should counter-shove rival')

  // 6. Switching to 1v1 spawns 1 rival, and winning 2 rounds triggers Match Victory + Essence + arenaWins!
  const winsBefore = profiles.current.stats.arenaWins || 0
  const essenceBefore = profiles.current.hunt.essence
  g.startArena({ format: '1v1', templateIdx: 0, tntRun: true, seed: 777 })
  assert.equal(g.sumo.bots.length, 1)
  g.sumo.scores.set(net.id, 1) // Already 1 round win
  for (let i = 0; i < 180; i++) g.step(1 / 60)
  assert.equal(g.sumo.state, 'fight')
  // Ring-out the rival!
  g.sumo.bots[0].y = g.sumo.layout.voidY - 2
  g.step(1 / 60)
  assert.equal(g.sumo.state, 'match_over')
  assert.equal(g.page, 'arena_end')
  assert.equal(profiles.current.stats.arenaWins, winsBefore + 1)
  assert(profiles.current.hunt.essence >= essenceBefore + 25)

  // HUD and Arena Picker menu render cleanly
  g.sumo.hud()
  assert.equal(map.arenaHud.hidden, false)
  g.menu('arena')
  assert.equal(g.page, 'arena')
  g.resume()

  // 7. Real Players Only mode spawns 0 bots and waits cleanly until enough real players join!
  g.startArena({ format: '1v1', opponentMode: 'players', templateIdx: 0, seed: 888 })
  assert.equal(g.sumo.bots.length, 0, 'Real Players Only must not spawn AI bots')
  assert.equal(g.sumo.state, 'waiting', 'Should wait in lobby when fewer than 2 real players')
  // Simulate a real player joining the Arena room -> auto-starts countdown!
  net.receive('state', {
    id: 'peer_real_1',
    seq: 201,
    name: 'RealRival',
    mode: 'Arena',
    x: 0,
    y: 0,
    z: -4,
  })
  g.step(1 / 60)
  assert.equal(g.sumo.state, 'countdown', 'Match should auto-start once real rival joins Arena')
  assert.equal(g.sumo.bots.length, 0)

  // 8. Bots Only mode spawns AI even with peers present, supports Chill/Balanced/Pro, hitstun interrupts wind-up, and unstuck works!
  g.startArena({ format: '1v1', opponentMode: 'bots', botSkill: 'chill', templateIdx: 0, seed: 999 })
  assert.equal(g.sumo.bots.length, 1, 'Bots Only mode should spawn AI rival regardless of room peers')
  assert.equal(g.sumo.botSkill, 'chill')
  for (let i = 0; i < 180; i++) g.step(1 / 60)
  const b = g.sumo.bots[0]
  b.alive = true
  b.x = 0
  b.y = 0
  b.z = -1.5
  b.vx = b.vy = b.vz = 0
  b.punch = { kind: 'cross', phase: 'anticipation', age: 0.05, a: 0.16, s: 0.11, r: 0.2, dmg: 17, force: 4.7, hitDone: false }
  g.player.x = 0
  g.player.y = 0
  g.player.z = 0
  g.player.yaw = 0
  g.player.pitch = 0
  g.punchCool = 0
  assert.ok(g.punch(), 'Punch should trigger during fight')
  for (let i = 0; i < 6; i++) g.step(1 / 60)
  assert(b.stun > 0, 'Hitting a bot should apply hitstun')
  assert.equal(b.punch, null, 'Hitstun should interrupt bot anticipation wind-up')

  // Verify stuck detector triggers unstuck escape when bot is immobilized
  b.stun = 0
  b.floor = g.sumo.layout.solids[0]
  b.lastCheckX = b.x
  b.lastCheckZ = b.z
  b.stuckTimer = 0.4
  b.checkTimer = 0.24
  g.player.x = 6
  g.player.z = 6
  g.sumo.stepBot(b, 0.02)
  assert(b.unstuckTimer > 0, 'Stuck detector should activate unstuck escape maneuver')

  // Leaving Arena returns cleanly to Hub and hides Arena HUD
  g.switch('Hub')
  assert.equal(g.arenaMode, false)
  assert.equal(map.arenaHud.hidden, true)
  net.disconnect(true)
})
