import { T, cam, sky, sun, group, box } from './world.js'
import {
  body,
  hip,
  torso,
  limbs,
  contact,
  accessories,
} from './avatarRenderer.js'
const V = T.Vector3,
  pi = Math.PI,
  { sin, cos, min, max, abs, hypot } = Math,
  clamp = (v, a, b) => max(a, min(v, b))
let phase = 0
function pose(dt, p, elapsed) {
  const { x, y, z, face, age, action, floor, rot, lean, dir, impact } = p
  const speed = () => hypot(p.vx, p.vz),
    held = (k) => +!!p.keys[k]
  let run = min(speed() / 5, 1),
    t = age,
    a = action,
    hand = a === 'Handstand',
    cart = a === 'Cartwheel',
    front = p.frontTime > 0,
    flip = a === 'Backflip' || front,
    air = !floor && !flip
  phase += dt * (6 + speed() * 1.45)
  let u = clamp(t / 1.06, 0, 1),
    lift = hand ? min(1, t / 0.55) : cart ? sin(pi * u) : 0,
    progress = 1 - p.frontTime / 0.54,
    spin = progress * progress * (3 - 2 * progress),
    f = front ? sin(spin * pi) : flip ? sin(rot / 2) : 0
  let bend = impact * 0.52 + held('KeyC') * 0.57 * (floor && !a ? 1 : 0)
  body.position.set(x, y, z)
  body.rotation.y = face
  hip.rotation.set(
    front ? -2 * pi * spin : flip ? rot : hand ? -pi * lift : 0,
    0,
    cart ? -dir * 2 * pi * u : hand ? lean : 0,
  )
  hip.position.y =
    0.895 +
    0.014 * sin(elapsed * 3) +
    run * 0.009 * sin(phase * 2) -
    0.78 * (1 - cos(bend)) +
    0.32 * lift
  torso.rotation.x = -0.035 - run * 0.24 - bend * 0.68 - f * 0.51 + lift * 0.04
  for (let { s, thigh, shin, arm, fore } of limbs) {
    let stride = s * sin(phase) * run
    thigh.rotation.x =
      hand || cart
        ? 0
        : flip
          ? 1.95 * f
          : air
            ? 0.49 + s * 0.51
            : stride * 0.8 + 0.16 * run + bend
    thigh.rotation.z = s * (0.1 + lift * (cart ? 0.88 : 0.05))
    shin.rotation.x =
      hand || cart
        ? 0
        : flip
          ? -1.76 * f
          : air
            ? -0.89 + s * 0.22
            : -max(0, s * cos(phase)) * 0.91 * run - 2 * bend
    arm.rotation.y = 0
    arm.rotation.z = s * (0.14 + 0.12 * run + 0.21 * lift)
    arm.rotation.x =
      lift * pi +
      (1 - lift) *
        (flip
          ? 1.4 * f
          : air
            ? 0.55 - s * 1.1
            : -stride * 0.91 - 0.21 - run * 0.3 + bend)
    fore.rotation.x = (1 - lift) * (flip ? 1.31 * f : 0.31 + 0.81 * run + bend)
  }
  if (a === 'Roll') {
    hip.rotation.x = (-2 * pi * t) / 0.6
    hip.position.y = 0.62
    torso.rotation.x = -0.7
    for (const { thigh, shin, arm } of limbs) {
      thigh.rotation.x = 1.83
      shin.rotation.x = -2
      arm.rotation.x = 2.2
    }
  }
  if (['Vault', 'Hanging', 'Climb', 'Pull-up'].includes(a)) {
    const v = a === 'Vault',
      u = a === 'Hanging' ? 0 : min(1, t / p.duration),
      wave = sin(pi * u)
    hip.rotation.z = v ? -1.32 * wave : 0
    hip.position.y = 0.895 - (v ? 0.33 : 0) * wave
    torso.rotation.x = -0.65 * wave
    for (let { s, arm, fore, thigh, shin } of limbs) {
      thigh.rotation.x = v
        ? (1.55 + s * 0.32) * wave
        : 0.52 * (1 - u) + wave * (1.17 + s * 0.42)
      shin.rotation.x = v ? -1.36 * wave : -0.93 * (1 - u) - wave * 0.71
      if (v && s < 0) {
        arm.rotation.x = -wave
        arm.rotation.z = -wave
        continue
      }
      torso.updateWorldMatrix(true, false)
      const hand = torso
        .worldToLocal(
          new V(p.grip.x + p.nz * s * 0.3, p.edge.y, p.grip.z - p.nx * s * 0.3),
        )
        .sub(arm.position)
      arm.rotation.z = Math.atan2(hand.x, -hand.y)
      arm.rotation.x = Math.atan2(-hand.z, hypot(hand.x, hand.y))
      fore.rotation.x = 0
    }
  }
  if (a === 'Prone') {
    const crawl = min(1, speed() / 1.8)
    const rollU = p.proneRoll > 0 ? 1 - p.proneRoll / 0.42 : 0
    hip.position.y = 0.24
    hip.rotation.set(
      -pi / 2 + 0.08,
      0,
      p.proneRoll > 0 ? -p.proneRollDir * 2 * pi * rollU : 0,
    )
    torso.rotation.x = 0.34 // head lifted forward while lying/crawling
    const crawlPhase = phase * 0.85
    for (const { s, thigh, shin, arm, fore } of limbs) {
      const cyc = s * sin(crawlPhase) * crawl
      thigh.rotation.x = -0.1 + max(0, cyc) * 0.65
      thigh.rotation.z = s * (0.14 + max(0, cyc) * 0.32)
      shin.rotation.x = -0.25 - max(0, cyc) * 0.85
      arm.rotation.x = 2.15 + cyc * 0.62
      arm.rotation.z = s * (0.42 + abs(cyc) * 0.18)
      fore.rotation.x = 0.72 + max(0, -cyc) * 0.55
    }
  }
  if (a === 'Net') {
    const climbMove = min(1, hypot(+!!p.keys.KeyW - !!p.keys.KeyS, +!!p.keys.KeyD - !!p.keys.KeyA))
    const netCycle = elapsed * 7.5 * climbMove
    hip.position.y = 0.92
    hip.rotation.set(0.08, 0, 0)
    torso.rotation.x = -0.12
    torso.rotation.y = clamp(p.netTurn || 0, -1.1, 1.1) * 0.55
    for (const { s, thigh, shin, arm, fore } of limbs) {
      const cyc = s * sin(netCycle) * climbMove
      arm.rotation.x = 2.35 + cyc * 0.55
      arm.rotation.z = s * 0.38
      fore.rotation.x = 0.45 - cyc * 0.3
      thigh.rotation.x = 0.58 - cyc * 0.55
      thigh.rotation.z = s * 0.22
      shin.rotation.x = -0.82 + cyc * 0.45
    }
  }
  if (a === 'Wall run') hip.rotation.z = 0.22 * sin(t * 8)
}
export function renderView(p, dt, time, first, blocks) {
  pose(dt, p, time)
  studio.visible = false
  fx.visible = true
  blend(p, dt)
  limbClearance(p, blocks)
  motion(p, dt, time)
  contact.visible = !!p.floor
  contact.position.set(0, 0.033, 0)
  let { x, y, z, yaw, pitch } = p
  let focus = new V(
    x,
    y +
      (p.action === 'Prone'
        ? first
          ? 0.42
          : 1.05
        : (first ? 1.62 : 2.03) - (p.keys.KeyC && p.floor ? 0.38 : 0)),
    z,
  )
  let back = new V(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch))
  let length = first ? 0 : 4.55
  if (!first)
    for (let d = 0.2; d < 4.55; d += 0.08) {
      let q = focus.clone().addScaledVector(back, d)
      if (
        blocks.some(
          (b) =>
            !(b.h <= 0.16) &&
            abs(q.x - b.x) < b.w / 2 + 0.16 &&
            abs(q.z - b.z) < b.d / 2 + 0.16 &&
            q.y < b.y + 0.14 &&
            q.y > b.y - (b.h ?? 12) - 0.08,
        )
      ) {
        length = max(0, d - 0.14)
        break
      }
    }
  body.visible = length > 0.8
  cam.position.copy(focus).addScaledVector(back, length)
  cam.position.y += bounce.value + camShakeY.value
  cam.position.x += camShakeX.value
  cam.rotation.set(
    -pitch -
      (first ? 0.095 * sin((pi * p.frontTime) / 0.54) : 0) +
      camShakeY.value * 0.28,
    yaw + camShakeX.value * 0.24,
    bank.value + camShakeX.value * 0.35,
    'YXZ',
  )
  cam.updateMatrixWorld()
  sky.position.copy(cam.position)
  sun.position.set(x - 19, 23, z - 16)
  sun.target.position.set(x, 0, z)
  weaponPose(p, dt)
  accessories(p, time, !body.visible)
}

// Exact critically damped spring, stable even after an unusually long frame.
function spring(state, target, rate, dt) {
  const d = state.value - target,
    b = state.velocity + rate * d,
    e = Math.exp(-rate * dt)
  state.velocity = (state.velocity - rate * b * dt) * e
  return (state.value = target + (d + b * dt) * e)
}
const springs = new WeakMap(),
  bank = { value: 0, velocity: 0 },
  bounce = { value: 0, velocity: 0 },
  camShakeX = { value: 0, velocity: 0 },
  camShakeY = { value: 0, velocity: 0 }
const joints = [
  torso,
  ...limbs.flatMap((l) => [l.arm, l.fore, l.thigh, l.shin]),
]
function blend(p, dt) {
  const turn = Math.atan2(sin(p.yaw - p.face), cos(p.yaw - p.face))
  torso.rotation.z = clamp(turn * 0.48, -0.32, 0.32) * min(1, p.speed / 5)
  torso.rotation.y = clamp(turn * 0.34, -0.31, 0.31)
  if (p.keys.KeyC && !p.floor && !p.action)
    for (let l of limbs) {
      l.thigh.rotation.x = 1.63
      l.shin.rotation.x = -1.8
    }
  for (const j of joints) {
    if (!springs.has(j)) springs.set(j, {})
    const state = springs.get(j)
    for (const axis of ['x', 'y', 'z']) {
      const target = j.rotation[axis],
        s = (state[axis] ??= { value: target, velocity: 0 })
      j.rotation[axis] = spring(s, target, p.action ? 38 : 46, dt)
    }
  }
}
// Keep swung legs and arms from visually poking into adjacent solid blocks.
function limbClearance(p, blocks) {
  if (
    !blocks?.length ||
    ['Vault', 'Hanging', 'Climb', 'Pull-up', 'Roll', 'Handstand', 'Prone', 'Net'].includes(
      p.action,
    )
  )
    return
  const f = p.face ?? p.yaw,
    cf = cos(f),
    sf = sin(f)
  let backBlocked = false,
    leftBlocked = false,
    rightBlocked = false
  const blockedAt = (px, py, pz) =>
    blocks.some(
      (b) =>
        !(b.h <= 0.16) &&
        py < b.y - 0.02 &&
        py > b.y - (b.h ?? 12) + 0.02 &&
        abs(px - b.x) < b.w / 2 + 0.08 &&
        abs(pz - b.z) < b.d / 2 + 0.08,
    )
  // Sample behind heels/calves (local +Z) and outside left/right shoulders (local ±X)
  if (blockedAt(p.x + sf * 0.34, p.y + 0.42, p.z + cf * 0.34))
    backBlocked = true
  if (blockedAt(p.x - cf * 0.38, p.y + 1.18, p.z + sf * 0.38))
    leftBlocked = true
  if (blockedAt(p.x + cf * 0.38, p.y + 1.18, p.z - sf * 0.38))
    rightBlocked = true
  for (const l of limbs) {
    if (backBlocked) {
      if (l.thigh.rotation.x < -0.14) l.thigh.rotation.x = -0.14
      if (l.shin.rotation.x < -0.22 && !p.floor) l.shin.rotation.x = -0.22
    }
    if ((l.s < 0 && leftBlocked) || (l.s > 0 && rightBlocked)) {
      l.arm.rotation.z *= 0.25
      l.fore.rotation.x = max(l.fore.rotation.x, 0.52)
    }
  }
}
const fx = group(),
  dustMat = new T.MeshBasicMaterial({ color: 0xffdfb1 }),
  trailMat = new T.MeshBasicMaterial()
const dust = Array.from({ length: 14 }, () =>
  box(0, 0, 0, 0.045, 0.045, 0.045, dustMat, fx, false),
)
const trail = Array.from({ length: 14 }, () =>
  box(0, 0, 0, 0.02, 0.02, 0.02, trailMat, fx, false),
)
const sparkMat = new T.MeshBasicMaterial({ color: 0xffe4b8 })
const sparks = Array.from({ length: 10 }, () =>
  box(0, 0, 0, 0.05, 0.05, 0.05, sparkMat, fx, false),
)
let previousLanding = 0,
  stamp = 0
function motion(p, dt, time) {
  if (p.frontTime > prevFlip) {
    windAge = 0
    windOrigin.set(p.x, p.y + 0.16, p.z)
  }
  prevFlip = p.frontTime
  windAge += dt
  for (let i = 0; i < wind.length; i++) {
    const o = wind[i],
      a = (i * 2 * pi) / wind.length
    o.visible = windAge < 0.39
    if (o.visible) {
      const radius = 0.36 + windAge * 3.8
      o.position.set(
        windOrigin.x + radius * sin(a),
        windOrigin.y - 0.47 * windAge,
        windOrigin.z + radius * cos(a),
      )
      o.rotation.y = a
      o.scale.set(0.24, 0.045 * (1 - windAge / 0.39), 0.039)
    }
  }
  const landed = p.landing !== previousLanding && p.landing > 0
  previousLanding = p.landing
  if (landed) {
    bounce.velocity = -min(4, p.impactSpeed * 0.22)
    dust.forEach((m, i) => {
      m.position.set(p.x, p.y + 0.03, p.z)
      m.life = 0.32
      m.v = new V(sin(i * 2.4) * 2, 1 + (i % 3) * 0.47, cos(i * 2.4) * 2)
    })
  }
  for (const m of dust) {
    m.visible = m.life > 0
    if (m.visible) {
      m.position.addScaledVector(m.v, dt)
      m.v.y -= 9 * dt
      m.life -= dt
      m.scale.setScalar(0.14 * max(0, m.life))
    }
  }
  if (p.punchImpact) {
    const imp = p.punchImpact
    p.punchImpact = null
    sparkMat.color.set(imp.color || 0xffe4b8)
    const pow = imp.power || 1
    sparks.forEach((m, i) => {
      const ang = (i * 2 * pi) / sparks.length + Math.random() * 0.4
      const spd = (1.6 + (i % 3) * 0.8) * pow
      m.position.set(imp.x, imp.y, imp.z)
      m.life = 0.24
      m.v = new V(cos(ang) * spd, (0.8 + (i % 2) * 1.1) * pow, sin(ang) * spd)
    })
  }
  for (const m of sparks) {
    m.visible = m.life > 0
    if (m.visible) {
      m.position.addScaledVector(m.v, dt)
      m.v.y -= 10 * dt
      m.rotation.x += 12 * dt
      m.rotation.y += 9 * dt
      m.life -= dt
      m.scale.setScalar(max(0.001, m.life * 0.34))
    }
  }
  trailMat.color.set(
    profiles.current.hunt.trail || profiles.current.outfit.accent,
  )
  if (time - stamp > 0.032 && p.speed > 5.5) {
    stamp = time
    for (let s of [-1, 1]) {
      const m = trail.shift()
      trail.push(m)
      m.life = 0.25
      m.position.set(
        p.x + s * 0.35 * cos(p.face),
        p.y + 1.08,
        p.z - s * 0.35 * sin(p.face),
      )
      m.rotation.y = Math.atan2(p.vx, p.vz)
    }
  }
  for (const m of trail) {
    m.visible = m.life > 0
    if (m.visible) {
      m.life -= dt
      m.scale.set(
        max(0.001, m.life * 0.108),
        0.016,
        p.dashTime > 0 ? 0.89 : 0.24,
      )
    }
  }
  if (p.camKick) {
    camShakeX.velocity += p.camKick.x || 0
    camShakeY.velocity += p.camKick.y || 0
    p.camKick = null
  }
  const baseFov = p.baseFov || 80
  cam.fov = spring(
    fov,
    p.aim ? baseFov - 10 : baseFov + clamp((p.speed - 4) * 1.75, 0, 12),
    10,
    dt,
  )
  cam.updateProjectionMatrix()
  spring(
    bank,
    p.action === 'Wall run'
      ? (p.nx * cos(p.yaw) - p.nz * sin(p.yaw)) * 0.105
      : 0,
    11,
    dt,
  )
  spring(bounce, 0, 16, dt)
  spring(camShakeX, 0, 26, dt)
  spring(camShakeY, 0, 26, dt)
}
import { profiles } from './profileService.js'
const fov = { value: 80, velocity: 0 }
export function portrait(time) {
  studio.visible = true
  rim.color.set(profiles.current.outfit.accent)
  contact.visible = true
  fx.visible = false
  body.visible = true
  body.position.set(0, 0, 2)
  body.rotation.y = Math.PI + time * 0.54
  hip.position.y = 0.9
  hip.rotation.set(0, 0, 0)
  torso.rotation.set(-0.02, 0, 0)
  for (const l of limbs) {
    l.arm.rotation.set(-0.14, 0, l.s * 0.21)
    l.fore.rotation.set(0.37, 0, 0)
    l.thigh.rotation.set(0, 0, l.s * 0.14)
    l.shin.rotation.set(0, 0, 0)
  }
  cam.fov = 44
  cam.updateProjectionMatrix()
  cam.position.set(-0.85, 1.26, 5.25)
  cam.lookAt(-0.85, 1, 2)
  cam.updateMatrixWorld()
  sky.position.copy(cam.position)
  sun.position.set(-9, 18, 12)
  sun.target.position.set(0, 0, 2)
  accessories(
    {
      speed: 0,
      armor: portrait.armor,
      expr: portrait.expr || 'neutral',
      crown: !!portrait.crown,
    },
    time,
    false,
  )
}
const studio = group()
studio.visible = false
const rim = new T.MeshBasicMaterial({ color: 0xff9354 })
box(0, 1, -1, 21, 12, 0.13, 0x343b51, studio, false)
box(0, -0.21, 1, 26, 0.3, 12, 0x292e41, studio, false)
for (let i = -4; i <= 4; i++)
  box(0.92 * i, 1, -0.86, 0.014, 8, 0.05, 0x50566e, studio, false)
for (let i = 0; i < 2; i++) {
  const hoop = new T.Mesh(
    new T.TorusGeometry(1.68 + i * 0.15, 0.012, 6, 72),
    i ? rim : new T.MeshBasicMaterial({ color: 0x766c77 }),
  )
  hoop.position.set(0.57, 0.79, -0.7)
  studio.add(hoop)
}
const base = new T.Mesh(
  new T.CylinderGeometry(1.12, 1.2, 0.11, 48),
  new T.MeshStandardMaterial({ color: 0x797b94 }),
)
base.position.set(0, -0.054, 2)
studio.add(base)
const ring = new T.Mesh(new T.TorusGeometry(0.96, 0.015, 6, 64), rim)
ring.position.set(0, 0.01, 2)
ring.rotation.x = -pi / 2
studio.add(ring)

let prevFlip = 0,
  windAge = 1
const windOrigin = new V(),
  wind = Array.from({ length: 24 }, () =>
    box(0, 0, 0, 1, 1, 1, trailMat, fx, false),
  )

// Sample the simulation phase, with view inertia independent of frame rate.
function weaponPose(p, dt) {
  const state = (p.pose ??= {
    heading: p.yaw,
    elevation: p.pitch,
    dip: 0,
    guard: 0,
    parry: 0,
    boxing: 0,
  })
  const ease = 1 - Math.exp(-dt * 12)
  const wrap = Math.atan2(
    sin(p.yaw - state.heading),
    cos(p.yaw - state.heading),
  )
  state.heading = p.yaw - wrap * (1 - ease)
  state.elevation += (p.pitch - state.elevation) * ease
  state.yaw = clamp(-wrap * 0.5, -0.17, 0.17)
  state.tilt = clamp((p.pitch - state.elevation) * 0.44, -0.13, 0.13)
  state.dip +=
    (-p.impact * 0.091 - min(1, abs(p.vy) / 10) * 0.046 - state.dip) * ease
  const guardTarget = p.guarding ? 1 : 0
  state.guard += (guardTarget - state.guard) * (1 - Math.exp(-dt * 22))
  const boxTarget = p.boxingStance > 0 || p.punch ? 1 : 0
  state.boxing +=
    (boxTarget - state.boxing) *
    (1 - Math.exp(-dt * (boxTarget ? 18 : 9)))
  state.parry = min(1, (p.parryFlash || 0) / 0.25)
  const a = p.attack,
    t = a?.progress || 0
  const f = t * t * (3 - 2 * t)
  state.thrust = !a
    ? 0
    : a.phase === 'anticipation'
      ? -0.58 * f
      : a.phase === 'strike'
        ? 0.68 + 0.38 * f
        : 1 - f
  state.swing = a?.kind === 'slash' ? state.thrust : 0
  state.comboDir = a?.step === 1 ? -1 : 1
  state.finisher = a?.step === 2
  state.trail =
    a?.phase === 'strike'
      ? 0.62 + 0.38 * sin(pi * t)
      : a?.phase === 'recovery'
        ? max(0, 0.55 - t * 2)
        : 0
}
