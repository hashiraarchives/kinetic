import { construct } from './plaza.js'
import {
  T,
  group,
  mesh,
  box,
  texture,
  dark,
  tile,
  white,
  orange,
} from './world.js'
export const portals = [
  ['Arena', -14.3, 0xffd24d],
  ['Wardrobe', -9.55, 0xffb869],
  ['Training', -4.8, 0x3aecd0],
  ['Play', 0, 0xff7632],
  ['Creative', 4.8, 0xa492ff],
  ['Adventure', 9.55, 0xff5273],
]
export const hub = group(),
  courtyard = [{ x: 0, y: 0, z: 0, w: 106, d: 96 }]
const particles = []
const pavement = tile.clone()
pavement.map = tile.map.clone()
pavement.map.wrapS = pavement.map.wrapT = T.RepeatWrapping
pavement.map.repeat.set(53, 48)
box(0, -0.22, 0, 106, 0.44, 96, pavement, hub)
box(0, -4.2, 0, 105.8, 7.6, 95.8, dark, hub)
for (const [name, x, color] of portals) {
  const z = -9.5,
    g = group(x, 0, z, hub),
    glow = new T.MeshBasicMaterial({ color }),
    hex = '#' + color.toString(16)
  const put = (x, y, z, w, h, d, c) => box(x, y, z, w, h, d, c, g)
  put(0, 0.04, 0, 4.5, 0.08, 2, dark)
  for (const s of [-1, 1]) {
    put(1.94 * s, 2.03, 0, 0.42, 4.06, 0.7, dark)
    put(1.72 * s, 2.02, 0.35, 0.118, 3.98, 0.12, glow)
    put(1.94 * s, 0.35, 0, 0.64, 0.7, 0.97, 0x474856)
    for (let j = 0; j < 3; j++)
      put(1.95 * s, 3.1 + j * 0.18, 0.37, 0.23, 0.07, 0.04, glow)
  }
  put(0, 4, 0, 4.29, 0.36, 0.78, dark)
  put(0, 3.83, 0.37, 3.5, 0.105, 0.1, glow)
  put(0, 0.1, 0.65, 3.48, 0.042, 0.28, glow)
  const veil = texture((c, n) => {
    const a = c.createLinearGradient(0, 0, 0, n)
    a.addColorStop(0, hex + 'b0')
    a.addColorStop(0.4, hex + '50')
    a.addColorStop(1, hex + 'ef')
    c.fillStyle = a
    c.fillRect(0, 0, n, n)
    c.strokeStyle = hex
    c.lineWidth = 9
    c.shadowBlur = 30
    c.shadowColor = hex
    for (let i = 0; i < 4; i++) {
      c.globalAlpha = 1 - i * 0.22
      c.strokeRect(12 + i * 24, 12 + i * 24, n - 24 - i * 48, n - 24 - i * 48)
    }
    c.globalAlpha = 1
    c.fillStyle = 'white'
    c.beginPath()
    if (name === 'Wardrobe') {
      c.moveTo(212, 196)
      for (const [x, y] of [
        [236, 196],
        [256, 214],
        [276, 196],
        [300, 196],
        [347, 235],
        [320, 263],
        [301, 247],
        [301, 326],
        [211, 326],
        [211, 247],
        [192, 263],
        [165, 235],
      ])
        c.lineTo(x, y)
      c.fill()
    } else if (name === 'Arena') {
      c.strokeStyle = 'white'
      c.lineWidth = 16
      c.arc(256, 256, 84, 0, Math.PI * 2)
      c.stroke()
      c.beginPath()
      c.fillStyle = 'white'
      c.arc(224, 256, 22, 0, Math.PI * 2)
      c.arc(288, 256, 22, 0, Math.PI * 2)
      c.fill()
    } else if (name === 'Adventure') {
      c.strokeStyle = 'white'
      c.lineWidth = 16
      for (const s of [-1, 1]) {
        c.moveTo(256 + s * 71, 188)
        c.lineTo(256 - s * 71, 328)
        c.moveTo(256 - s * 77, 273)
        c.lineTo(256 - s * 14, 336)
      }
      c.stroke()
    } else if (name === 'Play') {
      c.moveTo(220, 193)
      c.lineTo(318, 256)
      c.lineTo(220, 319)
      c.fill()
    } else if (name === 'Training') {
      for (let j = 0; j < 3; j++) {
        c.fillRect(185 + j * 48, 284 - j * 38, 42, 28)
      }
    } else {
      c.strokeStyle = 'white'
      c.moveTo(256, 187)
      for (let [a, b] of [
        [322, 221],
        [322, 293],
        [256, 329],
        [190, 293],
        [190, 221],
        [256, 187],
        [322, 221],
        [256, 258],
        [190, 221],
      ])
        c.lineTo(a, b)
      c.moveTo(256, 258)
      c.lineTo(256, 329)
      c.stroke()
    }
  })
  mesh(
    new T.PlaneGeometry(3.45, 3.8),
    new T.MeshBasicMaterial({
      map: veil,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
    }),
    0,
    1.96,
    0.13,
    g,
    false,
  )
  let label = texture((c, n) => {
    c.fillStyle = '#151a27'
    c.fillRect(0, 0, n, n)
    c.fillStyle = hex
    c.fillRect(0, n - 20, n, 20)
    c.fillStyle = 'white'
    c.textAlign = 'center'
    c.scale(1, 3.9)
    c.font = 'italic 900 79px Arial'
    c.fillText(name.toUpperCase(), 256, 94, 451)
  })
  mesh(
    new T.PlaneGeometry(3.86, 0.92),
    new T.MeshBasicMaterial({ map: label }),
    0,
    4.5,
    0.42,
    g,
    false,
  )
  for (let i = 0; i < 22; i++)
    particles.push(
      put(
        Math.random() * 3.25 - 1.625,
        Math.random() * 3.7,
        0.6 + Math.random() * 0.4,
        0.042,
        0.062,
        0.043,
        glow,
      ),
    )
  let lane = group(x / 2, 0.014, -5.2, hub)
  lane.rotation.y = -Math.atan2(x, 8.6)
  for (let i = 0; i < 3; i++)
    for (let s of [-1, 1])
      box(
        s * 0.33,
        0,
        -1.65 + i * 0.53,
        0.79,
        0.017,
        0.143,
        glow,
        lane,
      ).rotation.y = -s * 0.49
  for (let s of [-1, 1]) box(s * 0.98, 0, -0.2, 0.07, 0.014, 5.6, glow, lane)
}
for (let s of [-1, 1]) {
  for (let i = 0; i < 5; i++) {
    const x = 31.5 * s,
      z = -12 + 6.3 * i
    box(x, 0.45, z, 2.6, 0.9, 3.8, dark, hub)
    courtyard.push({ x, y: 0.9, z, w: 2.6, d: 3.8 })
    box(x, 0.93, z, 2.48, 0.12, 3.72, 0x38665b, hub)
    box(x, 2, z, 0.22, 2.3, 0.22, dark, hub)
    for (let j = 0; j < 3; j++)
      mesh(
        new T.ConeGeometry(1.56 - j * 0.28, 2.9, 8),
        [0x193f48, 0x245657, 0x337460][j],
        x,
        2.5 + j * 0.95,
        z,
        hub,
      )
  }
  for (let j = 0; j < 3; j++) {
    // Generous 0.95 m spacing between cubes so players can walk freely between or jump across without pinching
    let x = s * (5.3 + j * 2.55),
      y = 0.55 + j * 0.56,
      z = 1
    courtyard.push({ x, y, z, w: 1.6, d: 2, h: y, kind: 4 })
    box(x, y / 2, z, 1.6, y, 2, dark, hub)
    box(x, y - 0.015, z, 1.62, 0.04, 2.02, orange, hub)
  }
  courtyard.push({ x: s * 5.3, y: 1, z: -5, w: 3, d: 0.14, kind: 3, h: 1 })
  box(s * 5.3, 0.95, -5, 3, 0.1, 0.14, orange, hub)
  for (let i of [-1, 1])
    box(s * 5.3 + i * 1.36, 0.46, -5, 0.08, 0.92, 0.08, dark, hub)
}
for (let i = 0; i < 48; i++) {
  let a = (i * Math.PI) / 24
  box(
    2.45 * Math.sin(a),
    0.018,
    2 + 2.45 * Math.cos(a),
    0.26,
    0.021,
    0.114,
    i % 4 ? white : orange,
    hub,
  ).rotation.y = a
}
construct(hub, courtyard)
export function animateHub(dt) {
  for (let p of particles)
    p.position.y = 0.1 + ((p.position.y - 0.1 + dt * 0.64) % 3.63)
}
