import { software } from './software.js'
import * as T from './three.js'
const $ = (id) => document.getElementById(id),
  canvas = document.querySelector('canvas'),
  scene = new T.Scene(),
  cam = new T.PerspectiveCamera(80, 1, 0.04, 450),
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
    box(x + s * (w / 2 - 0.12), y + 0.008, z, 0.15, 0.018, d, orange)
    box(
      x + s * (w / 2 - 0.12),
      y - 0.44,
      z + d / 2 + 0.01,
      0.16,
      0.9,
      0.025,
      orange,
    )
  }
  box(x, y - 0.19, z + d / 2 + 0.02, w, 0.22, 0.03, orange)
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
    box(0, h + 0.012, z + (s * d) / 2, 2.4, 0.02, 0.08, c)
    box(s * 1.16, h + 0.012, z, 0.08, 0.02, d, c)
  }
  for (let j = -3; j <= 3; j++)
    box(j * 0.285, h + 0.011, z, 0.085, 0.018, d * 0.65, c).rotation.y = -0.35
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
