import { T, group, scene, cam, $ } from './world.js'
import { createAvatarRig, applyBoxingPose } from './avatarRenderer.js'
import { net } from './netService.js'

const { sin, cos, atan2, min, max, hypot, PI } = Math
const V = T.Vector3

export const remoteRoot = group(0, 0, 0, scene)

const avatars = new Map()
const projVec = new V()

function ensureAvatar(peer) {
  let entry = avatars.get(peer.id)
  if (!entry) {
    const rig = createAvatarRig(remoteRoot)
    const tag = document.createElement('div')
    tag.className = 'remoteTag'
    const nameEl = document.createElement('span')
    nameEl.className = 'rName'
    const bubbleEl = document.createElement('div')
    bubbleEl.className = 'rBubble'
    bubbleEl.hidden = true
    tag.append(bubbleEl, nameEl)
    $('remoteTags').append(tag)
    entry = {
      id: peer.id,
      rig,
      tag,
      nameEl,
      bubbleEl,
      x: peer.x || 0,
      y: peer.y || 0,
      z: peer.z || 0,
      face: peer.face || 0,
      phase: 0,
      boxing: 0,
    }
    avatars.set(peer.id, entry)
  }
  return entry
}

function removeAvatar(id) {
  const entry = avatars.get(id)
  if (!entry) return
  remoteRoot.remove(entry.rig.body)
  entry.tag.remove()
  avatars.delete(id)
}

net.on('leave', (peer) => removeAvatar(peer.id))

// Real-life anatomical multi-part hitboxes for PVP targeting against remote players.
export function remoteHitboxes(peer) {
  const entry = avatars.get(peer.id)
  const x = entry ? entry.x : peer.x || 0
  const y = entry ? entry.y : peer.y || 0
  const z = entry ? entry.z : peer.z || 0
  const face = entry ? entry.face : peer.face || 0
  const prone = peer.action === 'Prone'
  const cf = cos(face),
    sf = sin(face)
  if (prone) {
    return [
      { zone: 'head', center: new V(x - sf * 0.45, y + 0.34, z - cf * 0.45), radius: 0.28 },
      { zone: 'torso', center: new V(x, y + 0.28, z), radius: 0.36 },
      { zone: 'legs', center: new V(x + sf * 0.5, y + 0.24, z + cf * 0.5), radius: 0.32 },
    ]
  }
  return [
    { zone: 'head', center: new V(x, y + 1.68, z), radius: 0.26 },
    { zone: 'torso', center: new V(x, y + 1.15, z), radius: 0.36 },
    { zone: 'arm', center: new V(x - cf * 0.34, y + 1.18, z + sf * 0.34), radius: 0.22 },
    { zone: 'arm', center: new V(x + cf * 0.34, y + 1.18, z - sf * 0.34), radius: 0.22 },
    { zone: 'legs', center: new V(x, y + 0.46, z), radius: 0.3 },
  ]
}

export function getRemoteAvatarPos(id) {
  const entry = avatars.get(id)
  return entry ? new V(entry.x, entry.y, entry.z) : null
}

export function updateRemoteAvatars(game, dt, elapsed) {
  const now = Date.now()
  net.prune(now)

  // Clean up avatars for disconnected peers
  for (const id of avatars.keys()) {
    if (!net.peers.has(id)) removeAvatar(id)
  }

  const ease = 1 - Math.exp(-dt * 14)
  for (const peer of net.peers.values()) {
    const entry = ensureAvatar(peer)
    const visible = peer.mode === game.mode && !game.paused
    entry.rig.body.visible = visible
    entry.tag.hidden = !visible
    if (!visible) continue

    const tx = peer.x || 0,
      ty = peer.y || 0,
      tz = peer.z || 0,
      tf = peer.face || 0
    if (hypot(tx - entry.x, ty - entry.y, tz - entry.z) > 10) {
      entry.x = tx
      entry.y = ty
      entry.z = tz
      entry.face = tf
    } else {
      entry.x += (tx - entry.x) * ease
      entry.y += (ty - entry.y) * ease
      entry.z += (tz - entry.z) * ease
      const df = atan2(sin(tf - entry.face), cos(tf - entry.face))
      entry.face += df * ease
    }

    const { body, hip, torso, limbs, crown, weapons, buckler, applyLook } = entry.rig
    applyLook(peer.outfit, peer.armor, peer.expr || 'neutral', !!peer.crown)
    if (crown?.root.visible) {
      crown.halo.rotation.z = elapsed * 1.4
      crown.halo.position.y = 0.14 + sin(elapsed * 3.2) * 0.024
    }

    const spd = hypot(peer.vx || 0, peer.vz || 0)
    const run = min(1, spd / 5)
    entry.phase += dt * (6 + spd * 1.45)

    body.position.set(entry.x, entry.y, entry.z)
    body.rotation.y = entry.face
    hip.position.y = 0.895 + 0.014 * sin(elapsed * 3) + run * 0.009 * sin(entry.phase * 2)
    hip.rotation.set(0, 0, 0)
    torso.rotation.set(-0.035 - run * 0.24, 0, 0)

    const a = peer.action || ''
    const air = !peer.grounded && !['Prone', 'Net', 'Hanging'].includes(a)
    for (const { s, thigh, shin, arm, fore } of limbs) {
      const stride = s * sin(entry.phase) * run
      thigh.rotation.set(air ? 0.49 + s * 0.51 : stride * 0.8 + 0.16 * run, 0, s * 0.1)
      shin.rotation.set(air ? -0.89 + s * 0.22 : -max(0, s * cos(entry.phase)) * 0.91 * run, 0, 0)
      arm.rotation.set(air ? 0.55 - s * 1.1 : -stride * 0.91 - 0.21 - run * 0.3, 0, s * (0.14 + 0.12 * run))
      fore.rotation.set(0.31 + 0.81 * run, 0, 0)
    }

    if (a === 'Prone') {
      const crawl = min(1, spd / 1.8)
      hip.position.y = 0.24
      hip.rotation.set(-PI / 2 + 0.08, 0, 0)
      torso.rotation.x = 0.34
      for (const { s, thigh, shin, arm, fore } of limbs) {
        const cyc = s * sin(entry.phase * 0.85) * crawl
        thigh.rotation.x = -0.1 + max(0, cyc) * 0.65
        shin.rotation.x = -0.25 - max(0, cyc) * 0.85
        arm.rotation.x = 2.15 + cyc * 0.62
        arm.rotation.z = s * 0.42
        fore.rotation.x = 0.72
      }
    } else if (a === 'Net') {
      hip.position.y = 0.92
      hip.rotation.set(0.08, 0, 0)
      for (const { s, thigh, shin, arm, fore } of limbs) {
        arm.rotation.x = 2.35
        arm.rotation.z = s * 0.38
        fore.rotation.x = 0.45
        thigh.rotation.x = 0.58
        shin.rotation.x = -0.82
      }
    }

    // Weapons, combo swings, bow draw & Buckler guard/parry
    const wSlot = peer.weapon || 1
    const atk = peer.attack
    const swing =
      atk?.phase === 'strike'
        ? 0.9
        : atk?.phase === 'anticipation'
          ? -0.45
          : atk?.phase === 'recovery'
            ? 0.25
            : 0
    const comboDir = atk?.step === 1 ? -1 : 1
    const draw = wSlot === 2 ? peer.draw || 0 : 0
    const guarding = !!peer.guarding
    const parry = min(1, (peer.parryFlash || 0) / 0.25)

    weapons.bow.visible = wSlot === 2
    weapons.arrow.visible = wSlot === 2 && draw > 0.02
    weapons.arrow.position.z = 0.27 * draw
    weapons.spear.visible = wSlot === 3
    weapons.blade.visible = wSlot === 4
    weapons.skyblade.visible = wSlot === 6
    weapons.arc.visible = (wSlot === 4 || wSlot === 6) && atk?.phase === 'strike'
    weapons.streak.visible = wSlot === 3 && atk?.phase === 'strike'
    weapons.arc.scale.set(comboDir * (wSlot === 6 ? 1.45 : 1), wSlot === 6 ? 1.45 : 1, 1)
    weapons.root.rotation.y = swing * 0.78 * comboDir

    buckler.root.visible = (peer.mode === 'Adventure' || peer.pvp) && wSlot !== 2 && wSlot !== 6
    buckler.ward.color.set(parry > 0.05 ? 0xffdf6b : guarding ? 0x7dfcff : 0x56c9c2)
    buckler.ward.opacity = parry > 0.05 ? 0.95 : guarding ? 0.85 : 0.35

    if (wSlot > 1 && wSlot !== 5 && a !== 'Prone' && a !== 'Net') {
      limbs[1].arm.rotation.x = 1.09 + swing * 0.56 - draw * 0.16
      limbs[1].arm.rotation.z -= swing * 0.85 * comboDir
      limbs[1].fore.rotation.x = 0.32 + draw * 0.37
      weapons.root.rotation.x = -1.41 - swing * 0.45
      torso.rotation.y += swing * 0.4 * comboDir + draw * 0.34
      if (wSlot === 2 && draw > 0.02) {
        limbs[0].arm.rotation.x = 1.16 - draw * 0.53
        limbs[0].fore.rotation.x = 0.32 + draw * 0.83
        limbs[0].arm.rotation.z = 0.54
      }
    } else if (a !== 'Prone' && a !== 'Net') {
      const boxTarget = peer.boxing || peer.punch ? 1 : 0
      entry.boxing +=
        (boxTarget - entry.boxing) *
        (1 - Math.exp(-dt * (boxTarget ? 18 : 9)))
      if (entry.boxing > 0.01 || peer.punch) {
        applyBoxingPose(limbs, torso, hip, peer.punch, entry.boxing, elapsed)
      }
    }
    if (guarding || parry > 0.05) {
      limbs[0].arm.rotation.x = 1.28 + parry * 0.32
      limbs[0].arm.rotation.z = -0.58
      limbs[0].fore.rotation.x = 0.92 - parry * 0.36
    }

    // Project floating name tag + PVP badge + speech bubble
    projVec.set(entry.x, entry.y + (a === 'Prone' ? 1.1 : 2.38), entry.z).project(cam)
    const onScreen = projVec.z > 0 && projVec.z < 1 && Math.abs(projVec.x) < 1.02
    entry.tag.hidden = !onScreen
    if (onScreen) {
      entry.tag.style.left = (projVec.x + 1) * 50 + '%'
      entry.tag.style.top = (1 - projVec.y) * 50 + '%'
      const pvpBadge = peer.pvp ? ' ⚔️ ' + Math.round(peer.hp ?? 100) + ' HP' : ''
      const crownPrefix = peer.crown ? '👑 ' : ''
      const titlePrefix = peer.title ? peer.title + ' · ' : ''
      entry.nameEl.textContent = crownPrefix + titlePrefix + (peer.name || 'Runner') + pvpBadge
      entry.nameEl.className = 'rName' + (peer.pvp ? ' pvp' : '')
      const showBubble = peer.bubble && now < peer.bubbleUntil
      entry.bubbleEl.hidden = !showBubble
      if (showBubble) entry.bubbleEl.textContent = peer.bubble
    }
  }
}
