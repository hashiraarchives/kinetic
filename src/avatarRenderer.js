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
for (let s of [-1, 1])
  box(s * 0.065, 0.79, -0.169, 0.032, 0.021, 0.02, 0x231922, torso)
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
function weapons(parent, first) {
  const root = group(0, 0, 0, parent)
  if (first) root.scale.setScalar(0.52)
  const spear = group(0, 0, 0, root),
    bow = group(0, 0, 0, root)
  box(0, 0, 0, 0.037, 0.037, 1.95, 0x724636, spear)
  mesh(
    new T.ConeGeometry(0.083, 0.36, 6),
    0x93ffee,
    0,
    0,
    -1.1,
    spear,
  ).rotation.x = -Math.PI / 2
  const strings = [],
    blade = group(0, 0, 0, root)
  const edge = new T.MeshBasicMaterial({ color: 0x73ffee })
  box(0, 0, 0, 0.06, 0.065, 0.42, 0x252d46, blade)
  box(0, 0, -0.16, 0.1, 0.39, 0.064, 0xffb35d, blade)
  box(0, 0, -0.65, 0.053, 0.13, 0.94, 0x506a88, blade)
  box(0, 0.062, -0.65, 0.056, 0.024, 0.94, edge, blade)
  mesh(
    new T.ConeGeometry(0.081, 0.26, 4),
    edge,
    0,
    0,
    -1.24,
    blade,
  ).rotation.x = -Math.PI / 2
  const material = new T.MeshBasicMaterial({
    color: 0x85ffed,
    transparent: true,
    opacity: 0.6,
    side: T.DoubleSide,
    depthWrite: false,
  })
  const arc = mesh(
    new T.RingGeometry(0.85, 1.25, 20, 1, 0, 1.22),
    material,
    0,
    0,
    0,
    root,
    false,
  )
  arc.rotation.x = -Math.PI / 2
  const streak = box(0, 0, -0.77, 0.095, 0.1, 1.18, material, root, false)
  for (let s of [-1, 1]) {
    box(0, s * 0.31, 0.092, 0.055, 0.68, 0.058, 0xe29950, bow).rotation.x =
      s * 0.33
    strings.push(box(0, s * 0.31, 0.201, 0.012, 0.62, 0.012, white, bow))
  }
  return { spear, bow, root, strings, blade, arc, streak, material }
}
const held = weapons(limbs[1].fore, false),
  fp = weapons(hands[1], true)
held.root.position.y = -0.334
fp.root.position.z = -0.27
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
  } = p.pose || {}
  const draw = p.weapon === 2 ? p.draw || 0 : 0,
    kick = (p.recoil || 0) / 0.18,
    aim = p.aim ? 1 : 0
  const tremor = draw > 0.97 ? 0.004 * Math.sin(time * 81) : 0
  const bob = Math.sin(time * 11) * Math.min(0.021, p.speed * 0.0026)
  hands.forEach((a, i) => {
    a.rotation.x = -0.3 + tilt + kick * 0.12
    a.rotation.y = (i ? 0.22 : -0.22) + yaw + (i ? swing * 0.65 : 0)
    a.position.y =
      -0.24 + (i ? bob : -bob) + aim * 0.077 + dip + tremor - kick * 0.034
    a.position.z =
      -0.37 -
      (i ? 0.235 * thrust : 0) +
      (i ? 0.065 : 0.102) * draw +
      kick * 0.08
    a.position.x =
      (i ? 0.275 : -0.275) + yaw * 0.24 + (i ? -0.122 * draw : 0.245 * draw)
  })
  for (const w of [fp, held]) {
    w.spear.visible = p.weapon === 3
    w.bow.visible = p.weapon === 2
    w.blade.visible = p.weapon === 4
    w.blade.rotation.x = 0.66 - 0.45 * thrust
    w.root.rotation.y = swing * 0.68
    w.arc.visible = w.blade.visible && trail > 0
    w.streak.visible = w.spear.visible && trail > 0
    w.arc.rotation.z = Math.PI / 2 - 1.14
    w.material.opacity = trail * 0.56
    w.strings.forEach((o, i) => {
      o.position.z = 0.201 + 0.27 * draw
      o.scale.y = Math.hypot(0.62, 0.54 * draw)
      o.rotation.x = (i ? -1 : 1) * Math.atan2(0.54 * draw, 0.62)
    })
  }
  if (
    p.weapon > 1 &&
    p.weapon < 5 &&
    !['Hanging', 'Climb', 'Vault', 'Roll', 'Pull-up'].includes(p.action)
  ) {
    limbs[1].arm.rotation.x =
      1.09 + thrust * 0.46 + tilt + dip + bob - kick * 0.21 - draw * 0.16
    limbs[1].arm.rotation.z += yaw - swing * 0.81
    limbs[1].fore.rotation.x = 0.32 + draw * 0.37
    held.root.rotation.x = -1.41 - thrust * 0.45 + kick * 0.18
    if (p.weapon === 2 && aim) {
      limbs[0].arm.rotation.x = 1.16 - draw * 0.53
      limbs[0].fore.rotation.x = 0.32 + draw * 0.83
      limbs[0].arm.rotation.z = 0.54
    }
  }
}
