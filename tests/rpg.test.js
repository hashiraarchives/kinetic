import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  attack,
  advanceAttack,
  forge,
  readForge,
  fullSet,
  parts,
  variant,
  power,
} from '../src/rpgLoot.js'
import { ProfileService } from '../src/profileService.js'
import { Player } from '../src/physics.js'

test('attack commits once after 110ms and settles after recovery', () => {
  const a = attack('slash', 0.11, 0.082, 0.15)
  assert.equal(advanceAttack(a, 0.109), false)
  assert.equal(a.phase, 'anticipation')
  assert(advanceAttack(a, 0.002))
  assert.equal(a.phase, 'strike')
  assert(!advanceAttack(a, 0.1))
  assert.equal(a.phase, 'recovery')
  assert(!advanceAttack(a, 0.15))
  assert.equal(a.phase, 'done')
})
test('Forge checks funds and rank caps, restores local loadouts, rejects unknown gear', () => {
  const record = new Map()
  globalThis.localStorage = {
    getItem: (key) => record.get(key),
    setItem: (k, v) => record.set(k, v),
  }
  const s = new ProfileService()
  assert(!forge(s, 'Blade', true))
  assert(!forge(s, 'Blade', false))
  s.addEssence(550)
  for (let i = 0; i < 5; i++) assert(forge(s, 'Blade', true))
  assert(!forge(s, 'Blade', true))
  assert(forge(s, 'Vanguard', true))
  assert.equal(s.current.hunt.essence, 85)
  const f = new ProfileService().guest().forge
  assert.deepEqual(f, s.current.forge)
  assert.equal(f.weapon, 'Blade')
  assert.equal(f.armor, 'Vanguard')
  assert.equal(power(f.levels.Blade), 1.6)
  assert(forge(s, 'Blade', false))
  assert.equal(s.current.forge.weapon, '')
  assert.deepEqual(
    readForge({ weapon: 'Blade', levels: { Blade: 6, other: 3 } }),
    readForge(),
  )
})
test('elite archetypes unlock at their displayed levels', () => {
  for (const [type, wave, title, level] of [
    ['Stalker', 5, 'Void Stalker', 5],
    ['Sentinel', 6, 'Arcane Sentinel', 8],
    ['Golem', 7, 'Obsidian Brute', 12],
  ]) {
    assert.equal(variant(type, wave - 1).title, type)
    assert.equal(variant(type, wave).title, title)
    assert.equal(variant(type, wave).level, level)
  }
})
test('Windrunner needs three pieces and boosts dash, wall time and flip', () => {
  const armor = Object.fromEntries(parts.map((k) => [k, 'Windrunner']))
  assert(!fullSet({ ...armor, Boots: 'Vanguard' }))
  const p = new Player(() => {})
  p.set = fullSet(armor)
  assert(p.dash(1, 0))
  assert(p.vx > 15)
  p.spawn({ x: 0, y: 5, z: 0 })
  p.airTime = 0.2
  p.jump = 0.14
  p.step(0.008, [])
  assert(p.vy > 8)
  const wall = { kind: 6, x: 0.6, y: 9, z: 0, w: 0.3, d: 40 }
  p.spawn({ x: 0, y: 5, z: 0 })
  p.keys.KeyE = p.keys.KeyW = p.keys.ShiftLeft = true
  p.airTime = 0.2
  p.vz = -6
  for (let i = 0; i < 148; i++) p.step(1 / 120, [wall])
  assert.equal(p.action, 'Wall run')
  for (let i = 0; i < 30; i++) p.step(1 / 120, [wall])
  assert.notEqual(p.action, 'Wall run')
})
