import { software } from './software.js'
import * as T from './three.js'
const $ = (id) => document.getElementById(id),
  canvas = document.querySelector('canvas'),
  scene = new T.Scene(),
  cam = new T.PerspectiveCamera(80, 1, 0.12, 450),
  r = makeRenderer(canvas)
const V = T.Vector3,
  pi = Math.PI,
  { sin, cos, abs, min, max, hypot } = Math,
  clamp = (x, a, b) => max(a, min(x, b))
function resize() {
  r.setPixelRatio(min(devicePixelRatio, 1.4))
  r.setSize(innerWidth, innerHeight)
  cam.aspect = innerWidth / innerHeight
  cam.updateProjectionMatrix()
}
onresize = resize
resize()
scene.fog = new T.FogExp2(0xffcfc1, 0.014)
scene.add(new T.HemisphereLight(0xfff2ef, 0x9996bb, 1.85))
const sun = new T.DirectionalLight(0xffdbac, 2.3)
scene.add(sun, sun.target)
sun.castShadow = true
r.shadowMap.enabled = true
r.shadowMap.type = T.PCFSoftShadowMap
Object.assign(sun.shadow.camera, {
  left: -23,
  right: 23,
  top: 23,
  bottom: -23,
  near: 1,
  far: 100,
})
sun.shadow.mapSize.set(2048, 2048)
sun.shadow.normalBias = 0.015
sun.shadow.bias = -0.00015
let seed = 162
function rand() {
  return (seed = (seed * 16807) % 2147483647) / 2147483647
}
function add(o, x = 0, y = 0, z = 0, parent = scene) {
  o.position.set(x, y, z)
  parent.add(o)
  return o
}
const group = (...args) => add(new T.Group(), ...args),
  cube = new T.BoxGeometry(),
  ball = new T.SphereGeometry(1, 12, 9),
  materials = new Map()
function mesh(g, c, x, y, z, parent, shadow = true) {
  if (!materials.has(c))
    materials.set(
      c,
      c.isMaterial
        ? c
        : new T.MeshStandardMaterial({
            color: c,
            flatShading: true,
            roughness: 0.91,
            emissive: c === 0xff5715 ? 0x7d240b : 0,
          }),
    )
  let o = add(new T.Mesh(g, materials.get(c)), x, y, z, parent)
  o.castShadow = o.receiveShadow = shadow
  return o
}
function box(x, y, z, w, h, d, c, parent, sh = true) {
  let o = mesh(cube, c, x, y, z, parent, sh)
  o.scale.set(w, h, d)
  return o
}
function oval(x, y, z, w, h, d, c, parent) {
  let o = mesh(ball, c, x, y, z, parent)
  o.scale.set(w, h, d)
  return o
}
const sky = mesh(
  new T.SphereGeometry(350, 48, 32),
  new T.ShaderMaterial({
    uniforms: { tint: { value: new T.Vector3(1, 1, 1) } },
    side: T.BackSide,
    depthWrite: false,
    vertexShader:
      'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 tint; varying vec3 v;void main(){vec3 d=normalize(v);float s=distance(d,normalize(vec3(-.49,.159,-1.))); vec3 c=mix(vec3(1.,.785,.618),vec3(.97,.56,.52),smoothstep(0.,.24,d.y)); c=mix(c,vec3(.265,.39,.67),smoothstep(.13,.53,d.y));c+=vec3(.22,.3,.15)*exp(-s*5.);gl_FragColor=vec4(mix(c*tint,vec3(1.,.99,.84),1.-smoothstep(.055,.056,s)),1.);}`,
  }),
  0,
  0,
  0,
  scene,
  false,
)
const rock = new T.DodecahedronGeometry(1, 0),
  cone = new T.ConeGeometry(1, 1, 8)
for (let i = 0; i < 88; i++) {
  let a = i * 2.4,
    D = 56 + 15 * Math.max(0, cos(a)) + rand() * 36,
    h = 10 + rand() * 22
  let o = mesh(
    cone,
    [0x48486c, 0x6a607b, 0x534f71][i % 3],
    D * sin(a),
    -12,
    D * cos(a) - 17,
    scene,
    false,
  )
  o.scale.set(
    12 + rand() * 22,
    h * (sin(a) < -0.15 && sin(a) > -0.72 && cos(a) < 0 ? 1.05 : 1.58),
    17,
  )
  o.rotation.z = rand() * 0.6 - 0.3
}
box(0, -7, 0, 300, 0.2, 300, 0x649cae, scene, false)
for (let i = 0; i < 320; i++)
  box(
    rand() * 100 - 50,
    -6.89,
    rand() * 80 - 55,
    0.3 + rand() * 3,
    0.01,
    0.07,
    0xffdcc5,
    scene,
    false,
  )
function tree(x, y, z, h) {
  box(x, y + h * 0.3, z, 0.18, h * 0.6, 0.18, 0x493736, scene, false)
  for (let j = 0; j < 3; j++) {
    let o = mesh(
      cone,
      [0x183e43, 0x225154, 0x34605b][j],
      x,
      y + h * (0.43 + j * 0.17),
      z,
      scene,
      false,
    )
    o.scale.setScalar(h * (0.235 - j * 0.038))
    o.scale.y = h * 0.52
  }
}
for (let i = 0; i < 50; i++) {
  let side = i % 2 ? 1 : -1,
    x = side * (40 + rand() * 8),
    z = rand() * 74 - 54,
    h = rand() * 9 - 4
  let o = mesh(rock, 0x514c60, x, -7, z, scene, false)
  o.scale.set(5, 7 + h, 6)
  for (let k = 0; k < 4; k++)
    tree(x + rand() * 5 - 2, h - 1.8, z + rand() * 4 - 2, 3 + rand() * 6)
}
const orange = 0xff5715,
  dark = 0x303341,
  white = 0xfff6e2
function texture(draw, n = 512) {
  let el = document.createElement('canvas')
  el.width = el.height = n
  draw(el.getContext('2d'), n)
  let t = new T.CanvasTexture(el)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
const tile = new T.MeshStandardMaterial({
  map: texture((g, n) => {
    g.fillStyle = '#908d90'
    g.fillRect(0, 0, n, n)
    g.fillStyle = '#c2bdb7'
    g.fillRect(2, 2, n - 4, n - 4)
    for (let i = 0; i < 25000; i++) {
      g.fillStyle = rand() < 0.5 ? '#211f2610' : '#ffffff18'
      g.fillRect(rand() * n, rand() * n, rand() * 3, 2)
    }
  }),
})
let blocks = [],
  route = []
function slab(x, y, z, w, d, number = 0) {
  const b = { x, y, z, w, d }
  blocks.push(b)
  box(x, y - 5.15, z, w, 10, d, dark)
  box(x, y - 0.19, z, w + 0.02, 0.25, d + 0.02, 0xaaa4a2)
  for (let i = 0; i < w; i += 2)
    for (let j = 0; j < d; j += 2) {
      let a = min(2, w - i),
        l = min(2, d - j)
      box(
        x - w / 2 + i + a / 2,
        y - 0.04,
        z - d / 2 + j + l / 2,
        a,
        0.08,
        l,
        tile,
      )
    }
  for (let s of [-1, 1]) {
    box(x + s * (w / 2 - 0.12), y + 0.024, z, 0.15, 0.016, d, orange)
    box(
      x + s * (w / 2 - 0.12),
      y - 0.44,
      z + d / 2 + 0.02,
      0.16,
      0.9,
      0.025,
      orange,
    )
  }
  box(x, y - 0.19, z + d / 2 + 0.03, w, 0.22, 0.03, orange)
  if (number) {
    route.push(b)
    const sign = new T.MeshBasicMaterial({
      map: texture((g) => {
        g.fillStyle = '#fff5e5'
        g.font = 'bold 325px Arial'
        g.textAlign = 'center'
        g.fillText(('0' + number).slice(-2), 256, 365)
      }),
      transparent: true,
    })
    mesh(
      new T.PlaneGeometry(2.1, 2.1),
      sign,
      x,
      y - 1.16,
      z + d / 2 + 0.04,
      scene,
      false,
    )
    let pole = x + w / 2 - 0.24
    box(pole, y + 1.25, z, 0.053, 2.5, 0.053, dark)
    box(pole + 0.44, y + 2.16, z, 0.88, 0.55, 0.035, orange)
    for (let j = 0; j < 3; j++)
      box(
        pole + 0.24 + j * 0.14,
        y + 2.16,
        z + 0.022,
        0.085,
        0.27,
        0.008,
        white,
      ).rotation.z = -0.36
  }
  return b
}
const courseStart = scene.children.length
const start = slab(0, 0, 1, 10, 12)
slab(0, 0.42, -9, 5, 4, 1)
slab(-2, 1, -15, 4, 4, 2)
slab(-1, 1.35, -22, 3, 6, 3)
slab(3, 1.75, -28, 5, 4, 4)
slab(4, 2, -35, 6, 6, 5)
slab(-8, 0.3, -6, 3, 6)
slab(-8, 1, -13, 3, 4)
slab(-9, 1.6, -19, 4, 4)
slab(-7, 2, -25, 5, 5)
slab(8, 0, -5, 4, 8)
slab(9, 0.7, -13, 4, 4)
slab(8, 1.1, -20, 4, 6)
slab(8, 1.3, -26, 2, 4)
for (let b of blocks.slice(6))
  for (let s of [-1, 1]) {
    blocks.push({
      x: b.x + s * (b.w / 2 - 0.1),
      z: b.z,
      y: b.y + 0.86,
      w: 0.08,
      d: 2.9,
      h: 0.86,
      kind: 3,
    })
    for (let z of [-1.3, 1.3])
      box(
        b.x + s * (b.w / 2 - 0.1),
        b.y + 0.41,
        b.z + z,
        0.06,
        0.82,
        0.06,
        dark,
      )
    box(b.x + s * (b.w / 2 - 0.1), b.y + 0.82, b.z, 0.08, 0.08, 2.9, orange)
  }
for (let s of [-1, 1]) {
  for (let i = 0; i < 7; i++)
    box(
      s * (1.65 + i * 0.42),
      0.012,
      -4.72,
      0.22,
      0.02,
      0.42,
      white,
    ).rotation.y = -s * 0.42
  for (let i = 0; i < 3; i++)
    box(s * 0.385, 0.016, -4 + i * 0.54, 0.89, 0.021, 0.16, white).rotation.y =
      -s * 0.47
  for (let i = 0; i < 10; i++)
    box(s * 2, 0.01, 1 - i * 0.48, 0.054, 0.02, 0.25, white)
}
const parkBlocks = blocks,
  park = group(),
  school = group()
for (const o of scene.children.slice(courseStart))
  if (o !== park && o !== school) park.add(o)
blocks = []
const trainingBlocks = blocks,
  buildStart = scene.children.length
const runway = slab(0, 0, -2, 6, 12),
  deck = slab(0, 1.48, -11, 6, 6),
  landing = slab(0, 1.48, -19.25, 6, 6.5),
  roof = slab(0, 3.78, -27.8, 6, 8)
const rail = { x: 0, y: 0.94, z: -3, w: 6, d: 0.09, rail: true }
rail.kind = 3
deck.kind = 4
blocks.push(rail)
for (const x of [-2.85, -1.45, 1.45, 2.85]) {
  box(x, 0.455, -3, 0.072, 0.91, 0.072, dark)
  box(x, 0.05, -3, 0.2, 0.1, 0.27, dark)
}
function bar(x, y, z, w, r, c) {
  let tube = mesh(new T.CylinderGeometry(r, r, w, 16), c, x, y, z)
  tube.rotation.z = pi / 2
}
bar(0, 0.89, -3, 6, 0.055, orange)
bar(0, 0.42, -3, 6, 0.035, dark)
for (let s of [-1, 1]) bar(s * 0.285, 0.89, -3, 0.26, 0.058, white)
for (const b of [deck, roof]) {
  const front = b.z + b.d / 2
  box(0, b.y - 0.15, front + 0.04, 6, 0.24, 0.05, orange)
  box(0, b.y - 0.058, front + 0.085, 4, 0.11, 0.09, white)
  for (let j = -2; j <= 2; j++)
    for (let s of [-1, 1])
      box(
        j * 0.78 + s * 0.125,
        b.y - 0.69,
        front + 0.035,
        0.33,
        0.074,
        0.04,
        orange,
      ).rotation.z = -s * 0.55
}
function zone(h, z, d, c) {
  for (let s of [-1, 1]) {
    box(0, h + 0.024, z + (s * d) / 2, 2.4, 0.016, 0.08, c)
    box(s * 1.16, h + 0.024, z, 0.08, 0.016, d - 0.12, c)
  }
  for (let j = -3; j <= 3; j++)
    box(j * 0.285, h + 0.022, z, 0.085, 0.014, d * 0.65, c).rotation.y = -0.35
}
zone(0, -2.21, 0.95, orange)
zone(0, -7.08, 1.25, orange)
zone(deck.y, -13.46, 0.89, orange)
zone(landing.y, -16.94, 1.76, 0x15ccae)
zone(landing.y, -21.88, 1.12, orange)
zone(roof.y, -26, 1.15, 0x15ccae)
const drills = [
  [
    'Rail vault',
    'Sprint with Shift + W. Hold E to plant a hand and swing your legs across.',
    0,
    runway,
    -3,
    0.94,
  ],
  [
    'Wall climb',
    'Run to the orange stripes. Jump with Space and hold E to climb the lip.',
    -4.75,
    runway,
    -8,
    deck.y,
  ],
  [
    'Precision jump',
    'Run with W only. Jump on orange, then hold C in the air to brake inside the mint box.',
    -9.7,
    deck,
    -16.94,
    landing.y,
  ],
  [
    'Ledge catch',
    'Press Space on orange. Hold E to catch the white ledge.',
    -18.55,
    landing,
    -23.8,
    roof.y,
  ],
]
for (let i = 0; i < 4; i++) {
  const [name, , , base, at, h] = drills[i]
  let zz = i === 2 ? -14 : at
  const map = texture((g, n) => {
    g.fillStyle = '#1b2030'
    g.fillRect(0, 0, n, n)
    g.fillStyle = '#ff702c'
    g.fillRect(0, 0, 20, n)
    g.font = 'bold 348px Arial'
    g.textAlign = 'center'
    g.fillStyle = '#fff6e2'
    g.fillText('0' + (i + 1), 265, 382)
  })
  box(-2.67, base.y + 0.78, zz, 0.065, 1.56, 0.065, dark)
  mesh(
    new T.PlaneGeometry(0.83, 0.83),
    new T.MeshBasicMaterial({ map }),
    -2.67,
    base.y + 1.58,
    zz + 0.15,
  )
}
// === EXPANDED TRAINING: DRILL 06 (CRAWL, TRAMPOLINE & NET) + DRILL 07 (OPEN PROVING GROUNDS) ===
const tMint = new T.MeshBasicMaterial({ color: 0x48f5d6 }),
  tGold = new T.MeshBasicMaterial({ color: 0xffd266 }),
  tRope = 0xd4a96a
function tTrampoline(tx, ty, tz, tw = 3.2, td = 3.2) {
  const b = { x: tx, y: ty + 0.36, z: tz, w: tw, d: td, h: 0.36, kind: 11 }
  blocks.push(b)
  for (const s of [-1, 1]) {
    box(tx + s * (tw / 2 - 0.14), ty + 0.16, tz, 0.28, 0.32, td, dark)
    box(tx, ty + 0.16, tz + s * (td / 2 - 0.14), tw - 0.56, 0.32, 0.28, dark)
    box(tx + s * (tw / 2 - 0.08), ty + 0.355, tz, 0.12, 0.03, td, tMint)
    box(tx, ty + 0.355, tz + s * (td / 2 - 0.08), tw - 0.28, 0.03, 0.12, tMint)
  }
  box(tx, ty + 0.26, tz, tw - 0.56, 0.16, td - 0.56, 0x1d293e)
  box(tx, ty + 0.365, tz, tw - 0.9, 0.018, td - 0.9, orange)
  box(tx, ty + 0.392, tz, tw - 1.7, 0.018, td - 1.7, tMint)
  return b
}
function tNet(nx, ny, nz, nw, nh, nd) {
  const b = { x: nx, y: ny + nh, z: nz, w: nw, d: nd, h: nh, kind: 10 }
  blocks.push(b)
  const alongX = nw >= nd
  for (const s of [-1, 1]) {
    if (alongX) {
      box(nx + s * (nw / 2 - 0.09), ny + nh / 2, nz, 0.18, nh, 0.24, dark)
      box(nx, ny + (s > 0 ? nh - 0.09 : 0.09), nz, nw, 0.18, 0.24, dark)
    } else {
      box(nx, ny + nh / 2, nz + s * (nd / 2 - 0.09), 0.24, nh, 0.18, dark)
      box(nx, ny + (s > 0 ? nh - 0.09 : 0.09), nz, 0.24, 0.18, nd, dark)
    }
  }
  const span = alongX ? nw : nd
  for (let u = -span / 2 + 0.55; u <= span / 2 - 0.55; u += 0.6) {
    if (alongX) box(nx + u, ny + nh / 2, nz, 0.055, nh - 0.2, 0.055, tRope)
    else box(nx, ny + nh / 2, nz + u, 0.055, nh - 0.2, 0.055, tRope)
  }
  for (let v = 0.5; v <= nh - 0.4; v += 0.6) {
    if (alongX) box(nx, ny + v, nz, nw - 0.2, 0.055, 0.055, tRope)
    else box(nx, ny + v, nz, 0.055, 0.055, nd - 0.2, tRope)
  }
  return b
}
function tSign(text, x, y, z, w = 4.6, fg = '#7dfcff') {
  const map = texture((c, n) => {
    c.fillStyle = '#151b30'
    c.fillRect(0, 0, n, n)
    c.fillStyle = fg
    c.textAlign = 'center'
    c.scale(1, 4)
    c.font = '900 italic 76px Arial'
    c.fillText(text, 256, 94, 465)
  })
  mesh(
    new T.PlaneGeometry(w, w / 4),
    new T.MeshBasicMaterial({ map, side: T.DoubleSide }),
    x,
    y,
    z,
    scene,
    false,
  )
}

// Drill 06 corridor: connects directly past Lesson 5 roof (z = -31.8)
const crawlDeck = slab(0, 3.78, -37.5, 6, 11.4)
// Low crawl tunnel: bottom at 3.78 + 0.92 (0.92 m clearance — must go Prone with X!)
const crawlRoof = { x: 0, y: 3.78 + 1.84, z: -36.5, w: 6, d: 4.2, h: 0.92 }
blocks.push(crawlRoof)
box(0, crawlRoof.y - 0.46, -36.5, 6, 0.92, 4.2, dark)
box(0, 3.78 + 0.94, -34.38, 6, 0.08, 0.06, tMint)
for (const s of [-1, 1]) {
  blocks.push({ x: s * 2.55, y: 3.78 + 0.92, z: -36.5, w: 0.9, d: 4.2, h: 0.92 })
  box(s * 2.55, 3.78 + 0.46, -36.5, 0.9, 0.92, 4.2, dark)
}
tSign('X · PRONE CRAWL', 0, 3.78 + 2.35, -34.3, 4.8)
tTrampoline(0, 3.78, -41.5, 3.4, 3.4)
tNet(0, 3.78, -47.6, 5.4, 5.42, 0.28)
tSign('E · CLIMB NET', 0, 9.9, -47.3, 4.6, '#ffd266')

// Drill 07: Grand Explorative Proving Grounds Plaza (z = -48 .. -92, y = 9.2)
const sanctuaryPlaza = slab(0, 9.2, -70, 44, 44)
const trainingItems = [
  {
    id: 'ZephyrSpurs',
    label: 'Zephyr Twin-Spurs · Double Side-Dash',
    x: -5.5,
    y: 9.2,
    z: -53,
    color: 0x65ceff,
  },
  {
    id: 'Skyblade',
    label: 'Skybreaker Odachi · 3× Air-Jump Blade',
    x: 0,
    y: 9.2,
    z: -53,
    color: 0xffd266,
  },
  {
    id: 'Clear',
    label: 'Reset Relics · Pure Parkour',
    x: 5.5,
    y: 9.2,
    z: -53,
    color: 0xe2e6ed,
  },
]
for (const item of trainingItems) {
  box(item.x, item.y + 0.35, item.z, 1.5, 0.7, 1.5, dark)
  const mat = new T.MeshBasicMaterial({ color: item.color })
  box(item.x, item.y + 0.72, item.z, 1.56, 0.08, 1.56, mat)
  item.orb = mesh(
    new T.OctahedronGeometry(0.36),
    mat,
    item.x,
    item.y + 1.45,
    item.z,
    scene,
    false,
  )
  tSign(
    item.id === 'ZephyrSpurs'
      ? 'DOUBLE DASH'
      : item.id === 'Skyblade'
        ? 'SKYBLADE'
        : 'PURE PARKOUR',
    item.x,
    item.y + 2.35,
    item.z,
    3.4,
    '#' + item.color.toString(16),
  )
}

// 5 Open-Order Exploration Beacons across distinct parkour wings in the Proving Grounds
const trainingBeacons = []
function tBeacon(name, x, y, z) {
  const mat = new T.MeshBasicMaterial({ color: 0x48f5d6 })
  const pad = mesh(
    new T.CylinderGeometry(1.3, 1.3, 0.08, 24),
    dark,
    x,
    y + 0.04,
    z,
    scene,
    false,
  )
  const ring = mesh(
    new T.TorusGeometry(1.22, 0.07, 6, 32),
    mat,
    x,
    y + 0.1,
    z,
    scene,
    false,
  )
  ring.rotation.x = Math.PI / 2
  const crystal = mesh(
    new T.OctahedronGeometry(0.48),
    mat,
    x,
    y + 1.35,
    z,
    scene,
    false,
  )
  const b = { id: trainingBeacons.length, name, x, y, z, mat, crystal, pad }
  trainingBeacons.push(b)
  return b
}

// Wing 1 (West-Mid): Crawl Labyrinth (multi-turn 0.92 m crawl duct)
for (const [cx, cz, cw, cd] of [
  [-11, -63, 4.4, 5],
  [-14.5, -67.5, 5, 4.4],
]) {
  blocks.push({ x: cx, y: 9.2 + 1.85, z: cz, w: cw, d: cd, h: 0.93 })
  box(cx, 9.2 + 1.39, cz, cw, 0.93, cd, dark)
  box(cx, 9.2 + 0.95, cz + cd / 2 + 0.01, cw, 0.07, 0.04, tMint)
}
tBeacon('Crawl Labyrinth', -15.5, 9.2, -71)

// Wing 2 (East-Mid): Trampoline Spring Spire
tTrampoline(12.5, 9.2, -60, 3.4, 3.4)
const spireMid = slab(15.5, 13.8, -65, 5, 5)
tTrampoline(15.5, 13.8, -65, 3.2, 3.2)
const spireTop = slab(15.5, 18.6, -71, 5.5, 5.5)
tBeacon('Spring Spire', 15.5, 18.6, -71)

// Wing 3 (Northwest): Dual Rope Rigging Tower (climb, turn & leap between nets!)
const netTower = slab(-14.5, 16.4, -84, 6, 6)
tNet(-11.4, 9.2, -79.5, 0.28, 5.2, 4.8)
tNet(-14.5, 11.4, -80.9, 4.8, 5.0, 0.28)
tBeacon('Rope Rigging Tower', -14.5, 16.4, -84)

// Wing 4 (Northeast): Twin-Dash Canyon & Wall-Run Panel
const dashStart = slab(10.5, 11.2, -78, 4.5, 4.5)
blocks.push({ x: 17.5, y: 15.8, z: -82.5, w: 0.45, d: 7, h: 6.6, kind: 6 })
box(17.5, 12.5, -82.5, 0.45, 6.6, 7, dark)
for (let i = -2; i <= 2; i++)
  box(17.25, 13.0, -82.5 + i * 1.1, 0.04, 0.55, 0.14, orange).rotation.x = 0.75
const dashEnd = slab(14.5, 12.2, -87.5, 5, 5)
tBeacon('Twin-Dash Canyon', 14.5, 12.2, -87.5)

// Wing 5 (North Center): Skybreaker Pinnacle (towering 21 m spire!)
const pinnacle = slab(0, 21.0, -85.5, 6, 6)
slab(0, 14.2, -77.5, 4.5, 4.5)
tTrampoline(0, 14.2, -77.5, 3.2, 3.2)
tBeacon('Skybreaker Pinnacle', 0, 21.0, -85.5)

// Practice Pell Dummies inside Proving Grounds
for (const px of [-3.5, 3.5]) {
  blocks.push({ x: px, y: 9.2 + 1.9, z: -64, w: 0.7, d: 0.7, h: 1.9 })
  box(px, 9.2 + 0.95, -64, 0.42, 1.9, 0.42, 0x6b4530)
  box(px, 9.2 + 1.35, -64, 1.3, 0.18, 0.22, 0x80563c)
  box(px, 9.2 + 1.35, -63.7, 0.65, 0.65, 0.12, tGold)
}

for (const o of scene.children.slice(buildStart)) school.add(o)
function batchGroup(parent) {
  // Batch repeating scenery and course surfaces by material.
  const batches = new Map()
  for (const obj of parent.children.slice()) {
    if (!obj.isMesh || obj.material.transparent || obj === sky) continue
    const id = [obj.geometry.uuid, obj.material.uuid, obj.castShadow].join('/')
    if (!batches.has(id)) batches.set(id, [])
    batches.get(id).push(obj)
  }
  for (const list of batches.values()) {
    if (list.length < 3) continue
    const first = list[0],
      batch = new T.InstancedMesh(first.geometry, first.material, list.length)
    batch.castShadow = batch.receiveShadow = first.castShadow
    list.forEach((o, i) => {
      o.updateMatrix()
      batch.setMatrixAt(i, o.matrix)
      parent.remove(o)
    })
    parent.add(batch)
  }
}
;[scene, park, school].forEach(batchGroup)
export {
  T,
  $,
  cam,
  canvas,
  scene,
  r,
  group,
  mesh,
  box,
  tree,
  texture,
  slab,
  park,
  parkBlocks,
  school,
  trainingBlocks,
  trainingItems,
  trainingBeacons,
  sanctuaryPlaza,
  route,
  drills,
  batchGroup,
  sky,
  sun,
  rand,
  oval,
  dark,
  white,
  orange,
  tile,
}
function makeRenderer(canvas) {
  let context
  try {
    context = canvas.getContext('webgl2', { antialias: true, alpha: false })
  } catch {}
  if (!context) return software(canvas)
  return new T.WebGLRenderer({ canvas, context, antialias: true })
}
