import { inside } from './physics.js'
export const items = [
  null,
  ['Empty hands'],
  ['Stone block', 2, 2, 2],
  ['Railing', 3, 1, 0.16],
  ['Short wall', 3, 1.5, 0.6],
  ['Precision pillar', 1, 2.5, 1],
  ['Wall-run panel', 5, 4, 0.4],
  ['Landing mat', 3, 0.14, 3],
  ['Checkpoint', 2, 0.12, 2],
  ['Start / finish gate', 3, 0.1, 1],
  ['Rope climbing net', 4, 4, 0.25],
  ['Trampoline', 3, 0.36, 3],
]
const intersect = (a, b) =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 0.001 &&
  Math.abs(a.z - b.z) < (a.d + b.d) / 2 - 0.001 &&
  a.y - a.h < b.y - 0.001 &&
  a.y > b.y - b.h + 0.001
export function piece(kind, x, base, z, q) {
  const [, nameW, h, nameD] = items[kind]
  return {
    kind,
    x,
    y: base + h,
    z,
    q,
    w: q % 2 ? nameD : nameW,
    h,
    d: q % 2 ? nameW : nameD,
  }
}
export function valid(b, list) {
  return (
    list.length < 400 &&
    Math.abs(b.x) + b.w / 2 <= 24 &&
    Math.abs(b.z) + b.d / 2 <= 24 &&
    b.y <= 32 &&
    b.y >= b.h &&
    !(inside(b, 0, 0, 0.6) && b.y - b.h < 2) &&
    !list.some((o) =>
      intersect(
        {
          ...b,
          y: b.kind === 9 ? b.y + 3.5 : b.y,
          h: b.kind === 9 ? b.h + 3.5 : b.h,
        },
        {
          ...o,
          y: o.kind === 9 ? o.y + 3.5 : o.y,
          h: o.kind === 9 ? o.h + 3.5 : o.h,
        },
      ),
    ) &&
    (b.kind !== 9 || list.filter((o) => o.kind === 9).length < 2)
  )
}
export function parseCourse(str) {
  const obj = JSON.parse(str)
  if (
    obj?.version !== 1 ||
    !Array.isArray(obj.pieces) ||
    obj.pieces.length > 400
  )
    throw Error('Unknown course format')
  const list = []
  for (const row of obj.pieces) {
    if (!Array.isArray(row) || row.length !== 5 || !row.every(Number.isFinite))
      throw Error('Invalid piece data')
    const [k, x, y, z, q] = row
    if (
      !Number.isInteger(k) ||
      k < 2 ||
      k > 11 ||
      !Number.isInteger(q) ||
      q < 0 ||
      q > 3
    )
      throw Error('Invalid item or rotation')
    let b = piece(k, x, y, z, q)
    if (!valid(b, list)) throw Error('Pieces overlap or exceed the build area')
    list.push(b)
  }
  return list
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  const b64 =
    typeof btoa === 'function'
      ? btoa(bin)
      : Buffer.from(bytes).toString('base64')
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(token) {
  const pad = token.replace(/-/g, '+').replace(/_/g, '/')
  const padded = pad + '='.repeat((4 - (pad.length % 4)) % 4)
  if (typeof atob === 'function') {
    const bin = atob(padded)
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return new TextDecoder().decode(bytes)
  }
  return Buffer.from(padded, 'base64').toString('utf8')
}

export function encodeCourseHash(jsonStr) {
  const list = parseCourse(jsonStr)
  const compact = JSON.stringify({
    version: 1,
    pieces: list.map(({ kind, x, y, h, z, q }) => [
      kind,
      x,
      +(y - h).toFixed(4),
      z,
      q,
    ]),
  })
  return '#course=' + toBase64Url(compact)
}

export function decodeCourseHash(hash) {
  if (typeof hash !== 'string') return null
  const match = hash.match(/(?:^|[#&])course=([A-Za-z0-9_-]+)/)
  if (!match || match[1].length > 80000) return null
  try {
    const json = fromBase64Url(match[1])
    parseCourse(json)
    return json
  } catch {
    return null
  }
}
