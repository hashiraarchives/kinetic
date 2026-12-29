import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  encodeMqttConnect,
  encodeMqttSubscribe,
  encodeMqttPublish,
  decodeMqttPackets,
  sanitizeRoom,
  decodeRoomHash,
  NetService,
} from '../src/netService.js'

test('MQTT 3.1.1 encoder/decoder roundtrips publish packets and handles chunking', () => {
  const conn = encodeMqttConnect('kin_test_1')
  assert.equal(conn[0], 0x10)
  const sub = encodeMqttSubscribe(1, 'kinetic/v2/r/plaza/+')
  assert.equal(sub[0], 0x82)

  const p1 = encodeMqttPublish('kinetic/v2/r/plaza/chat', JSON.stringify({ id: 'a', text: 'hello!' }))
  const p2 = encodeMqttPublish('kinetic/v2/r/plaza/state', JSON.stringify({ id: 'b', x: 3.5 }))
  const combined = new Uint8Array(p1.length + p2.length)
  combined.set(p1, 0)
  combined.set(p2, p1.length)

  // Split mid-packet to test streaming buffer remainder
  const split = p1.length + 5
  const first = decodeMqttPackets(combined.subarray(0, split))
  assert.equal(first.packets.length, 1)
  assert.equal(first.packets[0].topic, 'kinetic/v2/r/plaza/chat')
  assert.equal(JSON.parse(first.packets[0].payload).text, 'hello!')
  assert.equal(first.remaining.length, 5)

  const merged = new Uint8Array(first.remaining.length + (combined.length - split))
  merged.set(first.remaining, 0)
  merged.set(combined.subarray(split), first.remaining.length)
  const second = decodeMqttPackets(merged)
  assert.equal(second.packets.length, 1)
  assert.equal(JSON.parse(second.packets[0].payload).x, 3.5)
  assert.equal(second.remaining.length, 0)
})

test('NetService sanitizes rooms, deduplicates messages, manages peers, and prunes stale peers', () => {
  assert.equal(sanitizeRoom('My Room!! #1'), 'myroom1')
  assert.equal(sanitizeRoom(''), 'plaza')
  assert.equal(decodeRoomHash('#room=Colosseum_1'), 'colosseum_1')
  assert.equal(decodeRoomHash('#course=abc'), null)

  const n = new NetService()
  let joined = 0,
    chats = []
  n.on('join', () => joined++)
  n.on('chat', (m) => chats.push(m))

  n.receive('state', { id: 'peer1', seq: 1, name: 'Aurelius', mode: 'Hub', x: 2, y: 0, z: -1 })
  // Duplicate seq is ignored
  n.receive('state', { id: 'peer1', seq: 1, name: 'Aurelius', mode: 'Hub', x: 99, y: 0, z: 99 })
  assert.equal(joined, 1)
  assert.equal(n.peers.get('peer1').x, 2)
  assert.equal(n.onlineCount(), 2)

  n.receive('chat', { id: 'peer1', seq: 2, name: 'Aurelius', text: 'Meet in the Colosseum!' })
  assert.equal(chats.length, 1)
  assert.equal(n.peers.get('peer1').bubble, 'Meet in the Colosseum!')

  // Prune stale peer after timeout
  n.prune(Date.now() + 10000)
  assert.equal(n.peers.size, 0)
})

test('Facial expressions, T chat, remote 3D avatars, Colosseum PVP parry, and Co-op PVE sync', async () => {
  const map = {}
  const selectors = {}
  const storage = new Map()
  function el() {
    return {
      remove() {},
      focus() {},
      blur() {},
      style: {},
      classList: {
        set: new Set(),
        add(c) {
          this.set.add(c)
        },
        remove(c) {
          this.set.delete(c)
        },
        toggle(c, v) {
          if (v === undefined) {
            if (this.set.has(c)) this.set.delete(c)
            else this.set.add(c)
          } else if (v) this.set.add(c)
          else this.set.delete(c)
        },
      },
      children: [],
      append(...nodes) {
        this.children.push(...nodes)
      },
      replaceChildren() {
        this.children = []
      },
      addEventListener() {},
      getContext(k) {
        if (k === 'webgl2') return null
        return new Proxy(
          {
            getImageData() {
              return { data: [] }
            },
            createImageData() {
              return { data: [] }
            },
            createRadialGradient() {
              return { addColorStop() {} }
            },
            createLinearGradient() {
              return { addColorStop() {} }
            },
          },
          { get: (o, k) => o[k] || (() => {}) },
        )
      },
    }
  }
  Object.assign(globalThis, {
    document: {
      getElementById(k) {
        return (map[k] ??= el())
      },
      createElement: el,
      querySelector(sel) {
        return (selectors[sel] ??= el())
      },
      addEventListener() {},
      body: el(),
    },
    window: { addEventListener() {} },
    innerHeight: 900,
    innerWidth: 1440,
    devicePixelRatio: 1,
    onresize: null,
    requestAnimationFrame() {},
    localStorage: {
      setItem(k, v) {
        storage.set(k, String(v))
      },
      getItem(k) {
        return storage.has(k) ? storage.get(k) : null
      },
      removeItem(k) {
        storage.delete(k)
      },
    },
  })

  const { game: g } = await import('../src/game.js')
  const { net } = await import('../src/netService.js')
  const { EXPRESSIONS, createAvatarRig, applyExpression } = await import('../src/avatarRenderer.js')
  const { remoteRoot, updateRemoteAvatars, remoteHitboxes } = await import('../src/remoteAvatars.js')
  const { group } = await import('../src/world.js')

  // 1. All 6 facial expressions update 3D face geometry cleanly
  const testRig = createAvatarRig(group())
  for (const [id] of EXPRESSIONS) {
    applyExpression(testRig.face, id)
    assert.equal(testRig.face.current, id)
    assert.equal(g.setExpression(id), true)
    assert.equal(g.player.expr, id)
  }
  applyExpression(testRig.face, 'fierce')
  assert.equal(testRig.face.eyeMat.color.getHex(), 0x6ef7ff)
  applyExpression(testRig.face, 'wink')
  assert.equal(testRig.face.glints[1].visible, false)

  // 2. Chat open/close, message send, speech bubble, and slash commands
  g.paused = false
  g.chat.openBox('')
  assert.equal(g.chatting, true)
  assert.equal(g.paused, false, 'Opening chat should keep the live world running')
  assert.equal(g.chat.submit('Hello Colosseum!'), true)
  assert.equal(g.selfBubble, 'Hello Colosseum!')
  assert(g.chat.lines.some((l) => l.text === 'Hello Colosseum!'))
  g.chat.lastSent = 0
  g.chat.submit('/fierce')
  assert.equal(g.player.expr, 'fierce')
  g.chat.close(false)
  assert.equal(g.chatting, false)

  // 3. Remote 3D avatar rendering & mode visibility
  g.switch('Hub')
  net.receive('state', {
    id: 'rival1',
    seq: 1,
    name: 'Maximus',
    mode: 'Hub',
    x: 2,
    y: 0,
    z: -4,
    face: 0,
    expr: 'happy',
    weapon: 4,
    pvp: true,
    hp: 100,
    grounded: true,
  })
  updateRemoteAvatars(g, 0.016, 1)
  assert.equal(remoteRoot.children.length, 1, 'Remote player in same mode should spawn 3D avatar')
  const boxes = remoteHitboxes(net.peers.get('rival1'))
  assert(boxes.some((b) => b.zone === 'head') && boxes.some((b) => b.zone === 'legs'))

  // 4. Colosseum PVP incoming hit & Buckler Perfect Parry deflection
  g.switch('Adventure')
  net.pvp = true
  const c = g.combat
  c.invuln = 0
  c.hp = 100
  let sentParry = null
  const origParrySend = net.sendPvpParry.bind(net)
  net.sendPvpParry = (targetId, name) => {
    sentParry = { targetId, name }
    origParrySend(targetId, name)
  }
  assert.equal(c.parry(), true)
  net.receive('pvpHit', {
    id: 'rival1',
    seq: 5,
    targetId: net.id,
    dmg: 40,
    dx: 0,
    dz: 1,
    zone: 'torso',
    from: 'Maximus',
  })
  assert.equal(c.hp, 100, 'Perfect Parry should block incoming PVP damage')
  assert.equal(sentParry?.targetId, 'rival1', 'Perfect Parry should send pvpParry stagger back')

  // 5. Co-op PVE teammate damage sync damages local wave enemy
  net.pvp = false
  const foe = c.enemies[0]
  const hpBefore = foe.hp
  net.receive('pveDmg', {
    id: 'rival1',
    seq: 6,
    wave: c.wave,
    idx: 0,
    dmg: 25,
    crit: false,
    zone: 'torso',
    from: 'Maximus',
  })
  assert.equal(foe.hp, hpBefore - 25, 'Co-op PVE teammate hit should damage wave monster')

  // Social menu renders cleanly
  g.menu('social')
  assert.equal(g.page, 'social')
})
