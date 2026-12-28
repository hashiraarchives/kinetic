import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ProfileService } from '../src/profileService.js'
import { Player } from '../src/physics.js'
import { piece } from '../src/course.js'
const base = piece(2, 0, -2, 0, 0)
function run(p, n, blocks = [base]) {
  for (let i = 0; i < n; i++) p.step(1 / 120, blocks)
}
test('jump grace expires after 100ms and a queued jump activates on landing', () => {
  for (const n of [10, 14]) {
    const p = new Player(() => {})
    run(p, 2)
    p.x = 2
    run(p, n)
    p.jump = 0.14
    run(p, 1)
    assert(p.vy > 0)
    assert.equal(p.doubleReady, n === 10)
    assert.equal(p.frontTime > 0, n === 14)
  }
  const p = new Player(() => {})
  p.doubleReady = false
  p.y = 0.19
  p.vy = -4
  p.jump = 0.14
  run(p, 9)
  assert(p.vy > 0)
})
test('a late roll redirects more energy than holding crouch', () => {
  const result = []
  for (const n of [0, 88]) {
    const p = new Player(() => {})
    p.y = 8
    p.vy = 0
    run(p, n)
    p.keys.KeyC = true
    run(p, 124 - n)
    assert.equal(p.action, 'Roll')
    result.push(p.speed)
  }
  assert(result[1] > result[0])
})
test('sprint vault carries horizontal velocity into the exit', () => {
  const p = new Player(() => {}),
    floor = { x: 0, y: 0, z: 0, w: 18, d: 18, h: 1 }
  p.keys.KeyW = p.keys.ShiftLeft = p.keys.KeyE = true
  const blocks = [floor, piece(3, 0, 0, -5, 0)]
  run(p, 65, blocks)
  assert(p.speed > 7.4)
  run(p, 20, blocks)
  assert.equal(p.action, 'Vault')
  assert(p.speed > 7.4)
  run(p, 42, blocks)
  assert(p.speed > 7.4)
  assert(p.z < -5)
})
test('local identities isolate saves, validate imports and keep verifiers out of JSON', async () => {
  const storage = new Map()
  globalThis.localStorage = {
    getItem: (k) => storage.get(k),
    setItem: (k, v) => storage.set(k, v),
  }
  const p = new ProfileService()
  await p.login('Runner', '4417')
  p.current.outfit.top = '#00ff33'
  p.update({ score: 700 })
  p.course('Valley', '{"version":1,"pieces":[]}')
  const data = p.export()
  assert(
    !data.includes('4417') && !data.includes('hash') && !data.includes('salt'),
  )
  await p.login('Other', '8631')
  assert.equal(p.current.stats.score, 0)
  assert.equal(p.current.courses.length, 0)
  await assert.rejects(p.login('Runner', '1111'))
  assert.equal(p.current.name, 'Other')
  await p.login('runner', '4417')
  assert.equal(p.current.outfit.top, '#00ff33')
  const backup = JSON.parse(data)
  await p.login('Restore', '8574', backup)
  assert.equal(p.current.courses.length, 1)
  await assert.rejects(p.login('Other', '8631', backup))
  backup.profile.courses[0].json = '{}'
  await assert.rejects(p.login('Bad', '1245', backup))
  assert.equal(p.current.name, 'Restore')
})
