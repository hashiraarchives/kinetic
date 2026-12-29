import {
  T,
  box,
  group,
  mesh,
  texture,
  batchGroup,
  sky,
  sun,
  scene,
  dark,
} from './world.js'
import { hubConfig } from './hubEvents.js'
export const anchors = [],
  pads = [],
  steps = []
export const pedestal = { x: 0, y: 0, z: 16 }
const trim = new T.MeshBasicMaterial({ color: 0xffa552 }),
  mint = new T.MeshBasicMaterial({ color: 0x64ffdb }),
  stone = 0xb7acac,
  slate = 0x504959
const props = {},
  banners = []
function label(parent, text, x, y, z, size, fg = '#fff4de', angle = 0) {
  const map = texture((c, n) => {
    c.fillStyle = '#151b30'
    c.fillRect(0, 0, n, n)
    c.fillStyle = fg
    c.textAlign = 'center'
    c.scale(1, 4)
    c.font = '900 italic 85px Arial'
    c.fillText(text, 256, 94, 462)
  })
  let sign = mesh(
    new T.PlaneGeometry(size, size / 4),
    new T.MeshBasicMaterial({ map, side: T.DoubleSide }),
    x,
    y,
    z,
    parent,
    false,
  )
  sign.rotation.y = angle
  return sign
}
export function construct(hub, blocks) {
  const part = (x, y, z, w, h, d, c) => box(x, y, z, w, h, d, c, hub)
  function slab(x, y, z, w, d, h = 0.55, c = stone) {
    blocks.push({ x, y, z, w, d, h })
    part(x, y - h / 2, z, w, h, d, c)
    for (let s of [-1, 1]) {
      part(x, y - 0.12, z + (s * d) / 2, w, 0.07, 0.025, trim)
      part(x + (s * w) / 2, y - 0.12, z, 0.025, 0.07, d, trim)
    }
  }
  function post(x, h, z, w = 1.1) {
    slab(x, h, z, w, w, h, slate)
    part(x, 0.32, z, w + 0.16, 0.62, w + 0.16, stone)
  }
  function arch(x, z, w, h) {
    for (let s of [-1, 1]) post(x + s * w * 0.5, h, z)
    slab(x, h + 0.5, z, w + 1.6, 2, 0.5)
    const hoop = mesh(
      new T.TorusGeometry(w * 0.5, 0.34, 6, 24, Math.PI),
      stone,
      x,
      h - w * 0.5,
      z,
      hub,
    )
    mesh(
      new T.TorusGeometry(w * 0.5 - 0.38, 0.049, 5, 24, Math.PI),
      trim,
      x,
      h - w * 0.5,
      z + 0.08,
      hub,
      false,
    )
  }
  // Outer terraces, stacked arcades and pavilions.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) arch(s * (7 + i * 8), -29, 7.6, 10 - i)
    arch(s * 23, 13, 9, 6)
    arch(s * 23, 13, 6, 10)
    for (const z of [-24, 22]) {
      post(s * 28, 7, z, 4)
      slab(s * 28, 7.5, z, 6, 6)
      for (let i = 0; i < 3; i++) {
        let a = s * 28 - s * (4.5 + i * 3.25)
        slab(a, 5.7 - i * 1.84, z, 2.7, 2.7)
        anchors.push([a, 5.7 - i * 1.84, z])
      }
      anchors.push([s * 28, 7.5, z])
      for (const dx of [-1, 1])
        for (const dz of [-1, 1])
          part(s * 28 + dx * 2.6, 9.2, z + dz * 2.6, 0.23, 3.4, 0.23, slate)
      slab(s * 28, 11, z, 6, 6)
      mesh(new T.ConeGeometry(3.5, 3.9, 4), slate, s * 28, 13, z, hub)
      part(s * 28, 15, z, 0.13, 1, 0.13, trim)
    }
    for (let i = 0; i < 4; i++) {
      const x = s * (15 + i * 3.5),
        y = 0.96 + i * 0.9
      slab(x, y, 7, 3.6, 4, y)
      anchors.push([x, y, 7.8])
    }
    for (let dx of [-2.7, 2.7])
      for (let dz of [-2, 2]) post(s * 19 + dx, 4, 1 + dz, 0.43)
    slab(19 * s, 4.45, 1, 6.8, 5.2, 0.46, slate)
    part(19 * s, 4.41, 1, 5.9, 0.08, 4.7, stone)
    label(hub, s < 0 ? 'WARDROBE' : 'FORGE', 19 * s, 3.42, 3.25, 5)
    anchors.push([s * 19, 4.45, 1], [s * 20.7, 0, 2])
  }
  label(hub, 'E   •   ARMORY', 19, 2, 1, 3)
  part(19, 0.56, 1, 3, 1.1, 1, dark)
  part(19, 1.17, 1, 3.2, 0.14, 1.1, trim)
  for (let i = -1; i <= 1; i++) {
    part(19 + i, 1.61, 1, 0.075, 0.97, 0.075, stone)
    part(19 + i, 2.1, 1, 0.6, 0.29, 0.28, slate)
  }
  // Start in the east, circle the far skyline, finish on the western overlook.
  const route = [
    [3.35, 0, -0.5],
    [8.75, 1.15, -4.3],
    [13.7, 2.65, -7.8],
    [17, 4.05, -11],
    [21, 5.65, -15.5],
    [18, 7.05, -19],
    [13, 8.55, -22],
    [8, 9.8, -22],
    [3, 10.9, -22],
    [-2, 10.9, -22],
    [-7, 10.9, -22],
    [-12, 9.6, -22],
    [-17, 8.4, -19],
    [-20, 7.1, -12.8],
    [-19, 6, -6.8],
    [-19, 4.45, 0],
  ]
  for (const [i, [x, y, z]] of route.entries()) {
    steps.push({ x, y, z })
    if (i > 0 && i < route.length - 1) {
      const tower = i === 4 || i === 12
      if (i === 8) slab(0.5, y, z, 8, 3.4)
      else if (i !== 9)
        slab(
          x,
          y,
          z,
          tower ? 4 : 3.35,
          tower ? 4 : 3.35,
          tower ? y : 0.58,
          tower ? slate : stone,
        )
      if (i % 3 !== 0) anchors.push([x, y, z])
    }
    if (i % 3 === 0) {
      const index = pads.length,
        finish = i === 15,
        col = finish ? 0xffb247 : index ? 0x73dfff : 0x43efb4
      pads.push({
        x,
        y,
        z,
        yaw: finish ? 0 : Math.atan2(x - route[i + 1][0], z - route[i + 1][2]),
      })
      const light = new T.MeshBasicMaterial({ color: col })
      mesh(
        new T.CylinderGeometry(1.32, 1.32, 0.04, 32),
        dark,
        x,
        y + 0.025,
        z,
        hub,
      )
      mesh(
        new T.TorusGeometry(1.21, 0.069, 6, 36),
        light,
        x,
        y + 0.074,
        z,
        hub,
        false,
      ).rotation.x = Math.PI / 2
      for (let j = -1; j <= 1; j++)
        part(x + j * 0.26, y + 0.06, z, 0.135, 0.04, 0.86, light).rotation.y =
          -0.34
      const sign = label(
        hub,
        index === 0 ? 'START' : finish ? 'FINISH' : 'CP 0' + index,
        x,
        y + 1.48,
        z,
        2.04,
        '#' + col.toString(16),
      )
      banners.push(sign)
    }
  }
  // The pedestal faces spawn, across the court from the mode portals.
  for (let s of [-1, 1]) {
    post(5 * s, 5, 18, 0.56)
    post(7 * s, 3, 15, 0.52)
    slab(5 * s, 1.55, 13, 3, 3)
    anchors.push([s * 5, 1.55, 13], [s * 7, 3, 15], [s * 5, 5.6, 18])
  }
  slab(0, 5.6, 18, 11, 2.2, 0.6)
  anchors.push([0, 5.6, 18])
  label(hub, 'EVENT PLAZA', 0, 4.42, 17.6, 6, '#ffe599', Math.PI)
  for (const rad of [2.3, 4.6, 8])
    mesh(
      new T.TorusGeometry(rad, 0.063, 5, 48),
      trim,
      0,
      0.039,
      16,
      hub,
      false,
    ).rotation.x = Math.PI / 2
  part(0, 0.35, 16, 1.4, 0.7, 1.4, slate)
  mesh(new T.OctahedronGeometry(0.55), trim, 0, 1.37, 16, hub, false)
  for (const s of [-1, 1])
    for (const [x, z] of [
      [2, 7],
      [10, 10],
      [8, -13],
      [13, -17],
      [14, -4],
      [21, 17],
      [28, 10],
      [28, -4],
      [30, -18],
      [11, 23],
      [2, 21],
      [6, -25],
      [24, -25],
      [12, 17],
    ])
      anchors.push([s * x, 0, z])

  // === EXPANDED HUB WINGS ===
  const addRail = (rx, rz, rw, rd) => {
    blocks.push({ x: rx, y: 1, z: rz, w: rw, d: rd, h: 1, kind: 3 })
    part(rx, 0.94, rz, rw, 0.1, rd, trim)
    if (rw > rd) {
      for (const s of [-1, 1])
        part(rx + s * (rw / 2 - 0.14), 0.46, rz, 0.08, 0.92, 0.08, dark)
    } else {
      for (const s of [-1, 1])
        part(rx, 0.46, rz + s * (rd / 2 - 0.14), 0.08, 0.92, 0.08, dark)
    }
  }
  const addMat = (mx, mz, mw = 4.5, md = 4.5) => {
    blocks.push({ x: mx, y: 0.14, z: mz, w: mw, d: md, h: 0.14, kind: 7 })
    part(mx, 0.07, mz, mw, 0.14, md, 0x197d74)
    for (const s of [-1, 1]) {
      part(mx, 0.145, mz + s * (md / 2 - 0.08), mw, 0.02, 0.12, mint)
      part(mx + s * (mw / 2 - 0.08), 0.145, mz, 0.12, 0.02, md, mint)
    }
  }
  const addTrampoline = (tx, ty, tz, tw = 3.2, td = 3.2) => {
    blocks.push({ x: tx, y: ty + 0.36, z: tz, w: tw, d: td, h: 0.36, kind: 11 })
    for (const s of [-1, 1]) {
      part(tx + s * (tw / 2 - 0.14), ty + 0.18, tz, 0.28, 0.36, td, dark)
      part(tx, ty + 0.18, tz + s * (td / 2 - 0.14), tw, 0.36, 0.28, dark)
      part(tx + s * (tw / 2 - 0.08), ty + 0.36, tz, 0.12, 0.04, td, mint)
      part(tx, ty + 0.36, tz + s * (td / 2 - 0.08), tw, 0.04, 0.12, mint)
    }
    part(tx, ty + 0.29, tz, tw - 0.45, 0.14, td - 0.45, 0x1d293e)
    part(tx, ty + 0.37, tz, tw - 0.9, 0.025, td - 0.9, trim)
    part(tx, ty + 0.38, tz, tw - 1.7, 0.025, td - 1.7, mint)
  }
  const addNet = (nx, ny, nz, nw, nh, nd) => {
    blocks.push({ x: nx, y: ny + nh, z: nz, w: nw, d: nd, h: nh, kind: 10 })
    const alongX = nw >= nd
    for (const s of [-1, 1]) {
      if (alongX) {
        part(nx + s * (nw / 2 - 0.09), ny + nh / 2, nz, 0.18, nh, 0.24, dark)
        part(nx, ny + (s > 0 ? nh - 0.09 : 0.09), nz, nw, 0.18, 0.24, dark)
      } else {
        part(nx, ny + nh / 2, nz + s * (nd / 2 - 0.09), 0.24, nh, 0.18, dark)
        part(nx, ny + (s > 0 ? nh - 0.09 : 0.09), nz, 0.24, 0.18, nd, dark)
      }
    }
    const span = alongX ? nw : nd
    for (let u = -span / 2 + 0.55; u <= span / 2 - 0.55; u += 0.6) {
      if (alongX) part(nx + u, ny + nh / 2, nz, 0.055, nh - 0.2, 0.055, 0xd4a96a)
      else part(nx, ny + nh / 2, nz + u, 0.055, nh - 0.2, 0.055, 0xd4a96a)
    }
    for (let v = 0.5; v <= nh - 0.4; v += 0.6) {
      if (alongX) part(nx, ny + v, nz, nw - 0.2, 0.055, 0.055, 0xd4a96a)
      else part(nx, ny + v, nz, 0.055, 0.055, nd - 0.2, 0xd4a96a)
    }
  }

  // 1. East Wing — Wall-Run Canyon, Sky-Bridge, Climbing Net & Trampoline
  slab(37, 1.2, 10, 4, 4, 1.2)
  slab(37, 2.4, 4, 4, 4, 2.4)
  slab(37, 3.6, -2, 4, 4, 3.6)
  anchors.push([37, 1.2, 10], [37, 2.4, 4], [37, 3.6, -2])
  for (const [wx, wz, wy] of [
    [41.5, -8, 7.2],
    [46.5, -14, 8.4],
  ]) {
    blocks.push({ x: wx, y: wy, z: wz, w: 0.5, d: 8, h: wy, kind: 6 })
    part(wx, wy / 2, wz, 0.5, wy, 8, dark)
    for (let i = -3; i <= 3; i++)
      for (const s of [-1, 1])
        part(
          wx + s * 0.27,
          wy * 0.55,
          wz + i * 0.95,
          0.04,
          0.55,
          0.14,
          trim,
        ).rotation.x = s * 0.78
  }
  slab(45, 5.4, -2, 6, 6, 5.4, slate)
  slab(45, 7.2, 8, 5.5, 5.5, 7.2, slate)
  addNet(41.95, 0, 8, 0.26, 7.2, 4.4)
  slab(45, 8.8, 16, 6, 6, 8.8, slate)
  addTrampoline(38.5, 0, 16.5, 3.4, 3.4)
  part(45, 11.2, 16, 0.24, 4.8, 0.24, trim)
  mesh(new T.OctahedronGeometry(0.65), mint, 45, 13.9, 16, hub, false)
  label(hub, 'WALL-RUN CANYON', 45, 10.6, 13, 6.2, '#7dfcff')
  addMat(45, 23, 4.5, 4.5)
  anchors.push([45, 5.4, -2], [45, 7.2, 8], [45, 8.8, 16], [42, 0, 22])

  // 2. West Wing — Vault Rail Gauntlet, Precision Spire, Trampoline & Crawl Tunnel
  for (const rz of [14, 8, 2]) addRail(-38.5, rz, 4, 0.16)
  // Low Crawl Archway along West Promenade (0.95 m clearance — press X to lie & crawl under!)
  slab(-25.5, 1.85, 10, 4.6, 4.4, 0.9, slate) // bottom at 0.95 m
  for (const s of [-1, 1]) part(-25.5 + s * 2.1, 0.48, 10, 0.4, 0.96, 4.4, stone)
  label(hub, 'X · CRAWL ARCH', -25.5, 2.55, 7.75, 4.6, '#7dfcff')
  const spire = [
    [-44, 1.4, 14],
    [-47.5, 2.8, 10],
    [-44, 4.3, 6],
    [-47.5, 5.8, 2],
    [-44, 7.3, -2],
    [-47.5, 8.8, -6],
  ]
  for (const [px, py, pz] of spire) {
    slab(px, py, pz, 2.4, 2.4, py, slate)
    anchors.push([px, py, pz])
  }
  slab(-45, 9.8, -13, 7, 7, 9.8, slate)
  addTrampoline(-38.5, 0, -13, 3.4, 3.4)
  for (const dx of [-2.8, 2.8])
    for (const dz of [-2.8, 2.8])
      part(-45 + dx, 11.6, -13 + dz, 0.35, 3.6, 0.35, stone)
  slab(-45, 13.7, -13, 7.4, 7.4, 0.6, stone)
  label(hub, 'SKY SANCTUARY', -45, 12.2, -9.2, 6, '#ffd27d')
  addMat(-45, -21, 4.5, 4.5)
  anchors.push([-45, 9.8, -13], [-42, 0, -24], [-38.5, 0, 18])

  // 3. South Wing — Colosseum Sparring Courtyard, Trampoline & Practice Pells
  arch(0, 27, 10, 8.5)
  label(hub, 'SPARRING YARD', 0, 7.3, 25.9, 6.2, '#ffcf80', Math.PI)
  addTrampoline(0, 0, 31.5, 3.2, 3.2)
  for (const rad of [4.2, 8.6])
    mesh(
      new T.TorusGeometry(rad, 0.065, 5, 48),
      trim,
      0,
      0.035,
      36,
      hub,
      false,
    ).rotation.x = Math.PI / 2
  for (const s of [-1, 1]) {
    addRail(s * 7.5, 31, 3.6, 0.16)
    slab(s * 14.5, 1.2, 29, 4, 3, 1.2, stone)
    slab(s * 14.5, 2.4, 36, 5, 11, 2.4, slate)
    anchors.push([s * 14.5, 1.2, 29], [s * 14.5, 2.4, 36])
  }
  // 3 Historical Roman Wooden Training Pell Posts
  for (const px of [-5, 0, 5]) {
    blocks.push({ x: px, y: 1.9, z: 41.5, w: 0.7, d: 0.7, h: 1.9 })
    part(px, 0.95, 41.5, 0.42, 1.9, 0.42, 0x6b4530)
    part(px, 1.35, 41.5, 1.3, 0.18, 0.22, 0x80563c)
    part(px, 1.35, 41.22, 0.65, 0.65, 0.12, trim)
    part(px, 0.18, 41.5, 0.9, 0.36, 0.9, slate)
  }
  anchors.push([0, 0, 36], [-8, 0, 41], [8, 0, 41])

  // 4. North Horizon Overlook & Twin Triumphal Obelisks
  slab(0, 2.2, -40, 18, 7, 2.2, stone)
  for (const s of [-1, 1]) {
    slab(s * 11.5, 1.1, -40, 4.5, 5, 1.1, slate)
    post(s * 16.5, 11, -41, 2.2)
    mesh(
      new T.ConeGeometry(1.55, 3.2, 4),
      trim,
      s * 16.5,
      12.6,
      -41,
      hub,
      false,
    )
    anchors.push([s * 11.5, 1.1, -40], [s * 7, 2.2, -40])
  }
  anchors.push([0, 2.2, -40])

  batchGroup(hub)
  for (const [name, config] of Object.entries(hubConfig)) {
    const root = (props[name] = group(0, 0, 0, hub))
    const mat = new T.MeshBasicMaterial({ color: config.accent })
    for (const s of [-1, 1]) {
      for (const [x, z, h] of [
        [5, 18, 4],
        [12, -11, 6],
        [21, 12, 5],
      ]) {
        box(x * s, h - 1, z, 1.36, 2.8, 0.09, mat, root)
        for (const dz of [-0.065, 0.065])
          box(x * s, h - 0.8, z + dz, 0.62, 0.62, 0.03, dark, root).rotation.z =
            0.785
      }
      for (let i = 0; i < 12; i++) {
        const x = s * (2 + (i % 5) * 2.4),
          z = i < 6 ? 13 + i * 1.7 : -15 - (i % 3) * 2,
          y = 3 + (i % 4) * 1.4
        const shape =
          config.decor === 'lantern'
            ? new T.CylinderGeometry(0.28, 0.28, 0.74, 8)
            : config.decor === 'eclipse'
              ? new T.TorusGeometry(0.35, 0.09, 6, 16)
              : config.decor === 'snow'
                ? new T.OctahedronGeometry(0.29)
                : new T.OctahedronGeometry(0.22)
        mesh(shape, mat, x, y, z, root, false)
        if (config.decor === 'lantern')
          box(x, y + 0.38, z, 0.54, 0.083, 0.54, dark, root)
      }
    }
    batchGroup(root)
  }
}
export function updateSigns(cam) {
  for (const o of banners) o.quaternion.copy(cam.quaternion)
}
export function theme(name) {
  const cfg = hubConfig[name] || hubConfig.Classic
  for (const [key, root] of Object.entries(props)) root.visible = key === name
  trim.color.set(cfg.accent)
  sun.color.set(cfg.sun)
  scene.userData.sky = cfg.sky
  sky.material.uniforms.tint.value.fromArray(cfg.sky)
  scene.fog.color.set(0xffcfc1).multiply(new T.Color(...cfg.sky))
}
