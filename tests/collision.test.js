import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Player, inside } from '../src/physics.js'
import { piece } from '../src/course.js'

const floor = { x: 0, y: 0, z: 0, w: 60, d: 60, h: 1 }

function assertOutside(p, cube, r = 0.215, msg = 'Player phased into block') {
  const bot = cube.y - (cube.h ?? 12)
  const overlapsY = p.y < cube.y - 0.005 && p.y + 1.35 > bot + 0.005
  if (overlapsY) {
    assert(
      !inside(cube, p.x, p.z, r),
      `${msg} (pos=${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)})`,
    )
  }
}

test('cannot phase into a cube from back-of-legs graze or stepping off its edge', () => {
  const cube = piece(2, 0, 0, -4, 0) // x:[-1,1], y:[0,2], z:[-5,-3]
  const blocks = [floor, cube]
  const p = new Player(() => {})

  // 1. Stand right on the rear lip (z = -2.92, just off the top of cube) and walk backward into it
  p.spawn({ x: 0, y: 2, z: -2.92, yaw: 0 })
  p.keys.KeyS = true
  p.keys.ShiftLeft = true
  for (let i = 0; i < 120; i++) {
    p.step(1 / 120, blocks)
    assertOutside(p, cube, 0.215, 'Stepping off top edge phased into cube')
  }

  // 2. Start already grazing within 0.08m of the cube face (back of legs) and press W (push into cube) + Jump
  p.spawn({ x: 0, y: 0, z: -2.88, yaw: 0 })
  p.keys.KeyS = false
  p.keys.KeyW = true
  p.keys.ShiftLeft = true
  for (let i = 0; i < 120; i++) {
    if (i === 5 || i === 55) p.jump = 0.14
    p.step(1 / 120, blocks)
    assertOutside(p, cube, 0.215, 'Back-of-legs graze phased into cube')
  }
})

test('cannot phase through a cube when jumping at weird diagonal angles or corners', () => {
  const cube = piece(2, 0, 0, -4, 0) // x:[-1,1], y:[0,2], z:[-5,-3]
  const floating = piece(2, 0, 2.2, -4, 0) // floating block y:[2.2,4.2]
  const blocks = [floor, cube, floating]
  const p = new Player(() => {})

  // Sweep 16 weird diagonal launch angles around the corner of the cube
  for (let a = 0; a < 16; a++) {
    const angle = (a * Math.PI * 2) / 16 + 0.17
    const r = 1.65
    p.spawn({
      x: cube.x + Math.sin(angle) * r,
      y: 0,
      z: cube.z + Math.cos(angle) * r,
      yaw: angle, // facing directly toward cube center
    })
    p.keys.KeyW = true
    p.keys.KeyD = a % 2 === 0
    p.keys.ShiftLeft = true
    for (let i = 0; i < 140; i++) {
      if (i === 8 || i === 42) p.jump = 0.14
      if (i === 22) p.dash(a % 2 ? 1 : -1, 1)
      p.step(1 / 120, blocks)
      assertOutside(p, cube, 0.215, `Diagonal jump angle #${a} phased into cube`)
      assertOutside(
        p,
        floating,
        0.215,
        `Diagonal jump angle #${a} phased into floating block`,
      )
    }
  }
})

test('cannot uncrouch into a low overhead block or shimmy into a neighboring wall', () => {
  const lowRoof = piece(2, 0, 1.5, 0, 0) // underside at y = 1.5 (fits crouch 1.35, blocks standing 1.86)
  const blocks = [floor, lowRoof]
  const p = new Player(() => {})
  p.spawn({ x: 0, y: 0, z: 0 })
  p.keys.KeyC = true
  p.step(1 / 120, blocks)
  p.keys.KeyC = false
  // Standing up under y=1.5 should keep head clear instead of clipping through
  for (let i = 0; i < 30; i++) p.step(1 / 120, blocks)
  assert.equal(p.y, 0)
  assert.equal(p.floor, floor)

  // Shimmying along a block ledge stops before penetrating a perpendicular wall
  const ledge = piece(2, 0, 0, -5, 0) // x:[-1,1], y:[0,2], z:[-6,-4]
  const wall = piece(2, 2, 0, -6.5, 0) // x:[1,3], y:[0,2], z:[-7.5,-5.5]
  const p2 = new Player(() => {})
  p2.spawn({ x: 0, y: 2, z: -5.8 })
  p2.keys.KeyE = true
  p2.step(1 / 120, [floor, ledge, wall])
  p2.step(1 / 120, [floor, ledge, wall])
  assert.equal(p2.action, 'Hanging')
  p2.keys.KeyD = true
  for (let i = 0; i < 120; i++) {
    p2.step(1 / 120, [floor, ledge, wall])
    assertOutside(p2, wall, 0.215, 'Shimmy penetrated perpendicular wall')
  }
})

test('narrow slit pinch escape prevents phasing into middle cube, and oriented shoulders respect facing', () => {
  // Simulate an artificially narrow 0.37 m slit (e.g. from Creative mode)
  const cubes = [0, 1, 2].map((j) => ({
    x: 5.3 + j * 1.97,
    y: 0.55 + j * 0.56,
    z: 1,
    w: 1.6,
    d: 2,
    h: 0.55 + j * 0.56,
  }))
  const blocks = [floor, ...cubes]
  const p = new Player(() => {})
  p.spawn({ x: 6.285, y: 2, z: 1, yaw: 0 })
  for (let i = 0; i < 120; i++) {
    p.step(1 / 120, blocks)
    for (const c of cubes) assertOutside(p, c, 0.21, 'Pinch slit phased into cube')
  }
  assert.equal(p.y, cubes[0].y, 'Should settle cleanly onto lower rim instead of pinching')

  // Verify oriented shoulder width: 0.95 m walkway between Hub starter cubes lets player walk straight through
  const hubCubes = [0, 1, 2].map((j) => ({
    x: 5.3 + j * 2.55,
    y: 0.55 + j * 0.56,
    z: 1,
    w: 1.6,
    d: 2,
    h: 0.55 + j * 0.56,
  }))
  const pWalk = new Player(() => {})
  pWalk.spawn({ x: 6.575, y: 0, z: -1, yaw: Math.PI }) // facing +Z straight into gap between cube 0 and 1
  pWalk.keys.KeyW = true
  for (let i = 0; i < 180; i++) {
    pWalk.step(1 / 120, [floor, ...hubCubes])
    for (const c of hubCubes)
      assertOutside(pWalk, c, 0.215, 'Walking between Hub starter cubes phased into block')
  }
  assert(pWalk.z > 2.5, 'Player should walk cleanly through the gap between Hub starter cubes')
})
