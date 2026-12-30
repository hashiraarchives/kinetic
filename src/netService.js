// Zero-dependency dual-transport multiplayer (MQTT 3.1.1 over WSS + local BroadcastChannel).
const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
]
const te = new TextEncoder()
const td = new TextDecoder()

function encodeVarInt(n) {
  const out = []
  do {
    let b = n & 0x7f
    n >>= 7
    if (n > 0) b |= 0x80
    out.push(b)
  } while (n > 0)
  return out
}

function mqttString(str) {
  const bytes = te.encode(str)
  const out = new Uint8Array(2 + bytes.length)
  out[0] = (bytes.length >> 8) & 0xff
  out[1] = bytes.length & 0xff
  out.set(bytes, 2)
  return out
}

function buildPacket(typeByte, body) {
  const len = encodeVarInt(body.length)
  const pkt = new Uint8Array(1 + len.length + body.length)
  pkt[0] = typeByte
  pkt.set(len, 1)
  pkt.set(body, 1 + len.length)
  return pkt
}

export function encodeMqttConnect(clientId) {
  const cid = mqttString(clientId)
  const body = new Uint8Array(10 + cid.length)
  // Protocol "MQTT" (0,4,M,Q,T,T), level 4, clean session 0x02, keepalive 30s
  body.set([0, 4, 77, 81, 84, 84, 4, 2, 0, 30], 0)
  body.set(cid, 10)
  return buildPacket(0x10, body)
}

export function encodeMqttSubscribe(packetId, topic) {
  const t = mqttString(topic)
  const body = new Uint8Array(2 + t.length + 1)
  body[0] = (packetId >> 8) & 0xff
  body[1] = packetId & 0xff
  body.set(t, 2)
  body[2 + t.length] = 0 // QoS 0
  return buildPacket(0x82, body)
}

export function encodeMqttPublish(topic, payloadStr) {
  const t = mqttString(topic)
  const p = te.encode(payloadStr)
  const body = new Uint8Array(t.length + p.length)
  body.set(t, 0)
  body.set(p, t.length)
  return buildPacket(0x30, body)
}

export function decodeMqttPackets(buf) {
  const packets = []
  let i = 0
  while (i < buf.length) {
    const header = buf[i]
    const type = header >> 4
    let mult = 1,
      rem = 0,
      pos = i + 1
    while (pos < buf.length) {
      const b = buf[pos++]
      rem += (b & 0x7f) * mult
      if ((b & 0x80) === 0) break
      mult *= 128
    }
    if (pos + rem > buf.length) break
    const end = pos + rem
    if (type === 3) {
      // PUBLISH
      const tLen = (buf[pos] << 8) | buf[pos + 1]
      const topic = td.decode(buf.subarray(pos + 2, pos + 2 + tLen))
      let pStart = pos + 2 + tLen
      const qos = (header >> 1) & 3
      if (qos > 0) pStart += 2
      const payload = td.decode(buf.subarray(pStart, end))
      packets.push({ type: 'publish', topic, payload })
    } else if (type === 2) {
      packets.push({ type: 'connack' })
    }
    i = end
  }
  return { packets, remaining: buf.subarray(i) }
}

export function sanitizeRoom(raw) {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 24)
  return cleaned || 'plaza'
}

export function decodeRoomHash(hash) {
  if (typeof hash !== 'string') return null
  const m = hash.match(/(?:^|[#&])room=([a-zA-Z0-9_-]{1,24})/)
  return m ? sanitizeRoom(m[1]) : null
}

export function sanitizeHouseCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 12)
}

export function decodeHouseHash(hash) {
  if (typeof hash !== 'string') return null
  const m = hash.match(/(?:^|[#&])house=([a-zA-Z0-9-]{3,12})/)
  return m ? sanitizeHouseCode(m[1]) : null
}

function makeId() {
  const bytes = new Uint8Array(6)
  if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(bytes)
  else for (let i = 0; i < 6; i++) bytes[i] = Math.floor(Math.random() * 256)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export class NetService {
  id = makeId()
  room = 'plaza'
  pvp = false
  status = 'offline' // 'offline' | 'connecting' | 'online' | 'local'
  peers = new Map()
  listeners = new Map()
  ws = null
  bc = null
  dirBc = null
  brokerIndex = 0
  reconnectTimer = null
  pingTimer = null
  rxBuf = new Uint8Array(0)
  seq = 0
  seen = new Map()
  lastSend = 0
  lastSig = ''
  closed = false
  party = null // { id, leaderId, leaderName, members: Map<id, name> }
  pendingInvite = null // { partyId, leaderId, leaderName, expires }
  lastDmPeer = null // { id, name }
  houses = new Map() // live community Housing directory: code -> { code, title, host, hostId, pieces, playable, cobuild, players, lastSeen }

  on(event, fn) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set())
    this.listeners.get(event).add(fn)
  }

  emit(event, data) {
    const set = this.listeners.get(event)
    if (set) for (const fn of set) fn(data)
  }

  topic(channel) {
    return 'kinetic/v2/r/' + this.room + '/' + channel
  }

  connect(room = this.room) {
    this.disconnect(false)
    this.closed = false
    this.room = sanitizeRoom(room)
    this.peers.clear()
    this.seen.clear()
    this.status = 'local'
    this.emit('status', this.status)

    if (typeof BroadcastChannel === 'function') {
      try {
        this.bc = new BroadcastChannel('kinetic.room.v2.' + this.room)
        this.bc.unref?.()
        this.bc.onmessage = (e) => {
          if (e.data?.ch && e.data?.msg) this.receive(e.data.ch, e.data.msg)
        }
      } catch {}
      if (!this.dirBc) {
        try {
          this.dirBc = new BroadcastChannel('kinetic.housing.dir.v2')
          this.dirBc.unref?.()
          this.dirBc.onmessage = (e) => {
            if (e.data?.msg) this.receive('dir', e.data.msg)
          }
        } catch {}
      }
    }

    if (typeof WebSocket === 'function' && typeof location !== 'undefined') {
      this.openWs()
    }
  }

  openWs() {
    if (this.closed) return
    clearTimeout(this.reconnectTimer)
    clearInterval(this.pingTimer)
    const url = BROKERS[this.brokerIndex % BROKERS.length]
    this.status = 'connecting'
    this.emit('status', this.status)
    let ws
    try {
      ws = this.ws = new WebSocket(url, ['mqtt'])
      ws.binaryType = 'arraybuffer'
    } catch {
      this.scheduleReconnect()
      return
    }
    this.rxBuf = new Uint8Array(0)
    ws.onopen = () => {
      if (this.ws !== ws) return
      ws.send(encodeMqttConnect('kin_' + this.id + '_' + Date.now().toString(36)))
    }
    ws.onmessage = (e) => {
      if (this.ws !== ws || !(e.data instanceof ArrayBuffer)) return
      const incoming = new Uint8Array(e.data)
      const merged = new Uint8Array(this.rxBuf.length + incoming.length)
      merged.set(this.rxBuf, 0)
      merged.set(incoming, this.rxBuf.length)
      const { packets, remaining } = decodeMqttPackets(merged)
      this.rxBuf = remaining
      for (const pkt of packets) {
        if (pkt.type === 'connack') {
          ws.send(encodeMqttSubscribe(1, this.topic('+')))
          ws.send(encodeMqttSubscribe(2, 'kinetic/v2/housing/dir'))
          this.status = 'online'
          this.emit('status', this.status)
          clearInterval(this.pingTimer)
          this.pingTimer = setInterval(() => {
            if (ws.readyState === 1) ws.send(new Uint8Array([0xc0, 0x00]))
          }, 20000)
        } else if (pkt.type === 'publish') {
          const ch =
            pkt.topic === 'kinetic/v2/housing/dir'
              ? 'dir'
              : pkt.topic.split('/').pop()
          try {
            const msg = JSON.parse(pkt.payload)
            this.receive(ch, msg)
          } catch {}
        }
      }
    }
    ws.onerror = () => {}
    ws.onclose = () => {
      if (this.ws !== ws) return
      clearInterval(this.pingTimer)
      this.ws = null
      this.status = this.bc ? 'local' : 'offline'
      this.emit('status', this.status)
      this.brokerIndex++
      this.scheduleReconnect()
    }
  }

  scheduleReconnect() {
    if (this.closed) return
    clearTimeout(this.reconnectTimer)
    this.reconnectTimer = setTimeout(() => this.openWs(), 4000)
  }

  disconnect(sendLeave = true) {
    if (sendLeave) this.publish('leave', { id: this.id })
    this.closed = true
    clearTimeout(this.reconnectTimer)
    clearInterval(this.pingTimer)
    if (this.ws) {
      try {
        this.ws.close()
      } catch {}
      this.ws = null
    }
    if (this.bc) {
      try {
        this.bc.close()
      } catch {}
      this.bc = null
    }
    if (sendLeave && this.dirBc) {
      try {
        this.dirBc.close()
      } catch {}
      this.dirBc = null
    }
    this.peers.clear()
    this.status = 'offline'
    this.emit('status', this.status)
  }

  publish(ch, payload) {
    const msg = { ...payload, id: this.id, seq: ++this.seq }
    if (ch === 'dir') {
      if (this.dirBc) {
        try {
          this.dirBc.postMessage({ msg })
        } catch {}
      }
      if (this.ws && this.ws.readyState === 1) {
        try {
          this.ws.send(
            encodeMqttPublish('kinetic/v2/housing/dir', JSON.stringify(msg)),
          )
        } catch {}
      }
      return
    }
    if (this.bc) {
      try {
        this.bc.postMessage({ ch, msg })
      } catch {}
    }
    if (this.ws && this.ws.readyState === 1) {
      try {
        this.ws.send(encodeMqttPublish(this.topic(ch), JSON.stringify(msg)))
      } catch {}
    }
  }

  receive(ch, msg) {
    if (!msg || typeof msg.id !== 'string' || msg.id === this.id) return
    const key = msg.id + ':' + ch + ':' + msg.seq
    if (msg.seq && this.seen.has(key)) return
    if (msg.seq) {
      this.seen.set(key, Date.now())
      if (this.seen.size > 400) {
        const oldest = this.seen.keys().next().value
        this.seen.delete(oldest)
      }
    }
    const now = Date.now()
    if (ch === 'leave') {
      if (this.peers.has(msg.id)) {
        const peer = this.peers.get(msg.id)
        this.peers.delete(msg.id)
        this.emit('leave', peer)
      }
      return
    }
    if (ch === 'state') {
      let peer = this.peers.get(msg.id)
      const isNew = !peer
      if (!peer) {
        peer = { id: msg.id, bubble: '', bubbleUntil: 0 }
        this.peers.set(msg.id, peer)
      }
      Object.assign(peer, msg, { lastSeen: now })
      if (isNew) this.emit('join', peer)
      this.emit('state', peer)
    } else if (ch === 'chat') {
      const peer = this.peers.get(msg.id)
      const text = String(msg.text || '').slice(0, 140)
      if (peer && text) {
        peer.bubble = text
        peer.bubbleUntil = now + 5500
      }
      this.emit('chat', {
        id: msg.id,
        name: String(msg.name || peer?.name || 'Runner').slice(0, 24),
        text,
        system: !!msg.system,
      })
    } else if (ch === 'pvpHit') {
      if (msg.targetId === this.id) this.emit('pvpHit', msg)
    } else if (ch === 'pvpParry') {
      if (msg.targetId === this.id) this.emit('pvpParry', msg)
    } else if (ch === 'pveDmg') {
      this.emit('pveDmg', msg)
    } else if (ch === 'dm') {
      if (msg.targetId === this.id) {
        this.lastDmPeer = {
          id: msg.id,
          name: String(msg.from || 'Runner').slice(0, 24),
        }
        this.emit('dm', {
          id: msg.id,
          from: this.lastDmPeer.name,
          text: String(msg.text || '').slice(0, 140),
        })
      }
    } else if (ch === 'party') {
      this.emit('party', msg)
    } else if (ch === 'house') {
      this.emit('house', msg)
    } else if (ch === 'arena') {
      this.emit('arena', msg)
    } else if (ch === 'dir') {
      const code = sanitizeHouseCode(msg.code)
      if (!code) return
      if (msg.closed) {
        this.houses.delete(code)
      } else {
        this.houses.set(code, {
          code,
          title: String(msg.title || 'Creative Course').slice(0, 36),
          host: String(msg.host || 'Runner').slice(0, 24),
          hostId: msg.id,
          pieces: Number(msg.pieces) || 0,
          playable: !!msg.playable,
          cobuild: !!msg.cobuild,
          players: Number(msg.players) || 1,
          lastSeen: now,
        })
      }
      this.emit('dir', this.houses)
    }
  }

  findPeer(query) {
    const q = String(query || '').trim().toLowerCase()
    if (!q) return null
    for (const peer of this.peers.values()) {
      if ((peer.name || '').toLowerCase() === q) return peer
    }
    for (const peer of this.peers.values()) {
      if ((peer.name || '').toLowerCase().startsWith(q)) return peer
    }
    return null
  }

  sendDm(targetId, from, text) {
    const clean = String(text || '').trim().slice(0, 140)
    if (!clean || !targetId) return false
    this.publish('dm', { targetId, from, text: clean })
    return true
  }

  sendParty(payload) {
    this.publish('party', payload)
  }

  sendHouse(payload) {
    this.publish('house', payload)
  }

  sendArena(payload) {
    this.publish('arena', payload)
  }

  advertiseHouse(info) {
    this.publish('dir', info)
  }

  sendState(state, force = false) {
    const now = Date.now()
    const sig = [
      state.mode,
      Math.round(state.x * 20),
      Math.round(state.y * 20),
      Math.round(state.z * 20),
      Math.round(state.face * 20),
      state.action,
      state.weapon,
      state.expr,
      state.guarding ? 1 : 0,
      state.attack?.phase || '',
      state.hp,
      state.pvp ? 1 : 0,
    ].join('|')
    const changed = sig !== this.lastSig
    const interval = changed ? 75 : 1500
    if (!force && now - this.lastSend < interval) return
    this.lastSend = now
    this.lastSig = sig
    this.publish('state', state)
  }

  sendChat(name, text, system = false) {
    const clean = String(text || '').trim().slice(0, 140)
    if (!clean) return false
    this.publish('chat', { name, text: clean, system })
    return true
  }

  sendPvpHit(targetId, payload) {
    this.publish('pvpHit', { targetId, ...payload })
  }

  sendPvpParry(targetId, name) {
    this.publish('pvpParry', { targetId, name })
  }

  sendPveDamage(payload) {
    this.publish('pveDmg', payload)
  }

  prune(now = Date.now()) {
    for (const [id, peer] of this.peers) {
      if (now - peer.lastSeen > 8000) {
        this.peers.delete(id)
        this.emit('leave', peer)
      }
    }
    for (const [code, h] of this.houses) {
      if (now - h.lastSeen > 22000) this.houses.delete(code)
    }
  }

  houseUrl(code, base = '') {
    return base + '#house=' + sanitizeHouseCode(code)
  }

  onlineCount() {
    return 1 + this.peers.size
  }

  roomUrl(base = '') {
    return base + '#room=' + this.room
  }
}

export const net = new NetService()
