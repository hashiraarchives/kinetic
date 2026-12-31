const { abs, sin, cos, min, max, hypot, PI } = Math
const clamp = (v, a, b) => max(a, min(v, b))
export const inside = (b, x, z, r = 0) =>
  abs(x - b.x) < b.w / 2 + r && abs(z - b.z) < b.d / 2 + r
const bottom = (b) => b.y - (b.h ?? 12)
const smooth = (t) => {
  t = clamp(t, 0, 1)
  return t * t * (3 - 2 * t)
}
// Outward normal of the closest rectangular face, with signed separation.
function faceAt(p, b) {
  const dx = p.x - b.x,
    dz = p.z - b.z,
    ax = abs(dx) - b.w / 2,
    az = abs(dz) - b.d / 2
  let nx = ax > az ? Math.sign(dx) : 0,
    nz = ax > az ? 0 : Math.sign(dz)
  return { nx, nz, gap: max(ax, az), toward: nx * sin(p.yaw) + nz * cos(p.yaw) }
}
// Anatomical multi-zone horizontal extents aligned to player facing (feet, oriented shoulders/chest, head).
export function bodyExtents(b, y, head, face) {
  const bot = bottom(b)
  if (y >= b.y - 0.001 || y + head <= bot + 0.001) return null
  let rx = 0,
    rz = 0
  // Lower legs / feet zone [0, 0.84]
  const legTop = y + min(0.84, head)
  if (y < b.y - 0.001 && legTop > bot + 0.001) {
    rx = max(rx, 0.22)
    rz = max(rz, 0.22)
  }
  // Torso / shoulders zone [0.84, 1.48] — oriented ellipse (0.30 m shoulder width, 0.22 m chest depth)
  if (head > 0.84) {
    const torsoBot = y + 0.84,
      torsoTop = y + min(1.48, head)
    if (torsoBot < b.y - 0.001 && torsoTop > bot + 0.001) {
      const sw = 0.3,
        cd = 0.22,
        c = cos(face),
        s = sin(face)
      rx = max(rx, hypot(sw * c, cd * s))
      rz = max(rz, hypot(sw * s, cd * c))
    }
  }
  // Head zone [1.48, head]
  if (head > 1.48) {
    const headBot = y + 1.48
    if (headBot < b.y - 0.001 && y + head > bot + 0.001) {
      rx = max(rx, 0.19)
      rz = max(rz, 0.19)
    }
  }
  return rx > 0 ? { rx, rz } : null
}
export class Player {
  keys = {}
  weight = 0
  sensitivity = 1
  invertY = false
  baseFov = 80
  maxDashCharges = 1
  extraJumps = 0
  speedMult = 1
  constructor(events) {
    this.event = events
    this.spawn({ x: 0, y: 0, z: 0 })
  }
  spawn({ x, y, z, yaw = 0 }) {
    Object.assign(this, {
      x,
      y,
      z,
      yaw,
      pitch: 0.15,
      face: yaw,
      vx: 0,
      vy: 0,
      vz: 0,
      action: '',
      floor: null,
      age: 0,
      rot: 0,
      lean: 0,
      dir: 1,
      impact: 0,
      jump: 0,
      grace: 0,
      cool: 0,
      flight: false,
      wall: null,
      edge: null,
      airTime: 0,
      brace: 0,
      wasC: false,
      carry: 0,
      landing: 0,
      doubleReady: true,
      jumpsLeft: 1 + (this.extraJumps || 0),
      dashCharges: this.maxDashCharges || 1,
      dashCooldown: 0,
      dashChainLock: 0,
      dashTime: 0,
      proneRoll: 0,
      proneRollDir: 0,
      netTurn: 0,
      bounceCount: 0,
      turnDelta: 0,
      pose: null,
      stride: 0,
      frontTime: 0,
    })
  }
  get speed() {
    return hypot(this.vx, this.vz)
  }
  get sprint() {
    return this.keys.ShiftLeft || this.keys.ShiftRight
  }
  look(dx, dy) {
    const s = 0.0025 * (this.sensitivity || 1)
    this.turnDelta -= dx * s
    this.yaw -= dx * s
    this.pitch = clamp(
      this.pitch + dy * s * (this.invertY ? -1 : 1),
      -1.42,
      1.48,
    )
  }
  refreshAirJumps() {
    this.doubleReady = true
    this.jumpsLeft = 1 + (this.extraJumps || 0)
  }
  toggleProne(blocks = []) {
    if (this.flight) return false
    if (this.action === 'Prone') {
      // Check overhead clearance before rising out of prone
      const blockedLow = blocks.some(
        (b) =>
          !(b.h <= 0.16) &&
          inside(b, this.x, this.z, 0.2) &&
          bottom(b) >= this.y + 0.45 &&
          bottom(b) < this.y + 1.32,
      )
      if (blockedLow) {
        this.event('toast', 'Low clearance · Stay prone')
        return false
      }
      this.action = ''
      this.proneRoll = 0
      this.impact = 0.25
      return true
    }
    if (!this.floor || this.action) return false
    this.action = 'Prone'
    this.age = 0
    this.proneRoll = 0
    this.proneRollDir = 0
    this.vx *= 0.35
    this.vz *= 0.35
    this.event('prone')
    return true
  }
  dash(side, forward) {
    if (this.action === 'Prone') {
      if (this.proneRoll > 0 || !side || this.dashChainLock > 0) return false
      const maxC = this.maxDashCharges || 1
      if (this.dashCharges <= 0 && this.dashCooldown > 1e-6) return false
      this.proneRoll = 0.42
      this.proneRollDir = Math.sign(side)
      this.dashCharges = max(0, (this.dashCharges || 1) - 1)
      if (this.dashCooldown <= 1e-6) this.dashCooldown = maxC > 1 ? 1.05 : 1.2
      this.dashChainLock = 0.18
      this.event('roll')
      return true
    }
    const maxC = this.maxDashCharges || 1
    const canDash =
      maxC > 1
        ? this.dashCharges > 0 && this.dashChainLock <= 1e-6
        : this.dashCooldown <= 1e-6
    if (
      !canDash ||
      !hypot(side, forward) ||
      [
        'Vault',
        'Climb',
        'Pull-up',
        'Hanging',
        'Handstand',
        'Roll',
        'Cartwheel',
        'Net',
      ].includes(this.action)
    )
      return false
    const len = hypot(side, forward),
      x = (side * cos(this.yaw) - forward * sin(this.yaw)) / len,
      z = (-forward * cos(this.yaw) - side * sin(this.yaw)) / len
    this.exitSpeed = max(this.speed, 2.8)
    const along = this.vx * x + this.vz * z
    const burst =
      this.set === 'Windrunner' ? 15.8 : maxC > 1 ? 14.2 : 12.8
    this.vx = x * burst + (this.vx - x * along) * 0.48
    this.vz = z * burst + (this.vz - z * along) * 0.48
    if (this.action === 'Wall run') this.action = ''
    this.dashTime = 0.128
    this.dashCharges = max(0, (this.dashCharges || 1) - 1)
    if (this.dashCooldown <= 1e-6) this.dashCooldown = maxC > 1 ? 1.05 : 1.2
    this.dashChainLock = 0.18
    this.event('dash')
    return true
  }
  toggleFlight() {
    this.frontTime = 0
    this.flight = !this.flight
    this.vy = this.jump = 0
    this.floor = null
    this.action = ''
    this.event(
      'toast',
      this.flight ? 'Flight · Space up / C down' : 'Flight off',
    )
  }
  trick(k) {
    if (this.flight) return
    if (k === 'KeyC' && this.action === 'Handstand') {
      this.action = ''
      this.impact = 0.7
      return
    }
    if (!this.floor || this.action) return
    this.action = k === 'KeyC' ? 'Handstand' : 'Cartwheel'
    this.age = this.lean = this.vx = this.vz = 0
    this.dir = k === 'KeyA' ? -1 : 1
    this.face = this.yaw
  }
  grab(b, { nx, nz, gap }, action) {
    if (action === 'Hanging' || action === 'Climb' || action === 'Net')
      this.refreshAirJumps()
    this.frontTime = 0
    this.edge = b
    this.nx = nx
    this.nz = nz
    this.face = Math.atan2(nx, nz)
    this.grip = { x: this.x - nx * gap, z: this.z - nz * gap }
    this.action = action
    this.approach = { x: this.vx, z: this.vz, speed: this.speed }
    this.age = this.vy = this.jump = this.grace = 0
    if (action !== 'Vault') this.vx = this.vz = 0
    this.floor = null
    if (action === 'Hanging') {
      this.x = this.grip.x + nx * 0.4
      this.z = this.grip.z + nz * 0.4
      this.y = b.y - 1.97
      this.event('hang', b)
    } else if (action === 'Net') {
      this.x = this.grip.x + nx * 0.34
      this.z = this.grip.z + nz * 0.34
      this.y = clamp(this.y, bottom(b), b.y - 0.65)
      this.netTurn = 0
      this.event('net', b)
    }
    this.beginPath()
  }
  beginPath() {
    this.age = 0
    this.origin = { x: this.x, y: this.y, z: this.z }
    this.duration =
      this.action === 'Vault'
        ? clamp(
            (hypot(this.x - this.grip.x, this.z - this.grip.z) + 1.04) /
              max(4, this.approach.speed),
            0.29,
            0.54,
          )
        : this.action === 'Climb'
          ? 0.64
          : 0.89
  }
  traverse(dt, side, blocks = []) {
    const b = this.edge,
      { nx, nz, grip: g } = this
    if (this.action === 'Hanging') {
      if (this.keys.KeyC) {
        this.action = ''
        this.cool = 0.55
        this.vy = -1
        return
      }
      if (this.jump > 0) {
        this.jump = 0
        this.action = 'Pull-up'
        this.beginPath()
        return
      }
      const slide = side * dt * 1.75 * Math.sign(cos(this.yaw - this.face) || 1)
      let tx = this.x,
        tz = this.z
      if (nz)
        tx = clamp(
          this.x + nz * slide,
          b.x - b.w / 2 + 0.14,
          b.x + b.w / 2 - 0.14,
        )
      if (nx)
        tz = clamp(
          this.z - nx * slide,
          b.z - b.d / 2 + 0.14,
          b.z + b.d / 2 - 0.14,
        )
      const blocked = blocks.some(
        (o) =>
          o !== b &&
          !(o.h <= 0.16) &&
          this.y < o.y - 0.001 &&
          this.y + 1.86 > bottom(o) + 0.001 &&
          inside(o, tx, tz, 0.22),
      )
      if (!blocked) {
        if (nz) this.x = g.x = tx
        if (nx) this.z = g.z = tz
      }
      return
    }
    const t = min(1, this.age / this.duration),
      v = this.action === 'Vault',
      o = this.origin
    const reach = v ? 1.04 : min(0.72, (nx ? b.w : b.d) / 2),
      u = v ? t - 0.022 * sin(2 * PI * t) : smooth((t - 0.38) / 0.62)
    this.x = o.x + (g.x - reach * nx - o.x) * u
    this.z = o.z + (g.z - reach * nz - o.z) * u
    this.y = v
      ? o.y + (b.y - o.y + 0.18) * sin(t * PI)
      : o.y + (b.y - o.y) * smooth(t * 1.23) + 0.12 * sin(PI * t)
    if (t === 1) {
      let skill = this.action
      this.action = ''
      this.impact = 0.65
      this.cool = 0.23
      const exit = v
        ? max(4, this.approach.speed * 0.99)
        : skill === 'Climb'
          ? min(4, this.approach.speed * 0.64)
          : 0
      this.vx =
        v && this.approach.speed > 4 ? this.approach.x * 0.99 : -nx * exit
      this.vz =
        v && this.approach.speed > 4 ? this.approach.z * 0.99 : -nz * exit
      this.carry = 0.19
      this.event(skill, b)
    }
  }
  interact(blocks) {
    const k = this.keys
    for (const b of blocks) {
      if ([7, 8, 9].includes(b.kind) || !inside(b, this.x, this.z, 1.4))
        continue
      const f = faceAt(this, b),
        rise = b.y - this.y
      if (
        b === this.floor &&
        f.gap > -0.42 &&
        f.toward < -0.7 &&
        k.KeyE &&
        this.jump <= 0 &&
        !b.rail &&
        b.kind !== 3
      ) {
        this.grab(b, f, 'Hanging')
        return true
      }
      if (f.gap < 0 || f.gap > 1.32 || this.y + 1.6 < bottom(b)) continue
      // Vertical Climbing Rope Net (kind 10 with height > 0.5)
      if (
        b.kind === 10 &&
        (b.h ?? 12) > 0.5 &&
        k.KeyE &&
        f.gap < 0.72 &&
        this.y < b.y - 0.12 &&
        f.toward > 0.25
      ) {
        this.grab(b, f, 'Net')
        return true
      }
      if (
        b.kind === 6 &&
        !this.floor &&
        f.gap < 0.57 &&
        rise > 0.1 &&
        this.wall !== b &&
        this.airTime > 0.1
      ) {
        if (k.KeyE && this.sprint && abs(f.toward) < 0.7 && this.speed > 3) {
          this.wall = b
          this.refreshAirJumps()
          this.frontTime = 0
          this.action = 'Wall run'
          this.event('Wall run')
          this.age = 0
          this.vy = 1.3
          this.nx = f.nx
          this.nz = f.nz
          return false
        }
      }
      if (!k.KeyE || f.toward < 0.62) continue
      if (b.kind === 3) {
        if (
          this.sprint &&
          this.floor &&
          this.keys.KeyW &&
          rise > 0.35 &&
          rise < 1.2 &&
          (f.nx ? b.w : b.d) < 0.5
        ) {
          this.grab(b, f, 'Vault')
          return true
        }
        continue
      }
      if (f.gap > 0.7 || rise <= 0.08 || rise > 2.08) continue
      if ((b.kind === 4 || (rise <= 1.55 && this.floor)) && rise < 1.7) {
        this.grab(b, f, 'Climb')
        return true
      }
      if (!this.floor && this.vy < 4.8) {
        this.grab(b, f, 'Hanging')
        return true
      }
    }
    return false
  }
  step(dt, blocks) {
    const k = this.keys,
      side = +!!k.KeyD - !!k.KeyA,
      fw = +!!k.KeyW - !!k.KeyS
    this.look(
      (+!!k.ArrowRight - !!k.ArrowLeft) * dt * 760,
      (+!!k.ArrowDown - !!k.ArrowUp) * dt * 680,
    )
    const yawChange = this.turnDelta
    this.turnDelta = 0
    const maxC = this.maxDashCharges || 1
    if (this.dashCharges > maxC) this.dashCharges = maxC
    this.dashChainLock = max(0, (this.dashChainLock || 0) - dt)
    if (this.dashCooldown > 0) {
      this.dashCooldown = max(0, this.dashCooldown - dt)
      if (this.dashCooldown <= 1e-6) {
        this.dashCharges = min(maxC, (this.dashCharges || 0) + 1)
        if (this.dashCharges < maxC) this.dashCooldown = 1.05
      }
    } else if (this.dashCharges < maxC) {
      this.dashCharges = maxC
    }
    this.proneRoll = max(0, (this.proneRoll || 0) - dt)
    if (
      this.dashTime > 0 &&
      this.dashTime <= dt &&
      this.speed > this.exitSpeed
    ) {
      const factor = this.exitSpeed / this.speed
      this.vx *= factor
      this.vz *= factor
    }
    this.dashTime = max(0, this.dashTime - dt)
    this.frontTime = max(0, this.frontTime - dt)
    this.age += dt
    this.brace = k.KeyC && !this.wasC ? 0.26 : max(0, this.brace - dt)
    this.wasC = !!k.KeyC
    this.carry = max(0, this.carry - dt)
    this.impact = max(0, this.impact - dt * 4)
    this.cool -= dt
    this.jump -= dt
    if (this.floor && !blocks.includes(this.floor)) this.floor = null
    if (['Hanging', 'Vault', 'Pull-up', 'Climb'].includes(this.action)) {
      this.traverse(dt, side, blocks)
      return
    }
    if (this.action === 'Handstand') {
      if (this.age > 0.55)
        this.lean +=
          dt * (this.lean * 1.55 + 0.24 * cos(this.age * 3.1) + side * 0.76)
      if (abs(this.lean) > 0.49 || !this.floor) {
        this.action = ''
        this.impact = 0.8
        this.event('toast', 'Balance lost')
      } else if (this.age >= 2 && this.age - dt < 2) this.event('balance')
      return
    }
    if (this.action === 'Net') {
      const b = this.edge
      if (!b || !blocks.includes(b)) {
        this.action = ''
        return
      }
      if (k.KeyC) {
        this.action = ''
        this.cool = 0.35
        this.vy = -1
        return
      }
      this.netTurn = Math.atan2(sin(this.yaw - this.face), cos(this.yaw - this.face))
      if (this.jump > 0) {
        this.jump = 0
        this.action = ''
        this.cool = 0.25
        const away = abs(this.netTurn) > 1.05
        const lx = away ? -sin(this.yaw) : this.nx
        const lz = away ? -cos(this.yaw) : this.nz
        this.vx = lx * (away ? 6.8 : 5.6)
        this.vz = lz * (away ? 6.8 : 5.6)
        this.vy = 7.8
        this.refreshAirJumps()
        this.event('toast', 'Net leap')
        return
      }
      const climbSpd = this.sprint ? 4.4 : 3.2
      const latSpd = this.sprint ? 3.4 : 2.5
      const slide = side * dt * latSpd * Math.sign(cos(this.netTurn) || 1)
      if (this.nz) {
        this.x = this.grip.x = clamp(
          this.x + this.nz * slide,
          b.x - b.w / 2 + 0.22,
          b.x + b.w / 2 - 0.22,
        )
      }
      if (this.nx) {
        this.z = this.grip.z = clamp(
          this.z - this.nx * slide,
          b.z - b.d / 2 + 0.22,
          b.z + b.d / 2 - 0.22,
        )
      }
      this.y += fw * climbSpd * dt
      if (this.y >= b.y - 0.55 && fw > 0) {
        this.action = 'Pull-up'
        this.beginPath()
        return
      }
      if (this.y <= bottom(b) + 0.04 && fw < 0) {
        this.y = bottom(b)
        this.action = ''
        this.cool = 0.25
        return
      }
      this.y = clamp(this.y, bottom(b), b.y - 0.55)
      if (abs(fw) > 0 || abs(side) > 0) {
        this.stride += dt * climbSpd
        if (this.stride > 0.9) {
          this.stride = 0
          this.event('step', b)
        }
      }
      return
    }
    if (this.action === 'Prone') {
      if (!this.floor) {
        this.action = ''
        this.proneRoll = 0
      } else if (this.jump > 0) {
        this.jump = 0
        this.toggleProne(blocks)
      }
    }
    if (this.floor) {
      this.refreshAirJumps()
      this.grace = 0.1
      this.airTime = 0
      this.wall = null
    } else {
      this.grace = max(0, this.grace - dt)
      this.airTime += dt
    }
    if (!this.flight && !this.action && this.cool <= 0 && this.interact(blocks))
      return
    if (this.jump > 0 && !this.flight) {
      if (this.grace > 1e-8 && !this.action) {
        this.vy = (k.rmb ? 8.355 : 7.4) * (1 - this.weight * 0.021)
        this.jump = this.grace = 0
        this.floor = null
        if (k.rmb) {
          this.action = 'Backflip'
          this.age = this.rot = 0
        }
      } else if (!this.action || this.action === 'Wall run') {
        const wall = blocks.find(
          (b) =>
            b.kind !== 3 &&
            b.y > this.y + 0.2 &&
            bottom(b) < this.y + 1.5 &&
            inside(b, this.x, this.z, 0.53) &&
            faceAt(this, b).gap >= 0 &&
            (b !== this.wall || this.action === 'Wall run'),
        )
        if (wall) {
          const { nx, nz } = faceAt(this, wall)
          this.vx = nx * 5 + this.vx * abs(nz)
          this.vz = nz * 5 + this.vz * abs(nx)
          this.vy = 7.4
          this.wall = wall
          this.jump = 0
          this.action = ''
          this.cool = 0.29
          this.event('toast', 'Wall kick')
        } else if (this.doubleReady && this.airTime > 0 && this.jump > 0) {
          this.jumpsLeft = max(0, (this.jumpsLeft || 1) - 1)
          this.doubleReady = this.jumpsLeft > 0
          this.jump = 0
          this.frontTime = 0.54
          const skyBoost = (this.extraJumps || 0) > 0 ? 1.2 : 1
          this.vy =
            (this.set === 'Windrunner' ? 8.2 : 7.15) *
            skyBoost *
            (1 - this.weight * 0.021)
          this.vx -= sin(this.yaw) * (skyBoost > 1 ? 1.85 : 1.15)
          this.vz -= cos(this.yaw) * (skyBoost > 1 ? 1.85 : 1.15)
          this.event(skyBoost > 1 ? 'skyjump' : 'double')
        }
      }
    }
    const rate = this.flight
      ? this.sprint
        ? 14
        : 7
      : this.action === 'Prone'
        ? this.sprint
          ? 2.6
          : 1.8
        : k.KeyC && this.floor
          ? 2
          : this.sprint
            ? 8.35
            : 4.65
    let scale =
        (rate *
          (this.surge > 0 ? 1.38 : 1) *
          (this.speedMult || 1) *
          (1 - this.weight * 0.036)) /
        max(1, hypot(fw, side)),
      dx = (side * cos(this.yaw) - fw * sin(this.yaw)) * scale,
      dz = (-fw * cos(this.yaw) - side * sin(this.yaw)) * scale
    if (this.action === 'Prone' && this.proneRoll > 0) {
      this.vx = this.proneRollDir * cos(this.face) * 4.1
      this.vz = -this.proneRollDir * sin(this.face) * 4.1
    } else if (this.action === 'Cartwheel' || this.action === 'Roll') {
      const cart = this.action === 'Cartwheel'
      if (cart) {
        this.vx = this.dir * cos(this.face) * 2.75
        this.vz = -this.dir * sin(this.face) * 2.75
      } else {
        const drag = Math.exp(-dt * 0.26)
        this.vx *= drag
        this.vz *= drag
      }
      if (this.age >= (cart ? 1.06 : 0.6)) {
        this.action = ''
        this.impact = 0.6
      }
    } else {
      if (this.dashTime <= 0) {
        if (!this.floor && !this.flight && side && this.speed > 1.5) {
          const turn = clamp(yawChange, -0.32, 0.32)
          const steer = side * turn < 0
          const change =
            turn * (steer ? 0.89 : 0.32) - side * dt * (fw ? 0.64 : 1.55)
          const old = this.speed,
            next = min(max(10.4, old), old + (steer ? abs(turn) * 0.84 : 0))
          const vx = this.vx,
            vz = this.vz
          this.vx = ((vx * cos(change) + vz * sin(change)) * next) / old
          this.vz = ((vz * cos(change) - vx * sin(change)) * next) / old
        } else if (this.floor || this.flight || fw || side) {
          const ground = this.floor || this.flight,
            stop = !fw && !side
          const turning = this.vx * dx + this.vz * dz <= 0
          const delta = hypot(dx - this.vx, dz - this.vz)
          let a = ground
            ? stop
              ? 82
              : turning
                ? 69
                : this.sprint
                  ? 37
                  : 47
            : 7.5
          if (this.carry > 0 && !stop) a *= 0.32
          if (!ground && this.speed > rate && !turning) a *= 0.08
          const u = min(
            1 - Math.exp(-dt * (ground ? (stop ? 44 : 26) : 15)),
            (a * dt) / max(0.001, delta),
          )
          this.vx += (dx - this.vx) * u
          this.vz += (dz - this.vz) * u
          if (stop && this.speed < 0.07) this.vx = this.vz = 0
        }
      }
      if (!this.action || this.action === 'Prone') {
        let turn = this.yaw - this.face
        const turnRate = this.action === 'Prone' ? 7 : 18
        this.face += Math.atan2(sin(turn), cos(turn)) * min(1, dt * turnRate)
      }
    }
    if (this.action === 'Backflip')
      this.rot = min(PI * 2, this.rot + dt * (k.KeyC ? 10.7 : 7.58))
    if (this.action === 'Wall run') {
      if (
        this.age > 1.15 * (this.set === 'Windrunner' ? 1.25 : 1) ||
        !k.KeyE ||
        !inside(this.wall, this.x, this.z, 0.65)
      )
        this.action = ''
      else {
        this.vy -= dt * 2.2
        if (this.nx) this.vx = 0
        else this.vz = 0
      }
    }
    if (this.flight) this.vy = (+!!k.Space - !!k.KeyC) * rate
    else if (this.action !== 'Wall run') {
      const gravity = abs(this.vy) < 0.85 ? 13.8 : this.vy > 0 ? 20 : 24.5
      this.vy = max(-35, this.vy - gravity * dt)
    }
    this.integrate(dt, blocks)
    if (this.floor && !this.flight && this.speed > 0.6) {
      this.stride += this.speed * dt
      if (this.stride > 1.42 + this.speed * 0.057) {
        this.stride = 0
        this.event('step', this.floor)
      }
    }
  }
  integrate(dt, blocks) {
    const last = this.floor,
      prev = this.y,
      face = this.face ?? this.yaw
    let crouch = !!(this.keys.KeyC && last)
    if (!crouch && last) {
      for (const b of blocks) {
        if (b.h <= 0.16 || !inside(b, this.x, this.z, 0.19)) continue
        const bot = bottom(b)
        if (bot >= prev + 1.3 && bot < prev + 1.86) {
          crouch = true
          break
        }
      }
    }
    const head =
      this.action === 'Prone'
        ? 0.52
        : this.action === 'Roll'
          ? 1.18
          : crouch
            ? 1.35
            : 1.86
    let x = this.x + this.vx * dt,
      z = this.z + this.vz * dt,
      y = prev + this.vy * dt
    this.floor = null
    // Axis-separated anatomical horizontal resolution (X then Z)
    for (const b of blocks) {
      if (b.h <= 0.16) continue
      const ext = bodyExtents(b, prev, head, face)
      if (!ext) continue
      const hx = b.w / 2 + ext.rx,
        hz = b.d / 2 + ext.rz
      if (abs(this.z - b.z) < hz - 0.0005 && abs(x - b.x) < hx) {
        const dx = this.x - b.x
        if (abs(dx) >= hx - 0.002) {
          x = b.x + (dx >= 0 ? hx : -hx)
          this.vx = 0
        } else if (
          this.vx !== 0 &&
          Math.sign(this.vx) !== Math.sign(dx || this.vx)
        ) {
          x = this.x
          this.vx = 0
        }
      }
      if (abs(x - b.x) < hx - 0.0005 && abs(z - b.z) < hz) {
        const dz = this.z - b.z
        if (abs(dz) >= hz - 0.002) {
          z = b.z + (dz >= 0 ? hz : -hz)
          this.vz = 0
        } else if (
          this.vz !== 0 &&
          Math.sign(this.vz) !== Math.sign(dz || this.vz)
        ) {
          z = this.z
          this.vz = 0
        }
      }
    }
    // Vertical resolution (head-radius ceiling + floor support)
    for (const b of blocks) {
      const bot = bottom(b)
      if (
        inside(b, x, z, 0.19) &&
        prev + head <= bot + 0.002 &&
        y + head > bot
      ) {
        y = bot - head
        this.vy = min(0, this.vy)
      }
      if (!inside(b, x, z)) continue
      if (
        (prev >= b.y - 0.001 && y <= b.y && this.vy <= 0) ||
        (b.h <= 0.16 && prev >= bot - 0.001 && y < b.y && this.vy <= 0)
      ) {
        if (!this.floor || b.y >= y) {
          y = b.y
          this.floor = b
        }
      }
    }
    // 3-pass anatomical 3D MTV depenetration with pinch-gap escape
    // Prevents phasing into cubes from diagonal jumps, leg grazes, or dropping into narrow slits
    for (let pass = 0; pass < 3; pass++) {
      let pushPosX = null,
        pushNegX = null,
        pushPosZ = null,
        pushNegZ = null
      for (const b of blocks) {
        if (b.h <= 0.16) continue
        const ext = bodyExtents(b, y, head, face)
        if (!ext) continue
        const bot = bottom(b)
        const hx = b.w / 2 + ext.rx,
          hz = b.d / 2 + ext.rz
        const dx = x - b.x,
          dz = z - b.z
        const penX = hx - abs(dx),
          penZ = hz - abs(dz)
        if (penX <= 0 || penZ <= 0) continue
        const penTop = b.y - y,
          penBot = y + head - bot
        if (
          prev >= b.y - 0.06 &&
          this.vy <= 0 &&
          penTop <= 0.14 &&
          penTop < min(penX, penZ) &&
          inside(b, x, z, 0.14)
        ) {
          y = b.y
          this.floor = b
          continue
        }
        if (
          prev + head <= bot + 0.06 &&
          this.vy > 0 &&
          penBot <= 0.12 &&
          penBot < min(penX, penZ)
        ) {
          y = bot - head
          this.vy = 0
          continue
        }
        if (penX < penZ) {
          const sx = dx >= 0 ? 1 : -1
          x = b.x + sx * hx
          if (this.vx * sx < 0) this.vx = 0
          if (sx > 0) pushPosX = b
          else pushNegX = b
        } else {
          const sz = dz >= 0 ? 1 : -1
          z = b.z + sz * hz
          if (this.vz * sz < 0) this.vz = 0
          if (sz > 0) pushPosZ = b
          else pushNegZ = b
        }
      }
      // Pinch detection: squeezed simultaneously from opposite sides (gap narrower than body)
      if (pushPosX && pushNegX) {
        const lower = pushPosX.y <= pushNegX.y ? pushPosX : pushNegX
        const zExt = bodyExtents(lower, y, head, face)?.rz ?? 0.22
        const penZOut = lower.d / 2 + zExt - abs(z - lower.z)
        const penUp = lower.y - y
        if (penUp >= 0 && penUp <= 0.65 && penUp <= penZOut) {
          y = lower.y
          this.vy = 0
          this.floor = lower
          x = clamp(x, lower.x - lower.w / 2 + 0.02, lower.x + lower.w / 2 - 0.02)
        } else {
          const sz = z >= lower.z ? 1 : -1
          z = lower.z + sz * (lower.d / 2 + zExt + 0.01)
          if (this.vz * sz < 0) this.vz = 0
        }
      }
      if (pushPosZ && pushNegZ) {
        const lower = pushPosZ.y <= pushNegZ.y ? pushPosZ : pushNegZ
        const xExt = bodyExtents(lower, y, head, face)?.rx ?? 0.22
        const penXOut = lower.w / 2 + xExt - abs(x - lower.x)
        const penUp = lower.y - y
        if (penUp >= 0 && penUp <= 0.65 && penUp <= penXOut) {
          y = lower.y
          this.vy = 0
          this.floor = lower
          z = clamp(z, lower.z - lower.d / 2 + 0.02, lower.z + lower.d / 2 - 0.02)
        } else {
          const sx = x >= lower.x ? 1 : -1
          x = lower.x + sx * (lower.w / 2 + xExt + 0.01)
          if (this.vx * sx < 0) this.vx = 0
        }
      }
    }
    this.x = x
    this.z = z
    this.y = y
    if (this.floor) {
      this.refreshAirJumps()
      this.frontTime = 0
      const b = this.floor
      // Kinetic Trampoline (kind 11): elastic vertical boost unless holding C to dampen
      if (b.kind === 11 && !this.flight && !this.keys.KeyC) {
        const boost = this.keys.Space || this.jump > 0 ? 1.18 : 1
        this.vy = clamp(max(13.2, -this.vy * 1.15) * boost, 13.2, 23)
        this.floor = null
        this.jump = 0
        this.grace = 0
        this.action = ''
        this.bounceCount = (this.bounceCount || 0) + 1
        this.event('bounce', b)
        return
      }
      if (!last && !this.flight) {
        this.impact = min(1, -this.vy / 8)
        if (-this.vy > 3) {
          this.event('impact', b)
          this.landing++
          this.impactSpeed = -this.vy
        }
        if (this.action === 'Backflip') {
          this.action = ''
          if (this.rot < 5.55) return this.event('fail', 'Under-rotated')
          this.event('flip')
        }
        if (this.action === 'Wall run') this.action = ''
        if (
          (this.vy < -13.8 || (this.vy < -10.65 && this.brace > 0)) &&
          b.kind !== 7 &&
          b.kind !== 11 &&
          !this.skyfall
        ) {
          if (!this.keys.KeyC && !this.brace)
            return this.event('fail', 'Heavy landing · Hold C to roll')
          // A late brace redirects part of the vertical kinetic energy.
          const v = this.speed,
            out = min(14, hypot(v, -this.vy * (this.brace > 0 ? 0.5 : 0.28)))
          this.vx = out * (v > 0.5 ? this.vx / v : -sin(this.yaw))
          this.vz = out * (v > 0.5 ? this.vz / v : -cos(this.yaw))
          this.face = Math.atan2(-this.vx, -this.vz)
          this.carry = 0.86
          this.action = 'Roll'
          this.event('roll')
          this.age = 0
        }
      }
      this.vy = 0
      if (!this.flight && last !== b) this.event('land', b)
    } else if (this.action === 'Cartwheel') this.action = ''
    if (this.y < (this.voidFloor ?? -5)) this.event('fail', 'Missed landing')
  }
}
