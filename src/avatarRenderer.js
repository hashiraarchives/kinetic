import {
  T,
  group,
  mesh,
  box,
  orange,
  white,
  oval,
  rand,
  texture,
  cam,
} from './world.js'
const body = group(),
  hip = group(0, 0.91, 0, body),
  torso = group(0, 0, 0, hip),
  pants = 0x202331,
  shoe = 0xf7f4e9,
  skin = 0xa86041,
  hair = 0x231d24
function limb(p, y, l, a, b, c) {
  return mesh(new T.CylinderGeometry(a, b, l, 10), c, 0, y, 0, p)
}
limb(torso, 0.32, 0.6, 0.278, 0.21, orange).scale.z = 0.65
limb(torso, 0.06, 0.11, 0.226, 0.224, 0xca3811).scale.z = 0.72
oval(0, 0.57, 0.1, 0.259, 0.152, 0.159, 0xca3811, torso)
oval(0, 0.61, 0.08, 0.25, 0.12, 0.16, orange, torso)
oval(0, 0.788, -0.026, 0.152, 0.19, 0.156, skin, torso)
oval(0, 0.85, -0.006, 0.167, 0.161, 0.176, hair, torso)
oval(0, 0.79, 0.063, 0.153, 0.135, 0.128, hair, torso)
for (let j = -2; j <= 2; j++)
  oval(
    j * 0.056,
    0.948,
    0.012,
    0.065,
    0.072 + rand() * 0.05,
    0.105,
    hair,
    torso,
  )
for (let j = -1; j <= 1; j++)
  box(j * 0.063, 0.34, 0.176, 0.04, 0.185, 0.015, white, torso).rotation.z =
    -0.36
oval(0, 0, 0, 0.221, 0.152, 0.157, pants, hip)
let limbs = []
for (let s of [-1, 1]) {
  let thigh = group(s * 0.122, 0, 0, hip),
    shin = group(0, -0.416, 0, thigh),
    arm = group(s * 0.278, 0.521, 0, torso),
    fore = group(0, -0.31, 0, arm)
  limb(thigh, -0.2, 0.423, 0.122, 0.098, pants)
  oval(0, -0.407, 0, 0.097, 0.106, 0.102, pants, thigh)
  limb(shin, -0.17, 0.36, 0.1, 0.064, 0x292b39)
  limb(shin, -0.325, 0.067, 0.076, 0.073, pants)
  limb(shin, -0.368, 0.057, 0.062, 0.06, shoe)
  box(0, -0.415, -0.05, 0.156, 0.096, 0.266, pants, shin)
  box(0, -0.46, -0.05, 0.16, 0.044, 0.284, shoe, shin)
  box(0, -0.416, 0.086, 0.106, 0.039, 0.01, orange, shin)
  oval(0, 0, 0, 0.102, 0.108, 0.122, orange, arm)
  limb(arm, -0.154, 0.31, 0.099, 0.081, orange)
  oval(0, -0.305, 0, 0.082, 0.081, 0.085, orange, arm)
  limb(fore, -0.12, 0.265, 0.084, 0.058, 0xe7470d)
  limb(fore, -0.243, 0.058, 0.066, 0.061, pants)
  oval(0, -0.333, 0, 0.06, 0.098, 0.068, skin, fore)
  limbs.push({ s, thigh, shin, arm, fore })
}
const contact = mesh(
  new T.PlaneGeometry(1.25, 0.88),
  new T.MeshBasicMaterial({
    map: texture((ctx, n) => {
      let shade = ctx.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2)
      shade.addColorStop(0, '#18152680')
      shade.addColorStop(1, '#17172800')
      ctx.fillStyle = shade
      ctx.fillRect(0, 0, n, n)
    }, 64),
    transparent: true,
    depthWrite: false,
  }),
  0,
  0,
  0,
  body,
  false,
)
contact.rotation.x = -Math.PI / 2

export { body, hip, torso, limbs, contact }
import { profiles } from './profileService.js'
const palette = new Map([
  [orange, 'top'],
  [0xca3811, 'top'],
  [0xe7470d, 'top'],
  [pants, 'pants'],
  [0x292b39, 'pants'],
  [hair, 'hair'],
  [shoe, 'shoes'],
  [skin, 'skin'],
  [white, 'accent'],
])
const cloth = [],
  plates = [],
  hood = torso.children.slice(2, 4)
function tint(obj, field, shade = 1) {
  obj.material = obj.material.clone()
  cloth.push({ obj, field, shade })
  return obj
}
body.traverse((o) => {
  if (!o.isMesh || o === contact) return
  let c = o.material.color.getHex(),
    field = palette.get(c)
  if (field) tint(o, field, c === 0xca3811 ? 0.62 : c === 0xe7470d ? 0.85 : 1)
})
const cap = group(0, 0.944, 0, torso),
  beanie = group(0, 0.946, 0, torso)
tint(oval(0, 0.017, 0, 0.19, 0.136, 0.197, white, cap), 'pants')
tint(box(0, -0.017, -0.147, 0.35, 0.028, 0.24, white, cap), 'accent')
tint(oval(0, 0.044, 0, 0.185, 0.164, 0.191, white, beanie), 'top')
tint(limb(beanie, -0.004, 0.075, 0.184, 0.196, white), 'accent')
export const EXPRESSIONS = [
  ['neutral', 'Neutral', 'N', '😐'],
  ['happy', 'Happy', 'G', '😊'],
  ['fierce', 'Fierce', 'H', '😠'],
  ['surprised', 'Surprised', 'J', '😮'],
  ['smirk', 'Smirk', 'K', '😎'],
  ['wink', 'Wink', 'L', '😉'],
]
function buildFace(parent) {
  const eyeMat = new T.MeshBasicMaterial({ color: 0x1b1520 })
  const browMat = new T.MeshBasicMaterial({ color: 0x201926 })
  const mouthMat = new T.MeshBasicMaterial({ color: 0x3b1f27 })
  const blushMat = new T.MeshBasicMaterial({
    color: 0xff7b89,
    transparent: true,
    opacity: 0.52,
  })
  const glintMat = new T.MeshBasicMaterial({ color: 0xffffff })
  const eyes = [],
    glints = [],
    brows = [],
    blush = []
  for (const s of [-1, 1]) {
    const e = box(s * 0.062, 0.795, -0.172, 0.036, 0.028, 0.018, eyeMat, parent, false)
    const gl = box(s * 0.056, 0.802, -0.183, 0.011, 0.011, 0.006, glintMat, parent, false)
    const br = box(s * 0.062, 0.832, -0.174, 0.044, 0.012, 0.014, browMat, parent, false)
    const bl = box(s * 0.095, 0.758, -0.165, 0.034, 0.016, 0.01, blushMat, parent, false)
    bl.visible = false
    eyes.push(e)
    glints.push(gl)
    brows.push(br)
    blush.push(bl)
  }
  const mouth = box(0, 0.728, -0.172, 0.062, 0.014, 0.016, mouthMat, parent, false)
  const teeth = box(0, 0.728, -0.181, 0.048, 0.012, 0.006, glintMat, parent, false)
  teeth.visible = false
  return { eyes, glints, brows, blush, mouth, teeth, eyeMat, current: '' }
}
export function applyExpression(face, name = 'neutral') {
  if (!face || face.current === name) return
  face.current = name
  const { eyes, glints, brows, blush, mouth, teeth, eyeMat } = face
  eyeMat.color.set(name === 'fierce' ? 0x6ef7ff : 0x1b1520)
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1
    eyes[i].scale.set(0.036, 0.028, 0.018)
    eyes[i].rotation.z = 0
    glints[i].visible = true
    brows[i].position.y = 0.832
    brows[i].rotation.z = 0
    blush[i].visible = false
    if (name === 'happy') {
      eyes[i].scale.set(0.04, 0.016, 0.018)
      eyes[i].rotation.z = -s * 0.16
      brows[i].position.y = 0.844
      brows[i].rotation.z = -s * 0.14
      blush[i].visible = true
    } else if (name === 'fierce') {
      eyes[i].scale.set(0.042, 0.018, 0.018)
      eyes[i].rotation.z = s * 0.24
      brows[i].position.y = 0.822
      brows[i].rotation.z = s * 0.36
    } else if (name === 'surprised') {
      eyes[i].scale.set(0.042, 0.046, 0.018)
      brows[i].position.y = 0.854
      brows[i].rotation.z = -s * 0.18
    } else if (name === 'smirk') {
      eyes[i].scale.set(0.04, 0.017, 0.018)
      brows[i].position.y = i === 1 ? 0.848 : 0.826
      brows[i].rotation.z = i === 1 ? -0.24 : 0.1
    } else if (name === 'wink') {
      if (i === 1) {
        eyes[i].scale.set(0.042, 0.008, 0.018)
        glints[i].visible = false
        brows[i].position.y = 0.828
      } else {
        eyes[i].scale.set(0.038, 0.032, 0.018)
        brows[i].position.y = 0.846
      }
      blush[i].visible = true
    }
  }
  mouth.position.set(0, 0.728, -0.172)
  mouth.rotation.z = 0
  mouth.scale.set(0.058, 0.013, 0.016)
  teeth.visible = false
  if (name === 'happy') {
    mouth.scale.set(0.088, 0.026, 0.016)
    teeth.visible = true
    teeth.scale.set(0.072, 0.014, 0.006)
  } else if (name === 'fierce') {
    mouth.scale.set(0.082, 0.024, 0.016)
    teeth.visible = true
    teeth.scale.set(0.068, 0.012, 0.006)
  } else if (name === 'surprised') {
    mouth.scale.set(0.042, 0.044, 0.018)
    mouth.position.y = 0.722
  } else if (name === 'smirk') {
    mouth.position.x = 0.016
    mouth.rotation.z = 0.22
    mouth.scale.set(0.072, 0.014, 0.016)
  } else if (name === 'wink') {
    mouth.scale.set(0.078, 0.02, 0.016)
    mouth.rotation.z = 0.12
    teeth.visible = true
    teeth.scale.set(0.056, 0.01, 0.006)
  }
}
const playerFace = buildFace(torso)
function makeCrown(parent) {
  const root = group(0, 1.07, -0.01, parent)
  const gold = new T.MeshStandardMaterial({
    color: 0xffd24d,
    emissive: 0x704800,
    metalness: 0.65,
    roughness: 0.25,
    flatShading: true,
  })
  const gem = new T.MeshBasicMaterial({ color: 0x62ffea })
  const band = mesh(new T.TorusGeometry(0.142, 0.022, 6, 18), gold, 0, 0, 0, root, false)
  band.rotation.x = Math.PI / 2
  const spireGeo = new T.ConeGeometry(0.032, 0.11, 4)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2
    mesh(spireGeo, gold, Math.cos(a) * 0.135, 0.055, Math.sin(a) * 0.135, root, false)
  }
  mesh(new T.OctahedronGeometry(0.028, 0), gem, 0, 0.03, -0.15, root, false)
  const halo = mesh(
    new T.TorusGeometry(0.24, 0.014, 6, 24),
    new T.MeshBasicMaterial({ color: 0x72ffeb, transparent: true, opacity: 0.85 }),
    0,
    0.14,
    0,
    root,
    false,
  )
  halo.rotation.x = Math.PI / 2
  root.visible = false
  return { root, halo }
}
const playerCrown = makeCrown(torso)
for (const s of [-1, 1]) {
  const cord = tint(
    box(0.071 * s, 0.469, -0.181, 0.013, 0.198, 0.014, white, torso),
    'accent',
  )
  cord.rotation.z = s * 0.12
}
tint(box(0, 0.19, -0.155, 0.251, 0.108, 0.026, white, torso), 'top', 0.7)
const cloak = group(0, 0.56, 0.165, torso),
  jacket = group(0, 0.31, -0.168, torso)
cloak.rotation.x = -0.25
tint(box(0, -0.47, 0.02, 0.54, 0.94, 0.046, white, cloak), 'top', 0.72)
tint(box(0, -0.899, 0.021, 0.56, 0.054, 0.053, white, cloak), 'accent')
tint(box(0, 0, 0, 0.026, 0.54, 0.028, white, jacket), 'accent')
for (let s of [-1, 1])
  tint(box(0.128 * s, -0.128, 0.005, 0.12, 0.1, 0.025, white, jacket), 'pants')
function plate(o, k) {
  o.material = o.material.clone()
  plates.push([o, k])
  return o
}
plate(oval(0, 0.915, 0, 0.203, 0.202, 0.214, white, torso), 'Helmet')
plate(box(0, 0.82, -0.173, 0.36, 0.09, 0.086, white, torso), 'Helmet')
plate(box(0, 0.36, 0, 0.48, 0.38, 0.383, white, torso), 'Chestplate')
for (const { arm, shin, s } of limbs) {
  plate(oval(0, 0, 0, 0.139, 0.16, 0.15, white, arm), 'Chestplate')
  plate(box(0, -0.35, -0.052, 0.185, 0.19, 0.259, white, shin), 'Boots')
  tint(box(0, -0.425, -0.099, 0.173, 0.08, 0.21, white, shin), 'shoes')
}
const arms = group(),
  hands = []
for (const s of [-1, 1]) {
  const a = group(s * 0.275, -0.239, -0.37, arms)
  hands.push(a)
  tint(box(0, 0, 0, 0.131, 0.133, 0.43, white, a), 'top')
  tint(box(0, 0, -0.17, 0.14, 0.14, 0.04, white, a), 'accent')
  tint(oval(0, 0, -0.27, 0.076, 0.077, 0.1, white, a), 'skin')
  plate(box(0, 0.047, 0, 0.146, 0.061, 0.21, white, a), 'Chestplate')
  plate(box(s * 0.059, 0, -0.115, 0.026, 0.11, 0.107, white, a), 'Boots')
}
plate(box(0, 0.24, -0.43, 0.95, 0.034, 0.05, white, arms), 'Helmet')
function makeBuckler(parent, first) {
  const root = group(0, 0, 0, parent)
  if (first) root.scale.setScalar(0.56)
  const rim = new T.MeshStandardMaterial({
    color: 0xc99a56,
    metalness: 0.55,
    roughness: 0.35,
    flatShading: true,
  })
  const iron = new T.MeshStandardMaterial({
    color: 0x3b4458,
    metalness: 0.45,
    roughness: 0.45,
    flatShading: true,
  })
  const ward = new T.MeshBasicMaterial({
    color: 0x76fff0,
    transparent: true,
    opacity: 0.55,
  })
  const disc = mesh(
    new T.CylinderGeometry(0.28, 0.28, 0.04, 14),
    iron,
    0,
    0,
    0,
    root,
    !first,
  )
  disc.rotation.x = Math.PI / 2
  const boss = mesh(
    new T.SphereGeometry(0.095, 10, 8),
    rim,
    0,
    0,
    -0.025,
    root,
    !first,
  )
  boss.scale.z = 0.55
  const edge = mesh(
    new T.TorusGeometry(0.275, 0.024, 6, 18),
    rim,
    0,
    0,
    -0.01,
    root,
    false,
  )
  const glyph = mesh(
    new T.TorusGeometry(0.18, 0.016, 6, 18),
    ward,
    0,
    0,
    -0.028,
    root,
    false,
  )
  root.visible = false
  return { root, ward, glyph, edge }
}
function weapons(parent, first) {
  const root = group(0, 0, 0, parent)
  if (first) root.scale.setScalar(0.52)
  const bronze = 0xd39f54,
    steel = 0x8ea0b5,
    darkSteel = 0x45536a,
    ash = 0x6b4530,
    leather = 0x33221d
  const runeMat = new T.MeshBasicMaterial({ color: 0x76fff0 })

  // Winged Partisan / Valkyrie Spear (ashwood shaft, bronze butt-cap, boar-spear cross-lugs, fluted leaf blade)
  const spear = group(0, 0, 0, root)
  box(0, 0, 0.06, 0.04, 0.04, 1.98, ash, spear)
  box(0, 0, 1.06, 0.052, 0.052, 0.14, bronze, spear) // weighted butt cap
  box(0, 0, -0.35, 0.048, 0.048, 0.34, leather, spear) // grip wrap
  box(0, 0, -0.92, 0.064, 0.064, 0.16, darkSteel, spear) // iron socket
  box(0, 0, -0.92, 0.29, 0.036, 0.06, bronze, spear) // historical partisan cross-lugs
  mesh(
    new T.ConeGeometry(0.095, 0.44, 4),
    steel,
    0,
    0,
    -1.2,
    spear,
  ).rotation.x = -Math.PI / 2
  box(0, 0, -1.14, 0.025, 0.068, 0.32, runeMat, spear, false) // runic fuller inlay

  // Composite Recurve Warbow (layered horn/yew S-limbs, bronze nocks, knocked war arrow)
  const bow = group(0, 0, 0, root),
    strings = []
  box(0, 0, 0.035, 0.056, 0.24, 0.062, leather, bow) // leather riser grip
  box(0, 0, 0.01, 0.064, 0.09, 0.02, runeMat, bow, false) // gale sigil riser plate
  for (let s of [-1, 1]) {
    box(0, s * 0.24, 0.08, 0.048, 0.34, 0.052, 0xc78243, bow).rotation.x =
      s * 0.34
    box(0, s * 0.49, 0.12, 0.04, 0.26, 0.044, 0xe2b274, bow).rotation.x =
      -s * 0.22 // recurve tip flare
    box(0, s * 0.62, 0.1, 0.046, 0.06, 0.048, bronze, bow) // bronze nock
    strings.push(box(0, s * 0.31, 0.201, 0.012, 0.62, 0.012, white, bow))
  }
  const arrow = group(0, 0, 0, bow)
  box(0, 0, -0.18, 0.018, 0.018, 0.88, ash, arrow, false)
  mesh(
    new T.ConeGeometry(0.032, 0.12, 4),
    runeMat,
    0,
    0,
    -0.66,
    arrow,
    false,
  ).rotation.x = -Math.PI / 2
  box(0, 0, 0.22, 0.06, 0.008, 0.14, white, arrow, false)
  box(0, 0, 0.22, 0.008, 0.06, 0.14, white, arrow, false)
  arrow.visible = false

  // Runed Colosseum Gladius / Spatha (bronze pommel, leather hilt, cruciform guard, fullered steel + arcane edge)
  const blade = group(0, 0, 0, root)
  const edge = new T.MeshBasicMaterial({ color: 0x73ffee })
  mesh(new T.SphereGeometry(0.055, 8, 6), bronze, 0, 0, 0.24, blade) // pommel
  box(0, 0, 0.04, 0.052, 0.06, 0.36, leather, blade) // ribbed hilt
  box(0, 0, -0.15, 0.085, 0.42, 0.065, bronze, blade) // brass crossguard
  box(0, 0, -0.15, 0.105, 0.12, 0.08, darkSteel, blade) // guard collar
  box(0, 0, -0.66, 0.044, 0.145, 0.96, steel, blade) // double-edged steel blade
  box(0, 0, -0.62, 0.052, 0.036, 0.78, darkSteel, blade) // central fuller
  box(0, 0.072, -0.66, 0.046, 0.02, 0.94, edge, blade, false) // upper runic bevel
  box(0, -0.072, -0.66, 0.046, 0.02, 0.94, edge, blade, false) // lower runic bevel
  mesh(
    new T.ConeGeometry(0.086, 0.28, 4),
    steel,
    0,
    0,
    -1.27,
    blade,
  ).rotation.x = -Math.PI / 2
  mesh(
    new T.ConeGeometry(0.052, 0.3, 4),
    edge,
    0,
    0,
    -1.29,
    blade,
    false,
  ).rotation.x = -Math.PI / 2

  // Skybreaker Odachi / Overpowered Double-Jump Greatsword (two-handed hilt, crescent brass quillons, blazing gale blade)
  const skyblade = group(0, 0, 0, root)
  const skyEdge = new T.MeshBasicMaterial({ color: 0xffd966 })
  mesh(new T.TorusGeometry(0.06, 0.018, 6, 12), bronze, 0, 0, 0.42, skyblade) // ring pommel
  box(0, 0, 0.14, 0.054, 0.062, 0.56, leather, skyblade) // long two-handed grip
  box(0, 0, -0.14, 0.09, 0.54, 0.075, bronze, skyblade) // swept quillon guard
  for (const s of [-1, 1]) {
    box(0, s * 0.27, -0.22, 0.06, 0.18, 0.06, bronze, skyblade).rotation.x =
      s * 0.55
  }
  box(0, 0, -0.88, 0.048, 0.165, 1.44, 0x3b495e, skyblade) // forged odachi core
  box(0, 0.088, -0.88, 0.052, 0.028, 1.44, skyEdge, skyblade, false) // blazing gold gale edge
  box(0, -0.088, -0.88, 0.052, 0.022, 1.44, runeMat, skyblade, false) // cyan wind fuller edge
  mesh(
    new T.ConeGeometry(0.11, 0.38, 4),
    skyEdge,
    0,
    0,
    -1.76,
    skyblade,
    false,
  ).rotation.x = -Math.PI / 2

  const material = new T.MeshBasicMaterial({
    color: 0x85ffed,
    transparent: true,
    opacity: 0.6,
    side: T.DoubleSide,
    depthWrite: false,
  })
  const arc = mesh(
    new T.RingGeometry(0.82, 1.32, 22, 1, 0, 1.48),
    material,
    0,
    0,
    0,
    root,
    false,
  )
  arc.rotation.x = -Math.PI / 2
  const streak = box(0, 0, -0.82, 0.11, 0.11, 1.32, material, root, false)
  return {
    spear,
    bow,
    arrow,
    root,
    strings,
    blade,
    skyblade,
    arc,
    streak,
    material,
    runeMat,
    edge,
  }
}
const held = weapons(limbs[1].fore, false),
  fp = weapons(hands[1], true),
  heldBuckler = makeBuckler(limbs[0].fore, false),
  fpBuckler = makeBuckler(hands[0], true)
held.root.position.y = -0.334
fp.root.position.z = -0.27
heldBuckler.root.position.set(-0.08, -0.26, -0.06)
heldBuckler.root.rotation.y = Math.PI / 2
fpBuckler.root.position.set(0.08, 0.05, -0.22)
const lerp = (a, b, t) => a + (b - a) * t

export function boxingEnvelope(punch) {
  if (!punch) return { wind: 0, ext: 0, kind: '' }
  const t = Math.max(0, Math.min(1, punch.progress || 0))
  const smooth = t * t * (3 - 2 * t)
  if (punch.phase === 'anticipation') {
    return { wind: smooth, ext: 0, kind: punch.kind }
  }
  if (punch.phase === 'strike') {
    const snap = Math.sin(Math.min(1, t * 1.45) * (Math.PI / 2))
    return { wind: (1 - snap) * 0.25, ext: snap, kind: punch.kind }
  }
  if (punch.phase === 'recovery') {
    return { wind: 0, ext: Math.pow(1 - t, 1.45), kind: punch.kind }
  }
  return { wind: 0, ext: 0, kind: punch.kind || '' }
}

// Shared anatomical boxing kinematics for both local 3rd-person and remote multiplayer avatars.
export function applyBoxingPose(limbs, torso, hip, punch, stanceWeight, time) {
  const gw = Math.max(0, Math.min(1, stanceWeight || 0))
  if (gw <= 0.01 && !punch) return
  const w = punch ? Math.max(gw, 0.92) : gw
  const { wind, ext, kind } = boxingEnvelope(punch)
  const bob = Math.sin(time * 7.5) * 0.016

  // Orthodox boxing guard baseline (left lead, right rear chin guard, tucked elbows)
  let ty = -0.26 * w
  let tx = -0.08 * w
  let tz = 0
  let hy = -(0.035 + bob) * w

  let lAx = 0.86,
    lAy = -0.18,
    lAz = -0.12,
    lFx = 1.54
  let rAx = 0.72,
    rAy = 0.2,
    rAz = 0.14,
    rFx = 1.76

  if (kind === 'jab') {
    ty += 0.08 * wind - 0.44 * ext
    tx -= 0.07 * ext
    lAx = lerp(lAx - 0.14 * wind, 1.66, ext)
    lAz = lerp(lAz, 0.26, ext)
    lAy = lerp(lAy, -0.54, ext)
    lFx = lerp(lFx + 0.12 * wind, 0.06, ext)
    rFx = lerp(rFx, 1.92, ext)
  } else if (kind === 'cross') {
    ty += -0.24 * wind + 0.74 * ext
    tx -= 0.15 * ext
    tz -= 0.08 * ext
    rAx = lerp(rAx - 0.24 * wind, 1.7, ext)
    rAz = lerp(rAz + 0.12 * wind, -0.28, ext)
    rAy = lerp(rAy, 0.56, ext)
    rFx = lerp(rFx + 0.12 * wind, 0.05, ext)
    lAx = lerp(lAx, 0.68, ext)
    lFx = lerp(lFx, 1.92, ext)
  } else if (kind === 'hook') {
    ty += 0.36 * wind - 0.78 * ext
    tx -= 0.1 * ext
    tz += 0.14 * wind - 0.1 * ext
    hy -= 0.05 * wind
    const hookSpread = -0.82 * Math.max(wind, ext > 0 ? 1 - ext : 0) + 0.64 * ext
    lAx = lerp(lAx, 1.42, Math.max(wind, ext))
    lAz = lerp(lAz, hookSpread, Math.max(wind, ext))
    lAy = lerp(lAy, -0.45, ext)
    lFx = lerp(lFx, 1.38, Math.max(wind, ext))
    rFx = lerp(rFx, 1.9, Math.max(wind, ext))
  } else if (kind === 'uppercut') {
    ty += -0.32 * wind + 0.64 * ext
    tx += -0.1 * wind + 0.15 * ext
    tz += -0.16 * wind + 0.1 * ext
    hy += -0.14 * wind + 0.09 * ext
    const drop = Math.max(wind, ext > 0 ? 1 - ext : 0)
    rAx = lerp(lerp(rAx, 0.06, drop), 2.08, ext)
    rAz = lerp(lerp(rAz, 0.22, drop), -0.32, ext)
    rAy = lerp(rAy, 0.38, ext)
    rFx = lerp(lerp(rFx, 1.12, drop), 1.44, ext)
    lAx = lerp(lAx, 0.74, Math.max(wind, ext))
    lFx = lerp(lFx, 1.88, Math.max(wind, ext))
  }

  torso.rotation.y += ty
  torso.rotation.x += tx
  torso.rotation.z += tz
  hip.position.y += hy

  const L = limbs[0],
    R = limbs[1]
  L.arm.rotation.x = lerp(L.arm.rotation.x, lAx, w)
  L.arm.rotation.y = lerp(L.arm.rotation.y, lAy, w)
  L.arm.rotation.z = lerp(L.arm.rotation.z, lAz, w)
  L.fore.rotation.x = lerp(L.fore.rotation.x, lFx, w)

  R.arm.rotation.x = lerp(R.arm.rotation.x, rAx, w)
  R.arm.rotation.y = lerp(R.arm.rotation.y, rAy, w)
  R.arm.rotation.z = lerp(R.arm.rotation.z, rAz, w)
  R.fore.rotation.x = lerp(R.fore.rotation.x, rFx, w)
}

let previous = ''
export function accessories(p, time, first) {
  const outf = profiles.current.outfit,
    armor = p.armor || {},
    sig = JSON.stringify([outf, armor])
  if (previous !== sig) {
    previous = sig
    for (const { obj, field, shade } of cloth) {
      obj.material.color.set(outf[field]).multiplyScalar(shade)
      if (field === 'accent')
        obj.material.emissive.copy(obj.material.color).multiplyScalar(0.6)
    }
    for (const [o, k] of plates) {
      o.visible = !!armor[k]
      const heavy = armor[k] === 'Vanguard'
      o.material.color.set(
        heavy ? 0x495673 : armor[k] === 'Shadowstalker' ? 0x9146cf : 0x75e6dd,
      )
      o.material.metalness = 0.32
      o.material.roughness = 0.36
      o.scale.x =
        (Math.abs(o.scale.x) / (o.userData.mult || 1)) *
        (o.userData.mult = heavy ? 1.13 : 1)
    }
    for (const o of hood) o.visible = outf.style === 'Hoodie'
    cloak.visible = outf.style === 'Cloak'
    jacket.visible = outf.style === 'Jacket'
    beanie.visible = outf.head === 'Beanie' && !armor.Helmet
    cap.visible = outf.head === 'Cap' && !armor.Helmet
  }
  applyExpression(playerFace, p.expr || 'neutral')
  playerCrown.root.visible = !!p.crown
  if (playerCrown.root.visible) {
    playerCrown.halo.rotation.z = time * 1.4
    playerCrown.halo.position.y = 0.14 + Math.sin(time * 3.2) * 0.024
  }
  arms.visible = first
  arms.position.copy(cam.position)
  arms.quaternion.copy(cam.quaternion)
  const {
    thrust = 0,
    swing = 0,
    trail = 0,
    dip = 0,
    yaw = 0,
    tilt = 0,
    comboDir = 1,
    guard = 0,
    parry = 0,
    finisher = false,
    boxing = 0,
  } = p.pose || {}
  const draw = p.weapon === 2 ? p.draw || 0 : 0,
    kick = (p.recoil || 0) / 0.18,
    aim = p.aim ? 1 : 0
  const tremor = draw > 0.97 ? 0.004 * Math.sin(time * 81) : 0
  const bob = Math.sin(time * 11) * Math.min(0.021, p.speed * 0.0026)
  const hasWeapon = p.weapon > 1 && p.weapon !== 5
  const canBox =
    !hasWeapon &&
    !['Hanging', 'Climb', 'Vault', 'Roll', 'Pull-up', 'Prone', 'Net', 'Handstand', 'Cartwheel'].includes(
      p.action,
    )
  const boxEnv = canBox ? boxingEnvelope(p.punch) : { wind: 0, ext: 0, kind: '' }
  const boxStance = canBox ? Math.max(boxing, p.punch ? 0.95 : 0) : 0
  const weave = boxStance * Math.sin(time * 7.5) * 0.014

  hands.forEach((a, i) => {
    const g = i === 0 ? guard : 0
    let rx =
      -0.3 +
      tilt +
      kick * 0.12 +
      (i === 0 ? g * 0.28 + parry * 0.22 : -guard * 0.18)
    let ry =
      (i ? 0.22 : -0.22) +
      yaw +
      (i ? swing * 0.85 * comboDir : -g * 0.62 - parry * 0.25)
    let rz = i ? swing * 0.38 * comboDir : g * 0.34
    let py =
      -0.24 +
      (i ? bob : -bob) +
      aim * 0.077 +
      dip +
      tremor -
      kick * 0.034 +
      g * 0.12 +
      parry * 0.05
    let pz =
      -0.37 -
      (i ? 0.26 * thrust : 0) +
      (i ? 0.065 : 0.102) * draw +
      kick * 0.08 -
      g * 0.09 -
      parry * 0.11
    let px =
      (i ? 0.275 : -0.275) +
      yaw * 0.24 +
      (i ? -0.122 * draw + swing * 0.09 * comboDir : 0.245 * draw + g * 0.17)

    // First-person boxing guard + 4-hit boxing combo (Jab, Cross, Hook, Uppercut)
    if (boxStance > 0.01) {
      const { wind, ext, kind } = boxEnv
      // Guard raise: orthodox fists up protecting view without blocking crosshair
      py += boxStance * (i === 0 ? 0.075 : 0.06) + (i ? -weave : weave)
      pz += boxStance * (i === 0 ? -0.055 : 0.025)
      px += boxStance * (i === 0 ? 0.055 : -0.055)
      rx += boxStance * 0.22
      ry += boxStance * (i === 0 ? -0.28 : 0.28)
      rz += boxStance * (i === 0 ? -0.22 : 0.22)

      if (kind === 'jab') {
        if (i === 0) {
          pz += 0.05 * wind - 0.36 * ext
          px += 0.17 * ext
          py += 0.09 * ext
          rx += 0.24 * ext
          rz -= 0.55 * ext
        } else {
          pz += 0.04 * ext
          py += 0.03 * ext
        }
      } else if (kind === 'cross') {
        if (i === 1) {
          pz += 0.08 * wind - 0.42 * ext
          px += 0.04 * wind - 0.19 * ext
          py += 0.11 * ext
          rx += 0.26 * ext
          rz += 0.62 * ext
        } else {
          pz += 0.07 * ext
          px -= 0.05 * ext
        }
      } else if (kind === 'hook') {
        if (i === 0) {
          px += -0.15 * wind + 0.35 * ext
          pz += 0.05 * wind - 0.26 * ext
          py += 0.1 * ext
          ry += 0.32 * wind - 1.05 * ext
          rz -= 0.88 * ext
          rx += 0.16 * ext
        } else {
          pz += 0.05 * ext
          py += 0.03 * ext
        }
      } else if (kind === 'uppercut') {
        if (i === 1) {
          py += -0.17 * wind + 0.3 * ext
          pz += 0.06 * wind - 0.28 * ext
          px += 0.03 * wind - 0.15 * ext
          rx += -0.45 * wind + 0.98 * ext
          rz += 0.42 * ext
        } else {
          pz += 0.05 * ext
          py += 0.04 * ext
        }
      }
    }

    a.rotation.set(rx, ry, rz)
    a.position.set(px, py, pz)
  })
  const showBuckler =
    !!p.inCombat &&
    p.weapon !== 2 &&
    p.weapon !== 6 &&
    !['Hanging', 'Climb', 'Vault', 'Roll', 'Pull-up', 'Prone', 'Net'].includes(
      p.action,
    )
  for (const b of [fpBuckler, heldBuckler]) {
    b.root.visible = showBuckler
    b.ward.color.set(parry > 0.05 ? 0xffdf6b : guard > 0.05 ? 0x7dfcff : 0x56c9c2)
    b.ward.opacity = parry > 0.05 ? 0.95 : guard > 0.05 ? 0.82 : 0.32
    b.glyph.scale.setScalar(1 + parry * 0.32)
  }
  const trailColor =
    p.weapon === 6 || finisher || p.riposte ? 0xffd766 : 0x85ffed
  for (const w of [fp, held]) {
    w.spear.visible = p.weapon === 3
    w.bow.visible = p.weapon === 2
    w.arrow.visible = p.weapon === 2 && draw > 0.02
    w.arrow.position.z = 0.27 * draw
    w.blade.visible = p.weapon === 4
    w.skyblade.visible = p.weapon === 6
    w.blade.rotation.x = 0.66 - 0.52 * thrust
    w.blade.rotation.z = swing * 0.62 * comboDir
    w.skyblade.rotation.x = 0.58 - 0.58 * thrust
    w.skyblade.rotation.z = swing * 0.72 * comboDir
    w.root.rotation.y = swing * 0.78 * comboDir
    w.arc.visible = (w.blade.visible || w.skyblade.visible) && trail > 0
    w.arc.scale.set(
      comboDir * (w.skyblade.visible ? 1.45 : 1),
      w.skyblade.visible ? 1.45 : 1,
      1,
    )
    w.streak.visible = w.spear.visible && trail > 0
    w.arc.rotation.z = Math.PI / 2 - 1.18
    w.material.color.set(trailColor)
    w.material.opacity = trail * 0.68
    w.edge.color.set(p.riposte ? 0xffdc64 : 0x73ffee)
    w.runeMat.color.set(p.riposte ? 0xffdc64 : 0x76fff0)
    w.strings.forEach((o, i) => {
      o.position.z = 0.201 + 0.27 * draw
      o.scale.y = Math.hypot(0.62, 0.54 * draw)
      o.rotation.x = (i ? -1 : 1) * Math.atan2(0.54 * draw, 0.62)
    })
  }
  if (
    !['Hanging', 'Climb', 'Vault', 'Roll', 'Pull-up', 'Prone', 'Net'].includes(
      p.action,
    ) &&
    (hasWeapon || guard > 0.05 || boxStance > 0.01)
  ) {
    if (canBox && boxStance > 0.01) {
      applyBoxingPose(limbs, torso, hip, p.punch, boxStance, time)
    }
    if (hasWeapon) {
      limbs[1].arm.rotation.x =
        1.09 + thrust * 0.56 + tilt + dip + bob - kick * 0.21 - draw * 0.16 - guard * 0.35
      limbs[1].arm.rotation.z += yaw - swing * 0.92 * comboDir
      limbs[1].fore.rotation.x = 0.32 + draw * 0.37 + guard * 0.45
      held.root.rotation.x = -1.41 - thrust * 0.48 + kick * 0.18
      // Torso twist for melee swings and archer stance (readable in 3rd-person / PVP!)
      torso.rotation.y += swing * 0.44 * comboDir + (p.weapon === 2 ? draw * 0.36 : 0)
      if ((p.weapon === 3 || p.weapon === 6) && thrust !== 0) {
        // Off-hand guides the partisan shaft or two-handed odachi hilt
        limbs[0].arm.rotation.x = 0.95 + thrust * 0.38
        limbs[0].arm.rotation.z = -0.34
        limbs[0].fore.rotation.x = 0.55 - thrust * 0.22
      }
      if (p.weapon === 2 && aim) {
        limbs[0].arm.rotation.x = 1.16 - draw * 0.53
        limbs[0].fore.rotation.x = 0.32 + draw * 0.83
        limbs[0].arm.rotation.z = 0.54
      }
    }
    if (guard > 0.05 || parry > 0.05) {
      limbs[0].arm.rotation.x = 1.28 + parry * 0.32
      limbs[0].arm.rotation.z = -0.58 - parry * 0.18
      limbs[0].fore.rotation.x = 0.92 - parry * 0.36
    }
  }
}

// Reusable 3D avatar rig factory for remote multiplayer players (full outfit, face, armor, weapons & buckler).
export function createAvatarRig(parent) {
  const rBody = group(0, 0, 0, parent),
    rHip = group(0, 0.91, 0, rBody),
    rTorso = group(0, 0, 0, rHip)
  limb(rTorso, 0.32, 0.6, 0.278, 0.21, orange).scale.z = 0.65
  limb(rTorso, 0.06, 0.11, 0.226, 0.224, 0xca3811).scale.z = 0.72
  oval(0, 0.57, 0.1, 0.259, 0.152, 0.159, 0xca3811, rTorso)
  oval(0, 0.61, 0.08, 0.25, 0.12, 0.16, orange, rTorso)
  oval(0, 0.788, -0.026, 0.152, 0.19, 0.156, skin, rTorso)
  oval(0, 0.85, -0.006, 0.167, 0.161, 0.176, hair, rTorso)
  oval(0, 0.79, 0.063, 0.153, 0.135, 0.128, hair, rTorso)
  for (let j = -2; j <= 2; j++)
    oval(j * 0.056, 0.948, 0.012, 0.065, 0.09, 0.105, hair, rTorso)
  for (let j = -1; j <= 1; j++)
    box(j * 0.063, 0.34, 0.176, 0.04, 0.185, 0.015, white, rTorso).rotation.z =
      -0.36
  oval(0, 0, 0, 0.221, 0.152, 0.157, pants, rHip)
  const rLimbs = []
  for (const s of [-1, 1]) {
    const thigh = group(s * 0.122, 0, 0, rHip),
      shin = group(0, -0.416, 0, thigh),
      arm = group(s * 0.278, 0.521, 0, rTorso),
      fore = group(0, -0.31, 0, arm)
    limb(thigh, -0.2, 0.423, 0.122, 0.098, pants)
    oval(0, -0.407, 0, 0.097, 0.106, 0.102, pants, thigh)
    limb(shin, -0.17, 0.36, 0.1, 0.064, 0x292b39)
    limb(shin, -0.325, 0.067, 0.076, 0.073, pants)
    limb(shin, -0.368, 0.057, 0.062, 0.06, shoe)
    box(0, -0.415, -0.05, 0.156, 0.096, 0.266, pants, shin)
    box(0, -0.46, -0.05, 0.16, 0.044, 0.284, shoe, shin)
    box(0, -0.416, 0.086, 0.106, 0.039, 0.01, orange, shin)
    oval(0, 0, 0, 0.102, 0.108, 0.122, orange, arm)
    limb(arm, -0.154, 0.31, 0.099, 0.081, orange)
    oval(0, -0.305, 0, 0.082, 0.081, 0.085, orange, arm)
    limb(fore, -0.12, 0.265, 0.084, 0.058, 0xe7470d)
    limb(fore, -0.243, 0.058, 0.066, 0.061, pants)
    oval(0, -0.333, 0, 0.06, 0.098, 0.068, skin, fore)
    rLimbs.push({ s, thigh, shin, arm, fore })
  }
  const rCloth = [],
    rPlates = [],
    rHood = rTorso.children.slice(2, 4)
  const rTint = (obj, field, shade = 1) => {
    obj.material = obj.material.clone()
    rCloth.push({ obj, field, shade })
    return obj
  }
  rBody.traverse((o) => {
    if (!o.isMesh) return
    const c = o.material.color.getHex(),
      field = palette.get(c)
    if (field) rTint(o, field, c === 0xca3811 ? 0.62 : c === 0xe7470d ? 0.85 : 1)
  })
  const rCap = group(0, 0.944, 0, rTorso),
    rBeanie = group(0, 0.946, 0, rTorso)
  rTint(oval(0, 0.017, 0, 0.19, 0.136, 0.197, white, rCap), 'pants')
  rTint(box(0, -0.017, -0.147, 0.35, 0.028, 0.24, white, rCap), 'accent')
  rTint(oval(0, 0.044, 0, 0.185, 0.164, 0.191, white, rBeanie), 'top')
  rTint(limb(rBeanie, -0.004, 0.075, 0.184, 0.196, white), 'accent')
  const rCloak = group(0, 0.56, 0.165, rTorso),
    rJacket = group(0, 0.31, -0.168, rTorso)
  rCloak.rotation.x = -0.25
  rTint(box(0, -0.47, 0.02, 0.54, 0.94, 0.046, white, rCloak), 'top', 0.72)
  rTint(box(0, -0.899, 0.021, 0.56, 0.054, 0.053, white, rCloak), 'accent')
  rTint(box(0, 0, 0, 0.026, 0.54, 0.028, white, rJacket), 'accent')
  const rPlate = (o, k) => {
    o.material = o.material.clone()
    rPlates.push([o, k])
    return o
  }
  rPlate(oval(0, 0.915, 0, 0.203, 0.202, 0.214, white, rTorso), 'Helmet')
  rPlate(box(0, 0.82, -0.173, 0.36, 0.09, 0.086, white, rTorso), 'Helmet')
  rPlate(box(0, 0.36, 0, 0.48, 0.38, 0.383, white, rTorso), 'Chestplate')
  for (const { arm, shin } of rLimbs) {
    rPlate(oval(0, 0, 0, 0.139, 0.16, 0.15, white, arm), 'Chestplate')
    rPlate(box(0, -0.35, -0.052, 0.185, 0.19, 0.259, white, shin), 'Boots')
  }
  const rFace = buildFace(rTorso)
  const rCrown = makeCrown(rTorso)
  const rWeapons = weapons(rLimbs[1].fore, false)
  rWeapons.root.position.y = -0.334
  const rBuckler = makeBuckler(rLimbs[0].fore, false)
  rBuckler.root.position.set(-0.08, -0.26, -0.06)
  rBuckler.root.rotation.y = Math.PI / 2

  let lastSig = ''
  function applyLook(outfit, armor = {}, expr = 'neutral', crown = false) {
    const outf = outfit || profiles.current.outfit
    const sig = JSON.stringify([outf, armor])
    if (sig !== lastSig) {
      lastSig = sig
      for (const { obj, field, shade } of rCloth) {
        if (!outf[field]) continue
        obj.material.color.set(outf[field]).multiplyScalar(shade)
        if (field === 'accent')
          obj.material.emissive.copy(obj.material.color).multiplyScalar(0.6)
      }
      for (const [o, k] of rPlates) {
        o.visible = !!armor[k]
        const heavy = armor[k] === 'Vanguard'
        o.material.color.set(
          heavy ? 0x495673 : armor[k] === 'Shadowstalker' ? 0x9146cf : 0x75e6dd,
        )
        o.material.metalness = 0.32
        o.material.roughness = 0.36
      }
      for (const o of rHood) o.visible = outf.style === 'Hoodie'
      rCloak.visible = outf.style === 'Cloak'
      rJacket.visible = outf.style === 'Jacket'
      rBeanie.visible = outf.head === 'Beanie' && !armor.Helmet
      rCap.visible = outf.head === 'Cap' && !armor.Helmet
    }
    rCrown.root.visible = !!crown
    applyExpression(rFace, expr)
  }

  return {
    body: rBody,
    hip: rHip,
    torso: rTorso,
    limbs: rLimbs,
    face: rFace,
    crown: rCrown,
    weapons: rWeapons,
    buckler: rBuckler,
    applyLook,
  }
}
