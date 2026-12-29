import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decodeHouseHash, sanitizeHouseCode } from '../src/netService.js'
import { generateHouseCode } from '../src/housing.js'

function installDomStub() {
  const map = {}
  const selectors = {}
  const storage = new Map()
  function el() {
    return {
      remove() {},
      focus() {},
      blur() {},
      scrollTop: 0,
      scrollHeight: 500,
      clientHeight: 200,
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
  return { map, storage }
}

test('Hypixel scrollable chat, Tab autocomplete, DMs (/msg, /r), Party (/p invite/accept/warp), Warps, and Live Housing Codes', async () => {
  installDomStub()
  const { game: g } = await import('../src/game.js')
  const { net } = await import('../src/netService.js')

  // House code utilities
  const gen = generateHouseCode('SKY')
  assert(/^SKY-[A-Z0-9]{4}$/.test(gen))
  assert.equal(sanitizeHouseCode(' kin-4821! '), 'KIN-4821')
  assert.equal(decodeHouseHash('#house=kin-4821'), 'KIN-4821')

  // 1. Scrollable chat keeps >30 messages cleanly (up to 120 lines)
  for (let i = 0; i < 35; i++) g.chat.push('Tester', 'Line ' + i)
  assert(g.chat.lines.length >= 35, 'Scrollable chat should retain full history beyond 8 lines')

  // Register a peer & live directory house for autocomplete + DM + Party testing
  net.receive('state', {
    id: 'peer_max',
    seq: 1,
    name: 'Maximus',
    mode: 'Hub',
    x: 0,
    y: 0,
    z: 0,
  })
  net.receive('dir', {
    id: 'peer_max',
    seq: 2,
    code: 'KIN-7742',
    title: 'Sky Parkour',
    host: 'Maximus',
    pieces: 14,
    playable: true,
    cobuild: false,
    players: 2,
  })

  // 2. Tab autocomplete for commands, warp targets, peers, and Housing codes
  assert.equal(g.chat.autocomplete('/war'), '/warp ')
  assert.equal(g.chat.autocomplete('/warp cr'), '/warp creative ')
  assert.equal(g.chat.autocomplete('/msg Ma'), '/msg Maximus ')
  assert.equal(g.chat.autocomplete('/visit KI'), '/visit KIN-7742 ')

  // 3. Direct Messages (/msg & /r)
  const sent = []
  const origPub = net.publish.bind(net)
  net.publish = (ch, payload) => {
    sent.push({ ch, payload })
    origPub(ch, payload)
  }
  g.chat.submit('/msg Maximus Meet me in Creative!', true)
  const dmOut = sent.find((s) => s.ch === 'dm')
  assert.ok(dmOut)
  assert.equal(dmOut.payload.targetId, 'peer_max')
  assert.equal(dmOut.payload.text, 'Meet me in Creative!')

  // Incoming DM updates lastDmPeer and /r replies directly
  net.receive('dm', {
    id: 'peer_elena',
    seq: 3,
    targetId: net.id,
    from: 'Elena',
    text: 'Ready for Colosseum?',
  })
  assert.equal(net.lastDmPeer.id, 'peer_elena')
  sent.length = 0
  g.chat.submit('/r On my way!', true)
  assert.equal(sent[0].ch, 'dm')
  assert.equal(sent[0].payload.targetId, 'peer_elena')
  assert.equal(sent[0].payload.text, 'On my way!')

  // 4. Server / Mode Warps (/warp creative, /warp colosseum, /warp proving, /warp hub)
  g.chat.submit('/warp creative', true)
  assert.equal(g.mode, 'Creative')
  g.chat.submit('/warp colosseum', true)
  assert.equal(g.mode, 'Adventure')
  g.chat.submit('/warp proving', true)
  assert.equal(g.mode, 'Training')
  assert.equal(g.lesson, 6)
  g.chat.submit('/warp hub', true)
  assert.equal(g.mode, 'Hub')

  // 5. Hypixel Party: receive invite -> accept -> receive leader /p warp to Creative House!
  net.receive('party', {
    id: 'peer_max',
    seq: 10,
    action: 'invite',
    partyId: 'pty_max_1',
    leaderId: 'peer_max',
    leaderName: 'Maximus',
    targetId: net.id,
    from: 'Maximus',
  })
  assert.ok(net.pendingInvite)
  // Invite line in chat should include clickable Accept / Decline actions
  const invLine = g.chat.lines.at(-1)
  assert(invLine.actions.some((a) => a.cmd === '/p accept'))

  g.chat.submit('/p accept', true)
  assert.equal(net.party.id, 'pty_max_1')
  assert.equal(net.party.leaderId, 'peer_max')

  // Leader warps entire party into House KIN-7742!
  net.receive('party', {
    id: 'peer_max',
    seq: 11,
    action: 'warp',
    partyId: 'pty_max_1',
    from: 'Maximus',
    room: 'house-kin-7742',
    mode: 'Creative',
    houseCode: 'KIN-7742',
  })
  assert.equal(g.mode, 'Creative')
  assert.equal(g.housing.active.code, 'KIN-7742')
  assert.equal(g.housing.active.isHost, false)
  assert.equal(g.housing.canEdit(), false, 'Guest cannot edit House blocks while Co-Build is OFF')

  // Receive live course sync from Host -> loads pieces & updates blocks
  const hostCourse = JSON.stringify({
    version: 1,
    pieces: [
      [9, 0, 0, -2, 0],
      [2, 4, 0, -4, 0],
      [9, 0, 0, -10, 0],
    ],
  })
  net.receive('house', {
    id: 'peer_max',
    seq: 12,
    action: 'sync',
    targetId: net.id,
    code: 'KIN-7742',
    title: 'Sky Parkour',
    hostName: 'Maximus',
    cobuild: false,
    json: hostCourse,
  })
  assert.equal(g.builder.pieces.length, 3)
  assert.equal(g.housing.active.loaded, true)

  // Host toggles Co-Build ON -> Guest can now edit
  net.receive('house', {
    id: 'peer_max',
    seq: 13,
    action: 'cobuild',
    code: 'KIN-7742',
    cobuild: true,
  })
  assert.equal(g.housing.canEdit(), true)

  // 6. Leave party, create our own Party & Host our own House via /house create + /p warp
  g.chat.submit('/p leave', true)
  assert.equal(net.party, null)
  g.chat.submit('/p create', true)
  assert.equal(net.party.leaderId, net.id)

  g.chat.submit('/house create Obsidian Tower', true)
  assert.equal(g.housing.active.isHost, true)
  assert.equal(g.housing.active.title, 'Obsidian Tower')
  assert.equal(net.room, 'house-' + g.housing.active.code.toLowerCase())

  sent.length = 0
  g.chat.submit('/p warp', true)
  const warpPkt = sent.find((s) => s.ch === 'party' && s.payload.action === 'warp')
  assert.ok(warpPkt)
  assert.equal(warpPkt.payload.houseCode, g.housing.active.code)

  // /house list displays clickable Visit actions
  g.chat.submit('/house list', true)
  assert(g.chat.lines.some((l) => l.actions?.some((a) => a.cmd === '/visit KIN-7742')))
  net.disconnect(true)
})
