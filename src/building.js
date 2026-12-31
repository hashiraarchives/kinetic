import { profiles } from './profileService.js'
import { T, group, box, dark, orange, white, tile, batchGroup } from './world.js'
import { inside } from './physics.js'
import { items, valid, piece, parseCourse, encodeCourseHash } from './course.js'
export { items, parseCourse, encodeCourseHash }
const DRAFT_KEY = 'kinetic.draft.v1'
const V = T.Vector3
const snap = (x) => Math.round(x * 2) / 2
function bounds(b) {
  return new T.Box3(
    new V(b.x - b.w / 2, b.y - b.h, b.z - b.d / 2),
    new V(b.x + b.w / 2, b.kind === 9 ? b.y + 3.5 : b.y, b.z + b.d / 2),
  )
}
function model(b, parent, ghost, finish = false) {
  const g = group(b.x, b.y - b.h, b.z, parent),
    [, w, h, d] = items[b.kind]
  g.rotation.y = (b.q * Math.PI) / 2
  const put = (x, y, z, a, l, c, color) =>
    box(x, y, z, a, l, c, ghost || color, g, !ghost)
  const accent =
    b.kind === 7
      ? 0x36dcb0
      : b.kind === 8
        ? 0x46cfff
        : b.kind === 9
          ? finish
            ? 0xff733b
            : 0x34f3ba
          : orange
  if (b.kind === 3) {
    for (let s of [-1, 1]) put(s * 1.37, 0.5, 0, 0.09, 1, 0.12, dark)
    put(0, 0.94, 0, 3, 0.12, 0.16, orange)
    put(0, 0.46, 0, 3, 0.065, 0.075, dark)
  } else if (b.kind === 9) {
    put(0, 0.05, 0, 3, 0.1, 1, accent)
    for (let s of [-1, 1]) put(s * 1.43, 1.75, 0, 0.14, 3.5, 0.24, dark)
    put(0, 3.45, 0, 3, 0.22, 0.25, accent)
    for (let i = -4; i <= 4; i++)
      put(i * 0.3, 3.45, 0.14, 0.16, 0.2, 0.04, finish ? white : dark)
  } else if (b.kind === 10) {
    // Vertical Rope Climbing Net (frame + woven criss-cross rope grid)
    for (let s of [-1, 1]) {
      put(s * (w / 2 - 0.08), h / 2, 0, 0.16, h, 0.22, dark)
      put(0, s > 0 ? h - 0.08 : 0.08, 0, w, 0.16, 0.22, dark)
    }
    for (let rx = -w / 2 + 0.55; rx <= w / 2 - 0.55; rx += 0.58)
      put(rx, h / 2, 0, 0.055, h - 0.2, 0.055, 0xd4a96a)
    for (let ry = 0.5; ry <= h - 0.4; ry += 0.56)
      put(0, ry, 0, w - 0.2, 0.055, 0.055, 0xd4a96a)
    put(0, h - 0.02, 0, w, 0.06, 0.24, orange)
  } else if (b.kind === 11) {
    // Kinetic Spring Trampoline (dark frame, glowing bounce coils & pad)
    for (let s of [-1, 1]) {
      put(s * (w / 2 - 0.12), 0.15, 0, 0.24, 0.3, d, dark)
      put(0, 0.15, s * (d / 2 - 0.12), w - 0.48, 0.3, 0.24, dark)
      put(s * (w / 2 - 0.06), 0.33, 0, 0.14, 0.03, d, 0x48f5d6)
      put(0, 0.33, s * (d / 2 - 0.06), w - 0.28, 0.03, 0.14, 0x48f5d6)
    }
    put(0, 0.24, 0, w - 0.48, 0.14, d - 0.48, 0x1e2b40)
    put(0, 0.34, 0, w - 0.85, 0.02, d - 0.85, orange)
    put(0, 0.37, 0, w - 1.5, 0.02, d - 1.5, 0x48f5d6)
  } else {
    put(
      0,
      h / 2,
      0,
      w,
      h,
      d,
      b.kind === 2 ? tile : b.kind === 7 ? 0x197d74 : dark,
    )
    put(0, h - 0.055, d / 2 + 0.015, w, 0.092, 0.02, accent)
    put(0, h - 0.055, -d / 2 - 0.015, w, 0.092, 0.02, accent)
    for (let s of [-1, 1])
      put(s * (w / 2 - 0.06), h + 0.022, 0.0, 0.1, 0.016, d, accent)
    if (b.kind === 6)
      for (let i = -3; i <= 3; i++)
        for (let s of [-1, 1])
          put(i * 0.55, 2, d / 2 + 0.03, 0.115, 0.45, 0.04, orange).rotation.z =
            s * 0.78
    if (b.kind === 8 || b.kind === 7)
      for (let s of [-1, 1])
        put(0, h + 0.022, s * (d / 2 - 0.055), w - 0.24, 0.016, 0.1, accent)
    if (b.kind === 8)
      for (let i = 0; i < 2; i++)
        put(0, h + 0.035, 0, i ? 0.15 : 0.83, 0.018, i ? 0.83 : 0.15, white)
  }
  return g
}
export class Builder {
  root = group()
  base = { x: 0, y: 0, z: 0, w: 48, h: 1, d: 48 }
  pieces = []
  history = []
  future = []
  dirty = false
  slot = 1
  q = 0
  material = new T.MeshBasicMaterial({
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  })
  constructor() {
    box(0, -0.52, 0, 48, 1, 48, dark, this.root)
    let mat = tile.clone()
    mat.map = tile.map.clone()
    mat.map.wrapS = mat.map.wrapT = T.RepeatWrapping
    mat.map.repeat.set(24, 24)
    box(0, -0.025, 0, 48, 0.05, 48, mat, this.root)
    this.grid = new T.GridHelper(48, 48, 0xff702c, 0x777982)
    this.grid.position.y = 0.008
    this.root.add(this.grid)
    this.objects = group(0, 0, 0, this.root)
    this.outline = new T.Box3Helper(new T.Box3(), 0xffffff)
    this.root.add(this.outline)
    try {
      const draft = localStorage.getItem(DRAFT_KEY)
      if (draft) {
        this.pieces = parseCourse(draft)
        this.dirty = this.pieces.length > 0
        this.rebuild()
      } else if (profiles.current.courses.length) this.load()
    } catch {}
  }
  get blocks() {
    return [this.base, ...this.pieces]
  }
  get gates() {
    return this.pieces.filter((b) => b.kind === 9)
  }
  select(n) {
    this.slot = n
    if (this.ghost) this.root.remove(this.ghost)
    this.ghost = null
    this.target = this.candidate = null
    this.outline.visible = false
    if (n > 1) {
      this.ghost = model(piece(n, 0, 0, 0, this.q), this.root, this.material)
      this.ghost.visible = false
    }
  }
  rotate() {
    this.q = (this.q + 1) % 4
    if (this.ghost) this.ghost.rotation.y = (this.q * Math.PI) / 2
  }
  aim(cam, p) {
    this.grid.visible = this.slot > 1
    this.outline.visible = false
    if (!this.ghost) return
    const ray = new T.Ray(cam.position, cam.getWorldDirection(new V()))
    let hit,
      nearest = Infinity,
      surface
    for (const b of this.blocks) {
      const point = ray.intersectBox(bounds(b), new V())
      if (!point) continue
      let dist = point.distanceTo(cam.position)
      if (dist < nearest && point.distanceTo(new V(p.x, p.y + 1.5, p.z)) < 16) {
        nearest = dist
        hit = point
        surface = b
      }
    }
    this.target = null
    this.candidate = null
    this.ghost.visible = false
    if (!hit) return
    let b = piece(this.slot, snap(hit.x), surface.y, snap(hit.z), this.q)
    if (surface !== this.base) {
      this.target = surface
      this.outline.visible = true
      this.outline.box.copy(bounds(surface))
      if (Math.abs(hit.y - surface.y) > 0.001) {
        b.y = surface.y - surface.h + b.h
        if (Math.abs(Math.abs(hit.x - surface.x) - surface.w / 2) < 0.001)
          b.x = hit.x + (Math.sign(hit.x - surface.x) * b.w) / 2
        else b.z = hit.z + (Math.sign(hit.z - surface.z) * b.d) / 2
      }
    }
    const ok =
      valid(b, this.pieces) &&
      !(inside(b, p.x, p.z, 0.25) && p.y + 1.85 > b.y - b.h && p.y < b.y)
    this.material.color.set(ok ? 0x33ffcf : 0xff413c)
    this.ghost.position.set(b.x, b.y - b.h, b.z)
    this.ghost.visible = true
    if (ok) this.candidate = b
  }
  rebuild() {
    this.objects.clear()
    let end = this.gates[1]
    for (const b of this.pieces) {
      const g = model(b, this.objects, null, b === end)
      g.updateMatrix()
      for (const child of g.children.slice()) {
        child.updateMatrix()
        child.applyMatrix4(g.matrix)
        this.objects.add(child)
      }
      this.objects.remove(g)
    }
    batchGroup(this.objects)
  }
  pushHistory() {
    this.history.push(this.serialize())
    if (this.history.length > 50) this.history.shift()
    this.future.length = 0
  }
  saveDraft() {
    try {
      if (this.pieces.length) localStorage.setItem(DRAFT_KEY, this.serialize())
      else localStorage.removeItem(DRAFT_KEY)
    } catch {}
  }
  undo() {
    if (!this.history.length) return 'Nothing to undo'
    this.future.push(this.serialize())
    this.pieces = parseCourse(this.history.pop())
    this.dirty = true
    this.rebuild()
    this.saveDraft()
    return 'Undo · ' + this.pieces.length + ' pieces'
  }
  redo() {
    if (!this.future.length) return 'Nothing to redo'
    this.history.push(this.serialize())
    this.pieces = parseCourse(this.future.pop())
    this.dirty = true
    this.rebuild()
    this.saveDraft()
    return 'Redo · ' + this.pieces.length + ' pieces'
  }
  edit(place) {
    if (place) {
      if (!this.candidate) return 'Aim at a clear surface · Two gates maximum'
      this.pushHistory()
      this.pieces.push(this.candidate)
    } else {
      if (!this.target) return 'Aim at a placed piece'
      this.pushHistory()
      this.pieces.splice(this.pieces.indexOf(this.target), 1)
    }
    this.dirty = true
    this.rebuild()
    this.saveDraft()
  }
  serialize() {
    return JSON.stringify({
      version: 1,
      pieces: this.pieces.map(({ kind, x, y, h, z, q }) => [
        kind,
        x,
        +(y - h).toFixed(6),
        z,
        q,
      ]),
    })
  }
  shareUrl(baseUrl) {
    return (baseUrl || '') + encodeCourseHash(this.serialize())
  }
  save(title = 'My course') {
    profiles.course(title, this.serialize())
    this.dirty = false
    try {
      localStorage.removeItem(DRAFT_KEY)
    } catch {}
  }
  load(str = profiles.current.courses[0]?.json) {
    if (!str) throw Error('No saved course yet')
    this.pieces = parseCourse(str)
    this.history.length = 0
    this.future.length = 0
    this.dirty = false
    this.rebuild()
  }
  export() {
    const url = URL.createObjectURL(
        new Blob([this.serialize()], { type: 'application/json' }),
      ),
      a = document.createElement('a')
    a.href = url
    a.download = 'kinetic-course.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
