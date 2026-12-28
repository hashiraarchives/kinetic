import { T, group, box, oval, mesh, scene } from './world.js'
import { profiles } from './profileService.js'
import { settings } from './settings.js'

const { sin, cos, atan2, min } = Math

function makeGhostMesh() {
  const root = group(0, 0, 0, scene)
  root.visible = false
  const bodyMat = new T.MeshBasicMaterial({
    color: 0x56f7e8,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  })
  const coreMat = new T.MeshBasicMaterial({
    color: 0xdffeff,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  })
  const hip = group(0, 0.9, 0, root)
  box(0, 0.32, 0, 0.42, 0.58, 0.24, bodyMat, hip, false)
  oval(0, 0.8, 0, 0.16, 0.19, 0.16, coreMat, hip)
  const limbs = []
  for (const s of [-1, 1]) {
    const leg = group(s * 0.12, 0, 0, hip)
    box(0, -0.44, 0, 0.14, 0.84, 0.16, bodyMat, leg, false)
    const arm = group(s * 0.27, 0.52, 0, hip)
    box(0, -0.28, 0, 0.11, 0.56, 0.12, bodyMat, arm, false)
    limbs.push({ s, leg, arm })
  }
  const ring = mesh(
    new T.TorusGeometry(0.42, 0.032, 6, 24),
    coreMat,
    0,
    0.05,
    0,
    root,
    false,
  )
  ring.rotation.x = -Math.PI / 2
  return { root, hip, limbs, ring }
}

const r2 = (n) => Math.round(n * 100) / 100

export class GhostSystem {
  mesh = makeGhostMesh()
  track = ''
  recording = []
  splits = []
  playback = null
  sampleTimer = 0
  phase = 0

  key(track) {
    return (
      'kinetic.ghost.1.' +
      (profiles.current?.name || 'guest').toLowerCase() +
      '.' +
      track
    )
  }

  load(track) {
    try {
      const raw = JSON.parse(localStorage.getItem(this.key(track)) || 'null')
      if (
        raw &&
        Array.isArray(raw.frames) &&
        raw.frames.length >= 2 &&
        Number.isFinite(raw.time)
      )
        return raw
    } catch {}
    return null
  }

  start(track) {
    this.track = track
    this.recording = []
    this.splits = []
    this.sampleTimer = 0
    this.phase = 0
    this.playback = this.load(track)
    this.mesh.root.visible = false
  }

  stop() {
    this.track = ''
    this.recording = []
    this.splits = []
    this.playback = null
    this.mesh.root.visible = false
  }

  record(time, p, dt) {
    if (!this.track) return
    this.sampleTimer -= dt
    if (this.sampleTimer <= 0 || !this.recording.length) {
      this.sampleTimer = 0.08
      if (this.recording.length < 3600) {
        this.recording.push([
          r2(time),
          r2(p.x),
          r2(p.y),
          r2(p.z),
          r2(p.face),
          r2(p.speed),
        ])
      }
    }
    this.updatePlayback(time, dt)
  }

  checkpoint(index, time) {
    this.splits[index] = r2(time)
    const pbSplit = this.playback?.splits?.[index]
    if (!Number.isFinite(pbSplit)) return null
    return time - pbSplit
  }

  formatDelta(delta) {
    if (delta == null || !Number.isFinite(delta)) return ''
    const sign = delta > 0 ? '+' : ''
    return sign + delta.toFixed(2) + 's'
  }

  finish(time, isBest) {
    const prevTime = this.playback?.time
    const delta = Number.isFinite(prevTime) ? time - prevTime : null
    if (this.track && (isBest || !this.playback) && this.recording.length >= 2) {
      const data = {
        time: r2(time),
        splits: this.splits.slice(),
        frames: this.recording.slice(),
      }
      try {
        localStorage.setItem(this.key(this.track), JSON.stringify(data))
      } catch {}
      this.playback = data
    }
    this.mesh.root.visible = false
    return delta
  }

  updatePlayback(time, dt) {
    const data = this.playback
    if (!data || !settings.data.ghost || !this.track) {
      this.mesh.root.visible = false
      return
    }
    const frames = data.frames
    if (time > frames.at(-1)[0] + 0.5) {
      this.mesh.root.visible = false
      return
    }
    let idx = 0
    let lo = 0,
      hi = frames.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (frames[mid][0] <= time) lo = mid
      else hi = mid - 1
    }
    idx = lo
    const a = frames[idx]
    const b = frames[min(frames.length - 1, idx + 1)]
    const span = b[0] - a[0]
    const u = span > 0.0001 ? min(1, Math.max(0, (time - a[0]) / span)) : 0
    const x = a[1] + (b[1] - a[1]) * u
    const y = a[2] + (b[2] - a[2]) * u
    const z = a[3] + (b[3] - a[3]) * u
    const dyaw = atan2(sin(b[4] - a[4]), cos(b[4] - a[4]))
    const yaw = a[4] + dyaw * u
    const spd = a[5] + (b[5] - a[5]) * u

    this.mesh.root.visible = true
    this.mesh.root.position.set(x, y, z)
    this.mesh.root.rotation.y = yaw
    this.phase += dt * (5 + spd * 1.4)
    const run = min(1, spd / 5)
    for (const { s, leg, arm } of this.mesh.limbs) {
      const stride = s * sin(this.phase) * run
      leg.rotation.x = stride * 0.78
      arm.rotation.x = -stride * 0.85
    }
    this.mesh.ring.rotation.z = time * 2.2
  }
}
