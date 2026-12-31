import assert from 'node:assert/strict'
import { test } from 'node:test'

function installDomStub() {
  const map = {}
  function el(tag = 'div') {
    const node = {
      tagName: String(tag).toUpperCase(),
      style: {},
      className: '',
      textContent: '',
      value: '',
      hidden: false,
      disabled: false,
      classList: {
        _set: new Set(),
        add(c) {
          this._set.add(c)
        },
        remove(c) {
          this._set.delete(c)
        },
        toggle(c, on) {
          if (on === undefined) {
            if (this._set.has(c)) this._set.delete(c)
            else this._set.add(c)
          } else if (on) this._set.add(c)
          else this._set.delete(c)
        },
        contains(c) {
          return this._set.has(c)
        },
      },
      children: [],
      append(...ns) {
        this.children.push(...ns)
      },
      replaceChildren() {
        this.children = []
      },
      remove() {},
      focus() {},
      blur() {},
      addEventListener() {},
      getContext(k) {
        if (k === 'webgl2') return null
        return new Proxy(
          {
            getImageData: () => ({ data: [] }),
            createImageData: () => ({ data: [] }),
            createRadialGradient: () => ({ addColorStop() {} }),
            createLinearGradient: () => ({ addColorStop() {} }),
          },
          { get: (o, k) => o[k] || (() => {}) },
        )
      },
    }
    return node
  }
  const article = el('article')
  Object.assign(globalThis, {
    document: {
      getElementById(k) {
        return (map[k] ??= el())
      },
      createElement: el,
      querySelector(sel) {
        return sel === 'article' ? article : el()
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
      _d: {},
      setItem(k, v) {
        this._d[k] = String(v)
      },
      getItem(k) {
        return this._d[k] ?? null
      },
      removeItem(k) {
        delete this._d[k]
      },
    },
  })
  return { map, article }
}

test('6-level Play Campaign: obstacles, checkpoints, Star Shards, Medal tiers, Hub Perks, 3D Crown & persistence', async () => {
  const { map, article } = installDomStub()

  const { game: g } = await import('../src/game.js')
  const {
    PLAY_LEVELS,
    HUB_BONUSES,
    medalForTime,
    campaignSummary,
    trophyPedestal,
  } = await import('../src/playLevels.js')
  const { profiles } = await import('../src/profileService.js')
  const { net } = await import('../src/netService.js')
  const { renderView } = await import('../src/animation.js')

  const p = g.player
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) g.step(1 / 120)
    renderView(p, 0.01, 1, g.first, g.blocks)
    g.hud(0.01)
  }

  // 1. All 6 Play levels build cleanly with broad 3D layouts, 5-10 checkpoints, 3 Star Shards & zero Z-fighting!
  assert.equal(PLAY_LEVELS.length, 6)
  for (let i = 0; i < PLAY_LEVELS.length; i++) {
    g.switch('Play', i, false)
    const active = g.campaign.active
    assert(active, 'Level ' + i + ' active instance')
    assert(
      active.checkpoints.length >= (i === 0 ? 5 : 8),
      'Level ' + i + ' has >= ' + (i === 0 ? 5 : 8) + ' checkpoints (got ' + active.checkpoints.length + ')',
    )
    assert.equal(active.stars.length, 3, 'Level ' + i + ' has 3 Star Shards')
    assert(active.blocks.length >= 6, 'Level ' + i + ' blocks')
    if (i > 0) {
      const xs = active.blocks.map((b) => b.x)
      const ys = active.blocks.map((b) => b.y)
      const zs = active.blocks.map((b) => b.z)
      assert(
        Math.max(...xs) - Math.min(...xs) >= 35,
        'Level ' + i + ' spans broad X width (>= 35m)',
      )
      assert(
        Math.max(...zs) - Math.min(...zs) >= 45,
        'Level ' + i + ' spans deep Z extent (>= 45m)',
      )
      let pathLen = 0
      let prevPt = active.spawn
      for (const cp of active.checkpoints) {
        pathLen += Math.hypot(
          cp.block.x - prevPt.x,
          cp.block.y - prevPt.y,
          cp.block.z - prevPt.z,
        )
        prevPt = cp.block
      }
      assert(
        pathLen >= 135,
        'Level ' + i + ' winding checkpoint path >= 135m (got ' + pathLen.toFixed(1) + 'm)',
      )
      assert(
        Math.max(...ys) - Math.min(...ys) >= 10,
        'Level ' + i + ' has multi-tier elevation (>= 10m)',
      )
    }
    // Verify zero coplanar top-face Z-fighting on every slab/trim/pad in playRoot
    for (const c of active.crumbles) {
      const slabTop = c.mesh.position.y + c.h / 2
      const stripBot = c.strip.position.y - 0.011
      assert(stripBot > slabTop + 0.01, 'Crumble strip strictly above slab top')
    }
    for (const m of active.movers) {
      const slabTop = m.mesh.position.y + m.h / 2
      const trimTop = m.trim.position.y + 0.04
      assert(trimTop < slabTop - 0.02, 'Mover neon rim strictly below slab top')
    }
    assert.equal(g.mode, 'Play')
    assert.equal(g.playLevel, i)
    assert.equal(map.playHud.hidden, false)
    tick(2)
  }

  // Verify medal tier calculation
  const lvl0 = PLAY_LEVELS[0]
  assert.equal(medalForTime(lvl0, 7.5), 'ace')
  assert.equal(medalForTime(lvl0, 11.2), 'gold')
  assert.equal(medalForTime(lvl0, 15.0), 'silver')
  assert.equal(medalForTime(lvl0, 35.0), 'bronze')

  // 2. Dynamic Obstacles: Level 02 (Vault Alley) Speed Boost Strip + Star Shard collection
  g.switch('Play', 1, false)
  g.resume()
  const boost = g.campaign.active.boosts[0]
  assert(boost, 'Vault Alley has speed boost strip')
  p.spawn({ x: boost.x, y: boost.y, z: boost.z })
  tick(4)
  assert(p.speed >= 12, 'Speed boost surges velocity, got ' + p.speed)
  assert(p.surge > 0.5, 'Speed boost activates surge')
  // Move off the boost strip and verify surge decays cleanly to 0
  p.x = 0
  p.z = 1
  for (let i = 0; i < 180; i++) g.campaign.step(1 / 120, p)
  assert.equal(p.surge, 0, 'Speed boost surge decays cleanly to 0')

  const essBeforeStar = profiles.current.hunt.essence
  const st0 = g.campaign.active.stars[0]
  p.spawn({ x: st0.x, y: st0.y - 0.8, z: st0.z })
  g.campaign.step(1 / 120, p)
  assert.equal(st0.collected, true)
  assert.equal(g.campaign.starsHit[0], true)
  assert(profiles.current.hunt.essence >= essBeforeStar + 8, 'Star Shard awards Essence')

  // 3. Dynamic Obstacles: Level 03 (Neon Wall-Run Gorge) Moving Shuttle carries player
  g.switch('Play', 2, false)
  g.resume()
  const mover = g.campaign.active.movers[0]
  assert(mover, 'Wall-Run Gorge has moving shuttle platform')
  p.spawn({ x: mover.x, y: mover.y, z: mover.z })
  p.floor = mover
  const startX = p.x
  for (let i = 0; i < 30; i++) g.campaign.step(1 / 120, p)
  assert(Math.abs(p.x - startX) > 0.2, 'Moving shuttle carries standing player horizontally')

  // 4. Dynamic Obstacles: Level 04 (Crumble Skyway) Crumbling Tiles decay and restore on respawn
  g.switch('Play', 3, false)
  g.resume()
  const tile = g.campaign.active.crumbles[0]
  assert(tile, 'Crumble Skyway has crumbling tiles')
  assert.equal(tile.state, 'solid')
  p.spawn({ x: tile.x, y: tile.y, z: tile.z })
  p.floor = tile
  for (let i = 0; i < 100; i++) g.campaign.step(1 / 120, p)
  assert.equal(tile.state, 'gone', 'Stepped crumble tile decays to gone')
  assert(!g.blocks.includes(tile), 'Gone crumble tile removed from collidable blocks')
  g.reset()
  assert.equal(tile.state, 'solid', 'Respawn restores crumbled tiles')
  assert(g.blocks.includes(tile), 'Restored crumble tile back in collidable blocks')

  // 5. Dynamic Obstacles: Level 05 (Pendulum Spire) Sweeping Laser hits standing player, prone ducks under high beam
  g.switch('Play', 4, false)
  g.resume()
  const highLaser = g.campaign.active.lasers.find((l) => l.baseY > 5.5 && l.baseY < 6.5)
  assert(highLaser, 'Pendulum Spire has high crawl-under laser beam')
  // Stand right at high laser -> knocked back along laser sweep axis
  p.spawn({ x: highLaser.x, y: 4.8, z: highLaser.z })
  p.action = ''
  g.campaign.laserCool = 0
  g.campaign.step(1 / 120, p)
  assert(Math.hypot(p.vx, p.vz) > 3, 'Standing player knocked back by sweeping laser')
  // Lie prone beneath the same high laser -> safely passes underneath!
  p.spawn({ x: highLaser.x, y: 4.8, z: highLaser.z })
  p.action = 'Prone'
  p.vx = 0
  p.vz = 0
  g.campaign.laserCool = 0
  g.campaign.step(1 / 120, p)
  assert.equal(Math.hypot(p.vx, p.vz), 0, 'Prone player safely ducks under high laser beam')

  // 6. Checkpoints, Level Finish, Medals & Unlocking Hub Perks!
  g.switch('Play', 1, false)
  g.resume()
  // Collect all 3 stars on Level 02 -> reaches 3★ -> unlocks Hub Runner Stride!
  for (const st of g.campaign.active.stars) {
    p.spawn({ x: st.x, y: st.y - 0.8, z: st.z })
    g.campaign.step(1 / 120, p)
  }
  assert.equal(g.campaign.starsHit.filter(Boolean).length, 3)
  // Trigger all 5 checkpoints in order
  const cps = g.campaign.checkpoints
  g.time = 14.2 // Ace time on Vault Alley (<= 15.0)!
  for (let i = 0; i < cps.length; i++) {
    g.event('land', cps[i].block)
  }
  assert.equal(g.done, true)
  const fin = g.campaign.lastSummary
  assert(fin, 'Finish summary recorded')
  assert.equal(fin.medal, 'ace')
  assert.equal(fin.isFirstClear, true)
  assert.equal(fin.newlyUnlocked.length, 1)
  assert.equal(fin.newlyUnlocked[0].id, 'stride')
  assert.equal(g.page, 'finish')
  assert(article.children.length >= 3, 'Finish screen rendered cards & buttons')

  // Verify Hub Bonus #1 (3★ Hub Runner Stride) translates directly back into the Hub!
  g.switch('Hub')
  tick(1)
  assert.equal(p.speedMult, 1.15, 'Hub Runner Stride (+15%) active in Hub')
  assert.equal(p.extraJumps, 0, 'Hub Sky-Hop not yet unlocked at 3 stars')
  assert.equal(p.crown, false, 'Crown not yet unlocked at 3 stars')
  assert(map.objective.textContent.includes('⚡'), 'Hub HUD displays active Stride perk')

  // Verify standing near the 3D Hub Trophy Monument triggers E interaction -> opens courses campaign panel!
  p.spawn({ x: trophyPedestal.x, y: 0, z: trophyPedestal.z + 1.5 })
  tick(2)
  assert.equal(g.rooftop.near, 'Trophies')
  assert(map.cue.textContent.includes('Play Trophies & Hub Bonuses'))
  assert.equal(g.rooftop.use(), true)
  assert.equal(g.page, 'courses')
  assert(article.children.length >= 3, 'Play Campaign menu renders banner & 6 level cards')

  // 7. Unlock all 4 Hub Bonuses (14+ stars across levels) and verify Magnet, Sky-Hop & 3D Crown!
  const camp = campaignSummary(profiles.current).campaign
  for (let i = 0; i < 5; i++) {
    camp.levels[PLAY_LEVELS[i].id] = {
      best: PLAY_LEVELS[i].par.gold,
      medal: 'gold',
      stars: [true, true, true],
      flawless: true,
    }
  }
  profiles.update({ campaign: camp })
  const fullSum = campaignSummary(profiles.current)
  assert.equal(fullSum.totalStars, 15)
  assert.equal(fullSum.unlocked.length, HUB_BONUSES.length)
  assert.equal(fullSum.hasStride, true)
  assert.equal(fullSum.hasMagnet, true)
  assert.equal(fullSum.hasSkyhop, true)
  assert.equal(fullSum.hasCrown, true)

  g.switch('Hub')
  assert.equal(p.speedMult, 1.15, 'Hub Runner Stride active')
  assert.equal(p.extraJumps, 1, 'Hub Sky-Hop grants +1 extra air jump in Hub')
  assert.equal(p.jumpsLeft, 2, 'Player starts with 2 air jumps in Hub')
  assert.equal(p.crown, true, '3D Champion Crown active on avatar')

  // Verify Essence Magnet (+25%) boosts Essence rewards!
  const beforeMag = profiles.current.hunt.essence
  const awarded = g.campaign.rewardEssence(20)
  assert.equal(awarded, 25, 'Essence Magnet gives +25% bonus Essence (20 -> 25)')
  assert.equal(profiles.current.hunt.essence, beforeMag + 25)

  // Verify chat /warp play <1-6> works!
  g.resume()
  g.chat.submit('/warp play 4', true)
  assert.equal(g.mode, 'Play')
  assert.equal(g.playLevel, 3, '/warp play 4 loads Level 04 Crumble Skyway')

  // Verify ProfileService export/import preserves campaign progress cleanly!
  const exported = JSON.parse(profiles.export())
  assert.equal(exported.profile.stats.campaign.levels.vault_alley.medal, 'gold')
  assert.deepEqual(exported.profile.stats.campaign.levels.vault_alley.stars, [true, true, true])

  net.disconnect(true)
})
