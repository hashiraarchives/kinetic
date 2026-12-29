import { $ } from './world.js'
import { profiles } from './profileService.js'
import { EXPRESSIONS } from './avatarRenderer.js'
import { net, sanitizeRoom } from './netService.js'

const MAX_LINES = 8

export class ChatSystem {
  lines = []
  lastSent = 0
  fadeTimer = 0
  open = false

  constructor(game) {
    this.game = game
    this.bindUI()
    net.on('chat', (m) => this.push(m.name, m.text, m.system))
    net.on('join', (peer) =>
      this.push('', (peer.name || 'Runner') + ' entered room #' + net.room, true),
    )
    net.on('leave', (peer) =>
      this.push('', (peer.name || 'Runner') + ' left room #' + net.room, true),
    )
  }

  bindUI() {
    const form = $('chatForm'),
      input = $('chatInput'),
      emotes = $('chatEmotes')
    if (emotes && !emotes.children.length) {
      for (const [id, label, key, icon] of EXPRESSIONS) {
        const b = document.createElement('button')
        b.type = 'button'
        b.className = 'emoteBtn'
        b.textContent = icon + ' ' + label + ' (' + key + ')'
        b.onclick = () => {
          this.game.setExpression(id)
          input.focus?.()
        }
        emotes.append(b)
      }
    }
    if (form) {
      form.onsubmit = (e) => {
        e.preventDefault()
        const text = (input.value || '').trim()
        input.value = ''
        if (text) this.submit(text)
        this.close(true)
      }
    }
    if (input) {
      input.onkeydown = (e) => {
        if (e.code === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          input.value = ''
          this.close(false)
        }
      }
    }
  }

  openBox(prefix = '') {
    if (this.game.paused || this.open) return
    this.open = true
    this.game.chatting = true
    this.game.input?.release()
    const wrap = $('chatWrap'),
      form = $('chatForm'),
      input = $('chatInput')
    wrap.classList.add?.('open')
    form.hidden = false
    $('chatEmotes').hidden = false
    input.value = prefix
    setTimeout(() => {
      input.focus?.()
      if (prefix) input.setSelectionRange?.(prefix.length, prefix.length)
    }, 0)
  }

  close(lock = false) {
    if (!this.open) return
    this.open = false
    this.game.chatting = false
    const wrap = $('chatWrap'),
      form = $('chatForm'),
      input = $('chatInput')
    wrap.classList.remove?.('open')
    form.hidden = true
    $('chatEmotes').hidden = true
    input.blur?.()
    if (lock && !this.game.paused) this.game.input?.lock()
  }

  push(name, text, system = false) {
    const clean = String(text || '').trim().slice(0, 140)
    if (!clean) return
    this.lines.push({ name: String(name || ''), text: clean, system, ts: Date.now() })
    if (this.lines.length > MAX_LINES) this.lines.shift()
    this.fadeTimer = 9
    this.render()
  }

  render() {
    const log = $('chatLog')
    if (!log) return
    log.replaceChildren()
    for (const row of this.lines) {
      const div = document.createElement('div')
      div.className = row.system ? 'chatLine sys' : 'chatLine'
      if (row.name) {
        const who = document.createElement('strong')
        who.textContent = row.name + ': '
        div.append(who)
      }
      const span = document.createElement('span')
      span.textContent = row.text
      div.append(span)
      log.append(div)
    }
  }

  submit(raw) {
    const text = String(raw || '').trim().slice(0, 140)
    if (!text) return false
    const now = Date.now()
    if (now - this.lastSent < 350) return false
    this.lastSent = now

    if (text.startsWith('/')) return this.command(text)

    const name = profiles.current.name || 'Guest'
    this.push(name, text, false)
    this.game.selfBubble = text
    this.game.selfBubbleUntil = now + 5500
    net.sendChat(name, text, false)
    return true
  }

  command(cmd) {
    const [head, ...rest] = cmd.slice(1).trim().split(/\s+/)
    const key = (head || '').toLowerCase()
    const arg = rest.join(' ')
    const exprIds = EXPRESSIONS.map(([id]) => id)
    if (exprIds.includes(key)) {
      this.game.setExpression(key)
      return true
    }
    if (key === 'room') {
      const next = sanitizeRoom(arg || 'plaza')
      net.connect(next)
      this.push('', 'Joined room #' + next, true)
      return true
    }
    if (key === 'pvp') {
      this.game.togglePvp()
      return true
    }
    if (key === 'who') {
      const others = Array.from(net.peers.values()).map(
        (p) => (p.name || 'Runner') + ' (' + (p.mode || 'Hub') + (p.pvp ? ' ⚔️' : '') + ')',
      )
      this.push(
        '',
        'Room #' +
          net.room +
          ' (' +
          net.onlineCount() +
          '): ' +
          [profiles.current.name + ' (You)', ...others].join(', '),
        true,
      )
      return true
    }
    this.push(
      '',
      'Commands: /room <name>, /pvp, /who, /happy /fierce /surprised /smirk /wink /neutral',
      true,
    )
    return true
  }

  step(dt) {
    if (this.fadeTimer > 0) this.fadeTimer = Math.max(0, this.fadeTimer - dt)
    const wrap = $('chatWrap')
    if (wrap)
      wrap.classList.toggle?.('idle', !this.open && this.fadeTimer <= 0)
  }
}

export function socialPanel({ el, btn, grid, game, menu, resume, panel }) {
  const statusLabel = {
    online: 'Connected (Live Internet + Local)',
    connecting: 'Connecting to live relay…',
    local: 'Local Multi-Tab Sync (open 2 tabs to test)',
    offline: 'Offline',
  }[net.status]

  el(
    'p',
    'Room #' +
      net.room +
      ' · ' +
      net.onlineCount() +
      ' online · ' +
      statusLabel,
  )
  el(
    'p',
    'Players in the same room and mode appear live in 3D with outfits, weapons, facial expressions, and chat bubbles. Press T to chat, G/H/J/K/L/N for expressions.',
  )

  const roomInput = el('input', '')
  roomInput.placeholder = 'Room name (e.g. plaza, colosseum)'
  roomInput.value = net.room
  roomInput.maxLength = 24

  const row1 = grid()
  btn(
    'Join room',
    () => {
      const target = sanitizeRoom(roomInput.value)
      net.connect(target)
      game.chat.push('', 'Joined room #' + target, true)
      menu('social', 'Switched to room #' + target + '.')
    },
    row1,
    true,
  )
  btn(
    'Copy invite link',
    async () => {
      const base =
        typeof location !== 'undefined'
          ? location.origin + location.pathname
          : ''
      const url = net.roomUrl(base)
      try {
        await navigator.clipboard.writeText(url)
        menu('social', 'Room link copied! Send it to friends to play together.')
      } catch {
        menu('social', 'Share this link: ' + url)
      }
    },
    row1,
  )

  const row2 = grid()
  btn(
    net.pvp ? 'Colosseum PVP: ON ⚔️' : 'Colosseum PVP: OFF (Co-op PVE)',
    () => {
      game.togglePvp()
      menu('social')
    },
    row2,
    net.pvp,
  )
  btn(
    'Enter Colosseum Arena',
    () => {
      game.switch('Adventure')
      resume()
    },
    row2,
  )

  el(
    'p',
    net.pvp
      ? 'PVP active: weapons hit rival PVP players with anatomical headshots, limb slows & Q/F Buckler Parries in Colosseum & Hub Sparring Yard.'
      : 'Co-op PVE active: teammates in Adventure share monster damage and fight waves together.',
  )

  const roster = el('div', '')
  roster.className = 'records'
  el('span', profiles.current.name + ' (You)', roster)
  el('strong', game.mode + (net.pvp ? ' · PVP' : ' · Co-op'), roster)
  for (const peer of net.peers.values()) {
    el('span', peer.name || 'Runner', roster)
    el('strong', (peer.mode || 'Hub') + (peer.pvp ? ' · PVP' : ''), roster)
  }

  // Quick expression bar inside Social panel
  const emotes = grid()
  for (const [id, label, key, icon] of EXPRESSIONS) {
    btn(
      icon + ' ' + label + ' (' + key + ')',
      () => {
        game.setExpression(id)
        menu('social')
      },
      emotes,
      game.player.expr === id,
    )
  }

  btn('Resume', () => resume(), panel, true)
}
