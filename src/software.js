// Lightweight depth-buffered renderer for browsers without a WebGL 2 context.
// It consumes the same meshes, camera and instancing transforms as WebGL.
import * as T from './three.js'
const { min, max, abs, ceil, floor } = Math
const near = 0.09
const maps = new WeakMap()
function sampleMap(map) {
  const img = map?.image
  if (!img?.getContext) return null
  if (!maps.has(img))
    maps.set(
      img,
      img.getContext('2d').getImageData(0, 0, img.width, img.height).data,
    )
  return maps.get(img)
}
function clip(poly) {
  let out = [],
    a = poly.at(-1)
  for (const b of poly) {
    if (a.z >= near !== b.z >= near) {
      const t = (near - a.z) / (b.z - a.z)
      out.push({
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: near,
        u: a.u + (b.u - a.u) * t,
        v: a.v + (b.v - a.v) * t,
      })
    }
    if (b.z >= near) out.push(b)
    a = b
  }
  return out
}
export function software(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false }),
    matrix = new T.Matrix4(),
    model = new T.Matrix4(),
    instance = new T.Matrix4()
  let w,
    h,
    frame,
    depth,
    pixels,
    focal,
    widthCSS,
    heightCSS,
    low = false
  const normal = new T.Vector3(),
    sun = new T.Vector3(-0.66, 0.8, -0.55).normalize()
  const trans = []
  function setSize(width, height) {
    widthCSS = width
    heightCSS = height
    const s = min(1, (low ? 608 : 1024) / width, (low ? 400 : 720) / height)
    canvas.style.width = width + 'px'
    canvas.style.height = height + 'px'
    canvas.width = w = Math.round(width * s)
    canvas.height = h = Math.round(height * s)
    frame = ctx.createImageData(w, h)
    depth = new Float32Array(w * h)
    pixels = frame.data
  }
  function triangle(a, b, c, mat, shade) {
    const ia = 1 / a.z,
      ib = 1 / b.z,
      ic = 1 / c.z
    const ax = w * 0.5 + focal * a.x * ia,
      ay = h * 0.5 - focal * a.y * ia,
      bx = w * 0.5 + focal * b.x * ib,
      by = h * 0.5 - focal * b.y * ib,
      cx = w * 0.5 + focal * c.x * ic,
      cy = h * 0.5 - focal * c.y * ic
    const det = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
    if (abs(det) < 0.02 || (det > 0 && mat.side !== T.DoubleSide)) return
    const l = max(0, ceil(min(ax, bx, cx))),
      r = min(w - 1, floor(max(ax, bx, cx))),
      t = max(0, ceil(min(ay, by, cy))),
      d = min(h - 1, floor(max(ay, by, cy)))
    if (l > r || t > d) return
    let color = mat.color.getHex(),
      R = color >> 16,
      G = (color >> 8) & 255,
      B = color & 255
    const tex =
      mat.map?.image?.width === 512 &&
      mat.map.repeat.x === 1 &&
      mat.isMeshStandardMaterial
        ? null
        : sampleMap(mat.map)
    if (mat.map && !tex) {
      R = 195
      G = 190
      B = 186
    }
    const du = (cy - ay) / det,
      dv = (ay - by) / det,
      eu = (ax - cx) / det,
      ev = (bx - ax) / det
    const tiles = mat.map && mat.isMeshStandardMaterial
    const tw = tex && mat.map.image.width,
      th = tex && mat.map.image.height
    const fog = mat.isMeshBasicMaterial
      ? 0
      : min(0.94, 1 - Math.exp(-1 * (((a.z + b.z + c.z) / 3) * 0.019) ** 2))
    const light = shade * (1 - fog)
    for (let y = t; y <= d; y++) {
      let u = (l - ax) * du + (y - ay) * eu,
        v = (l - ax) * dv + (y - ay) * ev
      for (let x = l, idx = y * w + l; x <= r; x++, idx++, u += du, v += dv) {
        const s = 1 - u - v
        if (u < -0.00001 || v < -0.00001 || s < -0.00001) continue
        const iz = s * ia + u * ib + v * ic
        if (iz <= depth[idx]) continue
        let rr = R,
          gg = G,
          bb = B,
          alpha = mat.opacity
        if (tiles) {
          const tx =
              ((s * ia * a.u + u * ib * b.u + v * ic * c.u) *
                mat.map.repeat.x) /
              iz,
            ty =
              ((s * ia * a.v + u * ib * b.v + v * ic * c.v) *
                mat.map.repeat.y) /
              iz
          const line = min(abs(tx - Math.round(tx)), abs(ty - Math.round(ty)))
          const tone =
            line < 0.005 ? 0.76 : 1 - ((floor(tx) + floor(ty)) % 2) * 0.024
          rr = 185 * tone
          gg = 182 * tone
          bb = 179 * tone
        } else if (tex) {
          let tx = (s * ia * a.u + u * ib * b.u + v * ic * c.u) / iz,
            ty = 1 - (s * ia * a.v + u * ib * b.v + v * ic * c.v) / iz
          let i =
            4 *
            (min(th - 1, max(0, floor(ty * th))) * tw +
              min(tw - 1, max(0, floor(tx * tw))))
          rr = tex[i]
          gg = tex[i + 1]
          bb = tex[i + 2]
          alpha *= tex[i + 3] / 255
        }
        if (alpha < 0.01) continue
        if (mat.depthWrite) depth[idx] = iz
        let k = 4 * idx
        pixels[k] = (rr * light + fog * 255) * alpha + pixels[k] * (1 - alpha)
        pixels[k + 1] =
          (gg * light + fog * 198) * alpha + pixels[k + 1] * (1 - alpha)
        pixels[k + 2] =
          (bb * light + fog * 179) * alpha + pixels[k + 2] * (1 - alpha)
      }
    }
  }
  function render(scene, cam, active) {
    if (low !== !!active) {
      low = !!active
      setSize(widthCSS, heightCSS)
    }
    scene.updateMatrixWorld()
    focal = h * 0.5 * cam.projectionMatrix.elements[5]
    depth.fill(0)
    trans.length = 0
    const tint = scene.userData.sky || [1, 1, 1]
    const horizon = h * 0.5 - focal * Math.tan(-cam.rotation.x)
    for (let y = 0; y < h; y++) {
      let mix = max(0, min(1, (horizon - y) / (0.42 * h))),
        i = y * w * 4
      pixels[i] = (255 - 114 * mix) * tint[0]
      pixels[i + 1] = (202 - 65 * mix) * tint[1]
      pixels[i + 2] = (166 + 29 * mix) * tint[2]
      pixels[i + 3] = 255
      for (let n = 1; n < w; n *= 2)
        pixels.copyWithin(i + n * 4, i, i + min(w - n, n) * 4)
    }
    const glow = new T.Vector3(-0.34, 0.23, -1)
      .normalize()
      .transformDirection(cam.matrixWorldInverse)
    if (glow.z < -0.2) {
      const x0 = w * 0.5 - (focal * glow.x) / glow.z,
        y0 = h * 0.5 + (focal * glow.y) / glow.z
      for (let y = max(0, floor(y0 - 0.34 * h)); y < min(h, y0 + 0.34 * h); y++)
        for (
          let x = max(0, floor(x0 - 0.34 * h));
          x < min(w, x0 + 0.34 * h);
          x++
        ) {
          let d = ((x - x0) ** 2 + (y - y0) ** 2) / (h * h),
            i = (y * w + x) * 4,
            a = d < 0.002 ? 1 : 0.49 * Math.exp(-42 * d)
          pixels[i] += a * (255 - pixels[i])
          pixels[i + 1] += a * (249 - pixels[i + 1])
          pixels[i + 2] += a * (207 - pixels[i + 2])
        }
    }
    const draw = []
    scene.traverseVisible((o) => {
      if (o.isMesh && !o.material.isShaderMaterial) draw.push(o)
    })
    draw.sort((a, b) => Number(b.receiveShadow) - Number(a.receiveShadow))
    draw.forEach((obj) => {
      if (
        !obj.receiveShadow &&
        obj.geometry.type === 'BoxGeometry' &&
        obj.position.y < -6.85 &&
        obj.scale.x < 5
      )
        return
      const g = obj.geometry,
        m = obj.material,
        pos = g.attributes.position,
        uv = g.attributes.uv,
        norm = g.attributes.normal
      const index = g.index?.array
      for (let i = 0; i < (obj.isInstancedMesh ? obj.count : 1); i++) {
        if (obj.isInstancedMesh) {
          obj.getMatrixAt(i, instance)
          model.multiplyMatrices(obj.matrixWorld, instance)
        } else model.copy(obj.matrixWorld)
        matrix.multiplyMatrices(cam.matrixWorldInverse, model)
        const e = matrix.elements,
          radius = model.getMaxScaleOnAxis() * 1.5
        if (
          !obj.receiveShadow &&
          g.type === 'BoxGeometry' &&
          model.elements[13] < -6.8 &&
          radius < 6
        )
          continue
        if (
          e[14] > radius ||
          abs(e[12]) > radius + ((radius - e[14]) * w) / (2 * focal) ||
          abs(e[13]) > radius + ((radius - e[14]) * h) / (2 * focal)
        )
          continue
        const vertices = []
        for (let j = 0; j < pos.count; j++) {
          let x = pos.getX(j),
            y = pos.getY(j),
            z = pos.getZ(j)
          vertices.push({
            x: e[0] * x + e[4] * y + e[8] * z + e[12],
            y: e[1] * x + e[5] * y + e[9] * z + e[13],
            z: -(e[2] * x + e[6] * y + e[10] * z + e[14]),
            u: uv?.getX(j) || 0,
            v: uv?.getY(j) || 0,
          })
        }
        for (let j = 0; j < (index?.length || pos.count); j += 3) {
          const id = index ? index[j] : j,
            a = vertices[id],
            b = vertices[index ? index[j + 1] : j + 1],
            c = vertices[index ? index[j + 2] : j + 2]
          if (max(a.z, b.z, c.z) < near) continue
          normal.fromBufferAttribute(norm, id).transformDirection(model)
          const shade = m.isMeshBasicMaterial
            ? 1
            : 0.69 + 0.2 * normal.y + 0.35 * max(0, normal.dot(sun))
          let poly = [a, b, c]
          if (min(a.z, b.z, c.z) < near) poly = clip(poly)
          for (let t = 2; t < poly.length; t++) {
            if (m.transparent)
              trans.push([poly[0], poly[t - 1], poly[t], m, shade])
            else triangle(poly[0], poly[t - 1], poly[t], m, shade)
          }
        }
      }
    })
    trans.sort((a, b) => b[0].z - a[0].z)
    for (const row of trans) triangle(...row)
    ctx.putImageData(frame, 0, 0)
  }
  return { setSize, render, setPixelRatio() {}, shadowMap: {} }
}
