import { profiles } from './profileService.js'
import { parseCourse } from './course.js'
import { net, sanitizeHouseCode } from './netService.js'
import { cloud } from './cloudService.js'

const CACHE_PREFIX = 'kinetic.house.v1.'
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function generateHouseCode(prefix = 'KIN') {
  let tail = ''
  for (let i = 0; i < 4; i++)
    tail += ALPHABET[Math.floor(Math.random() * ALPHABET.length)]
  return sanitizeHouseCode(prefix.slice(0, 3) + '-' + tail)
}

export class HousingSystem {
  active = null // { code, title, hostId, hostName, isHost, cobuild, loaded, cloudSaved }
  advertiseTimer = 0
  reqTimer = 0
  cloudClient = cloud

  constructor(game, cloudClient = cloud) {
    this.game = game
    this.cloudClient = cloudClient
    net.on('house', (m) => this.onMessage(m))
    net.on('join', (peer) => {
      if (this.active?.isHost) this.sendSync(peer.id)
    })
  }

  canUseCloud() {
    return typeof location !== 'undefined' || Boolean(this.cloudClient?._fetch)
  }

  cacheKey(code) {
    return CACHE_PREFIX + sanitizeHouseCode(code)
  }

  saveCache(code, title, hostName, json) {
    try {
      localStorage.setItem(
        this.cacheKey(code),
        JSON.stringify({ code, title, hostName, json, ts: Date.now() }),
      )
    } catch {}
  }

  readCache(code) {
    try {
      const raw = JSON.parse(localStorage.getItem(this.cacheKey(code)) || 'null')
      if (raw?.json) {
        parseCourse(raw.json)
        return raw
      }
    } catch {}
    return null
  }

  canEdit() {
    if (!this.active) return true
    return this.active.isHost || this.active.cobuild
  }

  _cloudPayload(json) {
    return {
      code: this.active.code,
      title: this.active.title,
      hostName: this.active.hostName,
      json,
      pieces: this.game.builder.pieces.length,
      playable: this.game.builder.gates.length === 2,
      cobuild: this.active.cobuild,
    }
  }

  host(title = 'My Kinetic House', customCode = '') {
    const code = customCode
      ? sanitizeHouseCode(customCode)
      : this.active?.isHost
        ? this.active.code
        : generateHouseCode()
    const cleanTitle = String(title || 'My Kinetic House').trim().slice(0, 36)
    const hostName = profiles.current.name || 'Guest'
    this.active = {
      code,
      title: cleanTitle,
      hostId: net.id,
      hostName,
      isHost: true,
      cobuild: this.active?.cobuild || false,
      loaded: true,
      cloudSaved: false,
    }
    const json = this.game.builder.serialize()
    this.saveCache(code, cleanTitle, hostName, json)
    const room = 'house-' + code.toLowerCase()
    if (net.room !== room) net.connect(room)
    if (this.game.mode !== 'Creative') this.game.switch('Creative')
    this.advertise()
    this.game.chat?.push(
      '',
      '[Housing] Opened "' +
        cleanTitle +
        '" · Join Code: ' +
        code +
        ' (share with /visit ' +
        code +
        ')',
      'housing',
      { label: 'Copy ' + code, cmd: '/house code' },
    )
    if (profiles.isCloud() && this.canUseCloud()) {
      const payload = this._cloudPayload(json)
      this.cloudClient
        .publishHouse(payload)
        .then(() => {
          if (this.active?.code === code) this.active.cloudSaved = true
          this.game.chat?.push(
            '',
            '[Housing] ☁ Saved to Kinetic Cloud — ' +
              code +
              ' stays visitable 24/7 even when you go offline!',
            'housing',
          )
        })
        .catch(() => {})
    }
    this.game.message('Housing open · Code ' + code)
    return this.active
  }

  visit(rawCode, autoPlay = false) {
    const code = sanitizeHouseCode(rawCode)
    if (!code || code.length < 3) {
      this.game.chat?.push(
        '',
        'Enter a valid Housing code (e.g. /visit KIN-4821).',
        'err',
      )
      return false
    }
    const cached = this.readCache(code)
    const dirEntry = net.houses.get(code)
    this.active = {
      code,
      title: dirEntry?.title || cached?.title || 'House ' + code,
      hostId: dirEntry?.hostId || '',
      hostName: dirEntry?.host || cached?.hostName || 'Host',
      isHost: false,
      cobuild: !!dirEntry?.cobuild,
      loaded: !!cached,
      autoPlay,
      cloudSaved: false,
    }
    if (cached) {
      try {
        this.game.builder.load(cached.json)
      } catch {}
    }
    const room = 'house-' + code.toLowerCase()
    if (net.room !== room) net.connect(room)
    const playable = autoPlay && this.game.builder.gates.length === 2
    this.game.switch(playable ? 'Play' : 'Creative', 0, playable)
    if (!playable) this.game.select(1) // Visitors enter in Parkour/Explore hands by default
    this.requestSync()
    this.reqTimer = 1.2
    this.game.chat?.push(
      '',
      '[Housing] Joining House ' +
        code +
        (cached
          ? ' ("' + this.active.title + '")'
          : ' · Syncing course from host or Kinetic Cloud…'),
      'housing',
    )
    if (!this.active.loaded && this.canUseCloud()) {
      this.loadFromCloud(code)
    }
    return true
  }

  async loadFromCloud(code) {
    try {
      const saved = await this.cloudClient.loadHouse(code)
      if (!saved?.json) return false
      if (!this.active || this.active.code !== code || this.active.loaded)
        return false
      parseCourse(saved.json)
      this.game.builder.load(saved.json)
      this.game.blocks = this.game.builder.blocks
      this.game.gates = this.game.builder.gates
      this.active.loaded = true
      this.active.cloudSaved = true
      this.active.title = String(saved.title || this.active.title).slice(0, 36)
      this.active.hostName = String(
        saved.hostName || this.active.hostName,
      ).slice(0, 24)
      this.active.cobuild = Boolean(saved.cobuild)
      this.saveCache(code, this.active.title, this.active.hostName, saved.json)
      this.game.chat?.push(
        '',
        '[Housing] ☁ Loaded 24/7 Cloud House "' +
          this.active.title +
          '" by ' +
          this.active.hostName +
          ' (' +
          this.game.builder.pieces.length +
          ' pieces)',
        'housing',
      )
      if (this.active.autoPlay && this.game.builder.gates.length === 2) {
        this.game.switch('Play', 0, true)
      }
      return true
    } catch {
      return false
    }
  }

  async listAllHouses(limit = 16) {
    const merged = new Map()
    for (const item of net.houses.values()) {
      merged.set(item.code, { ...item, live: true })
    }
    if (this.canUseCloud()) {
      try {
        const cloudList = await this.cloudClient.listHouses(limit)
        for (const item of cloudList) {
          const prev = merged.get(item.code)
          if (prev) merged.set(item.code, { ...prev, cloud: true })
          else merged.set(item.code, { ...item, live: false, cloud: true })
        }
      } catch {}
    }
    return Array.from(merged.values()).slice(0, limit)
  }

  close() {
    if (!this.active) return false
    const code = this.active.code
    if (this.active.isHost) {
      net.sendHouse({ action: 'close', code })
      net.advertiseHouse({ code, closed: true })
    }
    this.active = null
    net.connect('plaza')
    this.game.chat?.push(
      '',
      '[Housing] Left House ' + code + ' → returned to #plaza',
      'housing',
    )
    return true
  }

  toggleCobuild() {
    if (!this.active?.isHost) {
      this.game.chat?.push(
        '',
        '[Housing] Only the House host can toggle Co-Build.',
        'err',
      )
      return false
    }
    this.active.cobuild = !this.active.cobuild
    net.sendHouse({
      action: 'cobuild',
      code: this.active.code,
      cobuild: this.active.cobuild,
    })
    this.advertise()
    if (profiles.isCloud() && this.canUseCloud()) {
      this.cloudClient.scheduleHouseSync(
        this._cloudPayload(this.game.builder.serialize()),
        500,
      )
    }
    this.game.chat?.push(
      '',
      '[Housing] Co-Build is now ' +
        (this.active.cobuild
          ? 'ON (guests can build)'
          : 'OFF (guests play/explore only)'),
      'housing',
    )
    return this.active.cobuild
  }

  broadcastEdit() {
    if (!this.active || !this.canEdit()) return
    const json = this.game.builder.serialize()
    this.saveCache(this.active.code, this.active.title, this.active.hostName, json)
    net.sendHouse({
      action: 'patch',
      code: this.active.code,
      title: this.active.title,
      hostName: this.active.hostName,
      cobuild: this.active.cobuild,
      json,
    })
    if (this.active.isHost) {
      this.advertise()
      if (profiles.isCloud() && this.canUseCloud()) {
        this.cloudClient.scheduleHouseSync(this._cloudPayload(json))
      }
    }
  }

  requestSync() {
    if (!this.active || this.active.isHost) return
    net.sendHouse({ action: 'req', code: this.active.code })
  }

  sendSync(targetId = '') {
    if (!this.active?.isHost) return
    net.sendHouse({
      action: 'sync',
      targetId,
      code: this.active.code,
      title: this.active.title,
      hostName: this.active.hostName,
      cobuild: this.active.cobuild,
      json: this.game.builder.serialize(),
    })
  }

  advertise() {
    if (!this.active?.isHost) return
    this.advertiseTimer = 7
    net.advertiseHouse({
      code: this.active.code,
      title: this.active.title,
      host: this.active.hostName,
      pieces: this.game.builder.pieces.length,
      playable: this.game.builder.gates.length === 2,
      cobuild: this.active.cobuild,
      players: net.onlineCount(),
    })
  }

  onMessage(m) {
    if (!this.active || sanitizeHouseCode(m.code) !== this.active.code) return
    if (m.action === 'req') {
      if (this.active.isHost) this.sendSync(m.id)
      return
    }
    if (m.action === 'sync' || m.action === 'patch') {
      if (m.action === 'sync' && m.targetId && m.targetId !== net.id) return
      if (
        m.action === 'patch' &&
        !this.active.isHost &&
        !this.active.cobuild &&
        m.id !== this.active.hostId &&
        this.active.hostId
      )
        return
      try {
        parseCourse(m.json)
        this.game.builder.load(m.json)
        this.game.blocks = this.game.builder.blocks
        this.game.gates = this.game.builder.gates
        const wasLoaded = this.active.loaded
        this.active.loaded = true
        if (m.title) this.active.title = String(m.title).slice(0, 36)
        if (m.hostName) this.active.hostName = String(m.hostName).slice(0, 24)
        if (m.action === 'sync') {
          this.active.hostId = m.id
          this.active.cobuild = !!m.cobuild
        }
        this.saveCache(
          this.active.code,
          this.active.title,
          this.active.hostName,
          m.json,
        )
        if (!wasLoaded) {
          this.game.chat?.push(
            '',
            '[Housing] Loaded "' +
              this.active.title +
              '" by ' +
              this.active.hostName +
              ' (' +
              this.game.builder.pieces.length +
              ' pieces)',
            'housing',
          )
          if (this.active.autoPlay && this.game.builder.gates.length === 2) {
            this.game.switch('Play', 0, true)
          }
        }
      } catch {}
      return
    }
    if (m.action === 'cobuild' && !this.active.isHost) {
      this.active.cobuild = !!m.cobuild
      this.game.chat?.push(
        '',
        '[Housing] Host turned Co-Build ' +
          (this.active.cobuild ? 'ON' : 'OFF'),
        'housing',
      )
      return
    }
    if (m.action === 'close' && !this.active.isHost) {
      this.game.chat?.push(
        '',
        '[Housing] Host closed House ' + this.active.code + '.',
        'housing',
      )
      this.active = null
    }
  }

  step(dt) {
    if (!this.active) return
    if (this.active.isHost) {
      this.advertiseTimer -= dt
      if (this.advertiseTimer <= 0) this.advertise()
    } else if (!this.active.loaded) {
      this.reqTimer -= dt
      if (this.reqTimer <= 0) {
        this.reqTimer = 2
        this.requestSync()
      }
    }
  }
}
