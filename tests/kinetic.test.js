import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Player } from '../src/physics.js'
import { parseCourse, piece, valid } from '../src/course.js'
const base = { x: 0, z: 0, w: 48, d: 48, y: 0, h: 1 }
function setup(blocks = [], spawn = { x: 0, y: 0, z: 0 }) {
  const events = [],
    p = new Player((e) => events.push(e))
  p.spawn(spawn)
  function run(n) {
    for (let i = 0; i < n; i++) p.step(1 / 120, [base, ...blocks])
  }
  run(1)
  return { p, k: p.keys, events, run }
}
test('rail requires a sprint and forward approach', () => {
  const { p, k, events, run } = setup([piece(3, 0, 0, -3, 0)])
  k.KeyW = k.KeyE = true
  run(105)
  assert(p.z > -3)
  k.ShiftLeft = true
  run(85)
  assert(events.includes('Vault'))
  assert(p.z < -3)
})
test('drop over an edge, shimmy, pull up', () => {
  const b = piece(2, 0, 0, -5, 0)
  const { p, k, run } = setup([b], { x: 0, y: 2, z: -5.8 })
  k.KeyE = true
  run(2)
  assert.equal(p.action, 'Hanging')
  k.KeyD = true
  run(24)
  assert(p.x > 0)
  k.KeyD = k.KeyE = false
  p.jump = 0.14
  run(115)
  assert.equal(p.floor, b)
})
test('kick releases a wall run', () => {
  const { p, k, run } = setup([piece(6, 3, 0, -5, 1)], {
    x: 2.47,
    y: 0,
    z: -3.1,
  })
  k.KeyW = k.KeyE = k.ShiftLeft = true
  p.jump = 0.14
  run(65)
  assert.equal(p.action, 'Wall run')
  p.jump = 0.14
  run(1)
  assert(p.vx < -3 && p.vy > 4)
})
test('landing protection depends on surface and crouch', () => {
  for (const [mat, c] of [
    [false, false],
    [false, true],
    [true, false],
  ]) {
    const { k, p, events, run } = setup(mat ? [piece(7, 0, 0, -5, 0)] : [], {
      x: 0,
      y: 8,
      z: -5,
    })
    k.KeyC = c
    run(125)
    assert.equal(events.includes('fail'), !c && !mat)
    assert.equal(p.action === 'Roll', c)
  }
})
test('course format preserves rotation and rejects invalid builds', () => {
  const course = (pieces) => parseCourse(JSON.stringify({ version: 1, pieces }))
  assert.equal(course([[3, 4, 0, 0, 1]])[0].d, 3)
  for (const rows of [
    [[2, 0, 0, 0, 0]],
    [[6, 35, 0, 0, 0]],
    [
      [2, 3, 0, 0, 1],
      [5, 3, 1, 0, 2],
    ],
    [[2, 4, 0, 0, 5]],
    [[42, 5, 0, 4, 0]],
  ])
    assert.throws(() => course(rows))
  assert(
    !valid(
      piece(9, 0, 0, -12, 0),
      course([
        [9, 0, 0, -3, 0],
        [9, 0, 0, -9, 0],
      ]),
    ),
  )
})
