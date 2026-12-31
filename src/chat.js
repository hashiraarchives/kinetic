import { $ } from './world.js'
import { profiles } from './profileService.js'
import { EXPRESSIONS } from './avatarRenderer.js'
import { audio } from './audioService.js'
import { net, sanitizeRoom, sanitizeHouseCode } from './netService.js'
import { cloud } from './cloudService.js'

const MAX_LINES = 120
const COMMANDS = [
  '/party',
  '/p',
  '/pc',
  '/msg',
  '/w',
  '/r',
  '/warp',
  '/house',
  '/housing',
  '/visit',
  '/join',
  '/leaderboard',
  '/lb',
  '/creative',
  '/sumo',
  '/duel',
  '/arena',
  '/hub',
  '/lobby',
  '/colosseum',
  '/training',
  '/proving',
  '/summit',
  '/levels',
  '/room',
  '/pvp',
  '/who',
  '/help',
  ...EXPRESSIONS.map(([id]) => '/' + id),
]
const WARP_TARGETS = [
  'hub',
  'creative',
  'sumo',
  'arena',
  '1v1',
  '1v1v1',
  'colosseum',
  'adventure',
  'training',
  'proving',
  'summit',
  'play',
  'house',
]

export class ChatSystem {
  lines = []
  history = []
  histIdx = -1
  lastSent = 0
  fadeTimer = 0
  open = false

  constructor(game) {
    this.game = game
    this.bindUI()
    net.on('chat', (m) => this.push(m.name, m.text, m.system ? 'sys' : ''))
    net.on('dm', (m) => {
      audio.chime('near')
      this.push('From ' + m.from, m.text, 'dm', [
        { label: 'Reply', fill: '/r ' },
      ])
    })
    net.on('party', (m) => this.onPartyMessage(m))
    net.on('join', (peer) =>
      this.push('', (peer.name || 'Runner') + ' entered #' + net.room, 'sys'),
    )
    net.on('leave', (peer) =>
      this.push('', (peer.name || 'Runner') + ' left #' + net.room, 'sys'),
    )
  }

  me() {
    return profiles.current.name || 'Guest'
  }

  bindUI() {
    const form = $('chatForm'),
      input = $('chatInput')
    if (form) {
      form.onsubmit = (e) => {
        e.preventDefault()
        const text = (input.value || '').trim()
        input.value = ''
        this.histIdx = -1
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
          this.histIdx = -1
          this.close(false)
          return
        }
        if (e.code === 'ArrowUp') {
          e.preventDefault()
          if (!this.history.length) return
          this.histIdx =
            this.histIdx < 0
              ? this.history.length - 1
              : Math.max(0, this.histIdx - 1)
          input.value = this.history[this.histIdx]
          return
        }
        if (e.code === 'ArrowDown') {
          e.preventDefault()
          if (this.histIdx < 0) return
          if (this.histIdx >= this.history.length - 1) {
            this.histIdx = -1
            input.value = ''
          } else {
            this.histIdx++
            input.value = this.history[this.histIdx]
          }
          return
        }
        if (e.code === 'PageUp' || e.code === 'PageDown') {
          e.preventDefault()
          const log = $('chatLog')
          if (log) log.scrollTop += e.code === 'PageUp' ? -140 : 140
          return
        }
        if (e.code === 'Tab') {
          e.preventDefault()
          input.value = this.autocomplete(input.value || '')
        }
      }
    }
  }

  autocomplete(raw) {
    const parts = raw.split(/\s+/)
    const last = parts[parts.length - 1] || ''
    const low = last.toLowerCase()
    if (parts.length === 1 && low.startsWith('/')) {
      const match = COMMANDS.find((c) => c.startsWith(low))
      return match ? match + ' ' : raw
    }
    const head = (parts[0] || '').toLowerCase()
    let pool = []
    if (head === '/warp') pool = WARP_TARGETS
    else if (head === '/visit' || head === '/join')
      pool = Array.from(net.houses.keys())
    else if (head === '/house' || head === '/housing')
      pool =
        parts.length === 2
          ? ['create', 'visit', 'list', 'cobuild', 'code', 'play', 'close']
          : Array.from(net.houses.keys())
    else if (head === '/p' || head === '/party')
      pool =
        parts.length === 2
          ? [
              'create',
              'invite',
              'accept',
              'decline',
              'warp',
              'list',
              'chat',
              'kick',
              'leave',
              'disband',
              ...Array.from(net.peers.values()).map((p) => p.name || ''),
            ]
          : Array.from(net.peers.values()).map((p) => p.name || '')
    else
      pool = Array.from(net.peers.values()).map((p) => p.name || '')
    const hit = pool.find((s) => s && s.toLowerCase().startsWith(low))
    if (!hit) return raw
    parts[parts.length - 1] = hit
    return parts.join(' ') + ' '
  }

  openBox(prefix = '') {
    if (this.game.paused || this.open) return
    this.open = true
    this.game.chatting = true
    this.game.input?.release()
    const wrap = $('chatWrap'),
      form = $('chatForm'),
      input = $('chatInput'),
      log = $('chatLog')
    wrap.classList.add?.('open')
    wrap.classList.remove?.('idle')
    form.hidden = false
    input.value = prefix
    if (log && typeof log.scrollHeight === 'number')
      log.scrollTop = log.scrollHeight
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
    input.blur?.()
    if (lock && !this.game.paused) this.game.input?.lock()
  }

  push(name, text, kind = '', actions = null) {
    const clean = String(text || '').trim().slice(0, 180)
    if (!clean) return
    const type = kind === true ? 'sys' : kind || ''
    const actList = Array.isArray(actions)
      ? actions
      : actions
        ? [actions]
        : null
    this.lines.push({
      name: String(name || ''),
      text: clean,
      type,
      actions: actList,
      ts: Date.now(),
    })
    if (this.lines.length > MAX_LINES) this.lines.shift()
    this.fadeTimer = 10
    this.render()
  }

  render() {
    const log = $('chatLog')
    if (!log) return
    const wasBottom =
      typeof log.scrollHeight !== 'number' ||
      log.scrollHeight - (log.scrollTop || 0) - (log.clientHeight || 0) < 36
    log.replaceChildren()
    for (const row of this.lines) {
      const div = document.createElement('div')
      div.className = 'chatLine' + (row.type ? ' ' + row.type : '')
      if (row.name) {
        const who = document.createElement('strong')
        who.textContent = row.name + ': '
        div.append(who)
      }
      const span = document.createElement('span')
      span.textContent = row.text
      div.append(span)
      if (row.actions?.length) {
        const bar = document.createElement('span')
        bar.className = 'chatActs'
        for (const a of row.actions) {
          const btn = document.createElement('button')
          btn.type = 'button'
          btn.className = 'chatActBtn'
          btn.textContent = a.label
          btn.onclick = () => {
            if (a.fill) {
              if (!this.open) this.openBox(a.fill)
              else {
                const inp = $('chatInput')
                inp.value = a.fill
                inp.focus?.()
              }
            } else if (a.cmd) {
              this.submit(a.cmd, true)
            }
          }
          bar.append(btn)
        }
        div.append(bar)
      }
      log.append(div)
    }
    if (wasBottom && typeof log.scrollHeight === 'number')
      log.scrollTop = log.scrollHeight
  }

  submit(raw, bypassCooldown = false) {
    const text = String(raw || '').trim().slice(0, 140)
    if (!text) return false
    const now = Date.now()
    if (!bypassCooldown && now - this.lastSent < 300) return false
    this.lastSent = now
    if (!bypassCooldown && this.history[this.history.length - 1] !== text) {
      this.history.push(text)
      if (this.history.length > 40) this.history.shift()
    }

    if (text.startsWith('/')) return this.command(text)

    const name = this.me()
    this.push(name, text, '')
    this.game.selfBubble = text
    this.game.selfBubbleUntil = now + 5500
    net.sendChat(name, text, false)
    return true
  }

  // === HYPIXEL-STYLE SLASH COMMAND ENGINE ===
  command(cmd) {
    const tokens = cmd.slice(1).trim().split(/\s+/)
    const key = (tokens[0] || '').toLowerCase()
    const args = tokens.slice(1)
    const rest = args.join(' ')

    // Facial expressions (/happy, /fierce, etc.)
    const exprIds = EXPRESSIONS.map(([id]) => id)
    if (exprIds.includes(key)) {
      this.game.setExpression(key)
      return true
    }

    // Direct Messages: /msg /w /whisper /tell /dm
    if (['msg', 'w', 'whisper', 'tell', 'dm'].includes(key)) {
      const targetName = args[0]
      const body = args.slice(1).join(' ').trim()
      if (!targetName || !body) {
        this.push('', 'Usage: /msg <player> <message>', 'err')
        return true
      }
      const peer = net.findPeer(targetName)
      if (!peer) {
        this.push('', 'Player "' + targetName + '" not found in #' + net.room + '.', 'err')
        return true
      }
      net.lastDmPeer = { id: peer.id, name: peer.name || targetName }
      net.sendDm(peer.id, this.me(), body)
      this.push('To ' + net.lastDmPeer.name, body, 'dm')
      return true
    }

    // Quick Reply: /r /reply
    if (key === 'r' || key === 'reply') {
      if (!rest) {
        this.push('', 'Usage: /r <message>', 'err')
        return true
      }
      if (!net.lastDmPeer) {
        this.push('', 'No recent direct message to reply to.', 'err')
        return true
      }
      net.sendDm(net.lastDmPeer.id, this.me(), rest)
      this.push('To ' + net.lastDmPeer.name, rest, 'dm')
      return true
    }

    // Party Chat shorthand: /pc <msg>
    if (key === 'pc') return this.handleParty(['chat', ...args])

    // Party Commands: /party /p
    if (key === 'p' || key === 'party') return this.handleParty(args)

    // Warps & Server Shortcuts: /warp <dest>, /creative, /hub, /lobby, /colosseum, /training, /proving, /summit
    if (key === 'warp') return this.handleWarp(args)
    if (['hub', 'lobby', 'l'].includes(key)) return this.handleWarp(['hub'])
    if (key === 'creative') return this.handleWarp(['creative'])
    if (key === 'sumo' || key === 'duel' || key === 'arena')
      return this.handleWarp([
        args[0] === '1v1v1' ? '1v1v1' : '1v1',
        args[1] || (['bots', 'players', 'auto'].includes(args[0]) ? args[0] : ''),
      ])
    if (key === 'colosseum' || key === 'adventure')
      return this.handleWarp(['colosseum'])
    if (key === 'training') return this.handleWarp(['training'])
    if (key === 'proving') return this.handleWarp(['proving'])
    if (key === 'summit') return this.handleWarp(['summit'])
    if (key === 'levels' || key === 'play') {
      if (args[0]) return this.handleWarp(['play', args[0]])
      this.game.menu?.('courses')
      return true
    }

    // Hypixel Housing: /house, /housing, /visit, /join
    if (key === 'visit' || key === 'join')
      return this.handleHousing(['visit', ...args])
    if (key === 'house' || key === 'housing') return this.handleHousing(args)

    // Global Leaderboards: /leaderboard, /lb, /top
    if (['leaderboard', 'lb', 'top'].includes(key))
      return this.handleLeaderboard(args)

    // Room & Community
    if (key === 'room') {
      const next = sanitizeRoom(rest || 'plaza')
      if (this.game.housing?.active) this.game.housing.active = null
      net.connect(next)
      this.push('', 'Joined room #' + next, 'sys')
      return true
    }
    if (key === 'pvp') {
      this.game.togglePvp()
      return true
    }
    if (key === 'who' || key === 'list') {
      const others = Array.from(net.peers.values()).map(
        (p) =>
          (p.name || 'Runner') +
          ' (' +
          (p.mode || 'Hub') +
          (p.pvp ? ' ⚔️' : '') +
          (net.party?.members.has(p.id) ? ' ★' : '') +
          ')',
      )
      this.push(
        '',
        'Room #' +
          net.room +
          ' (' +
          net.onlineCount() +
          '): ' +
          [this.me() + ' (You)', ...others].join(', '),
        'sys',
      )
      return true
    }

    // Help
    this.push(
      '',
      'Hypixel Commands: /p create|invite <user>|accept|warp|list|leave|disband, /pc <msg>, /msg <user> <msg>, /r <msg>',
      'sys',
    )
    this.push(
      '',
      'Warps & Housing: /warp creative|hub|colosseum|training|proving|summit, /house create [title], /visit <code>, /house list|cobuild|play|close',
      'housing',
    )
    this.push(
      '',
      'Social: /leaderboard [score|wave|summit|skyline|eggs], /room <name>, /pvp, /who, /happy /fierce /surprised /smirk /wink /neutral',
      'sys',
    )
    return true
  }

  handleLeaderboard(args) {
    const raw = (args[0] || 'score').toLowerCase()
    const cat = ['score', 'wave', 'summit', 'skyline', 'eggs'].includes(raw)
      ? raw
      : 'score'
    if (typeof location === 'undefined' && !cloud._fetch) {
      this.push('', '[Leaderboard] Offline in local test mode.', 'sys')
      return true
    }
    this.push('', '[Leaderboard] Loading global top 5 (' + cat + ')…', 'sys')
    cloud
      .getLeaderboard(cat, 5)
      .then((rows) => {
        if (!rows.length) {
          this.push(
            '',
            '[Leaderboard] No global records yet in "' +
              cat +
              '". Sign in globally and play to claim #1!',
            'sys',
          )
          return
        }
        const summary = rows
          .map((r, i) => {
            const v =
              cat === 'summit'
                ? Number(r.best_summit).toFixed(2) + 's'
                : cat === 'skyline'
                  ? Number(r.best_roof).toFixed(2) + 's'
                  : cat === 'wave'
                    ? 'W' + r.highest_wave
                    : cat === 'eggs'
                      ? r.total_eggs + ' eggs'
                      : r.best_score + ' pts'
            return '#' + (i + 1) + ' ' + r.username + ' (' + v + ')'
          })
          .join(' · ')
        this.push('', '[Top ' + cat + '] ' + summary, 'sys')
      })
      .catch(() => {
        this.push('', '[Leaderboard] Could not load rankings right now.', 'err')
      })
    return true
  }

  handleWarp(args) {
    const dest = (args[0] || '').toLowerCase()
    const sub = args[1] || ''
    if (!dest) {
      this.push(
        '',
        'Usage: /warp <hub|creative|colosseum|training|proving|summit|house <code>>',
        'err',
      )
      return true
    }
    if (dest === 'house' || dest === 'housing') {
      return this.handleHousing(['visit', sub])
    }
    if (dest === 'hub' || dest === 'lobby') {
      this.game.switch('Hub')
      this.push('', 'Warped to Central Hub.', 'sys')
    } else if (dest === 'creative') {
      this.game.switch('Creative')
      this.push('', 'Warped to Creative Server. Use /house create [name] to open a joinable House!', 'housing')
    } else if (['sumo', 'arena', 'pvp', '1v1', '1v1v1'].includes(dest)) {
      const fmt = dest === '1v1v1' || sub === '1v1v1' ? '1v1v1' : '1v1'
      const opp = ['bots', 'players', 'auto'].includes(sub)
        ? sub
        : this.game.sumo.opponentMode
      this.game.startArena({
        format: fmt,
        opponentMode: opp,
        templateIdx: -1,
        tntRun: true,
      })
      this.push(
        '',
        'Warped to ' +
          fmt.toUpperCase() +
          ' Sumo Parkour Arena (' +
          (this.game.sumo.layout?.name || 'Random') +
          ' · ' +
          (opp === 'players' ? 'Real Players Only' : opp === 'bots' ? 'Bots' : 'Auto') +
          ')!',
        'sys',
      )
    } else if (dest === 'colosseum' || dest === 'adventure') {
      this.game.switch('Adventure')
      this.push('', 'Warped to the Colosseum Arena.', 'sys')
    } else if (dest === 'training') {
      this.game.switch('Training', 0)
      this.push('', 'Warped to Training Drills.', 'sys')
    } else if (dest === 'proving') {
      this.game.switch('Training', 6)
      this.push('', 'Warped to Training Proving Grounds.', 'sys')
    } else if (dest === 'summit' || dest === 'play') {
      const lvl = Math.max(1, Math.min(6, Number(sub) || 1)) - 1
      this.game.switch('Play', lvl, false)
      this.push(
        '',
        'Warped to Play · ' +
          this.game.campaign.def.num +
          ' ' +
          this.game.campaign.def.name +
          '.',
        'sys',
      )
    } else {
      this.push('', 'Unknown warp "' + dest + '". Try /warp creative, hub, colosseum, training, proving, summit.', 'err')
      return true
    }
    this.game.message('Warped · ' + this.game.mode)
    return true
  }

  handleHousing(args) {
    const sub = (args[0] || '').toLowerCase()
    const rest = args.slice(1).join(' ').trim()
    const h = this.game.housing
    if (!h) return true

    if (sub === 'create' || sub === 'host' || sub === 'open') {
      h.host(rest || 'My Kinetic House')
      return true
    }
    if (sub === 'visit' || sub === 'join') {
      if (!args[1]) {
        this.push('', 'Usage: /visit <code> (example: /visit KIN-4821)', 'err')
        return true
      }
      h.visit(args[1], false)
      return true
    }
    if (sub === 'list' || sub === 'browse') {
      const list = Array.from(net.houses.values())
      const seen = new Set()
      for (const item of list) {
        seen.add(item.code)
        this.push(
          '',
          '[Housing] 🟢 ' +
            item.code +
            ' · "' +
            item.title +
            '" by ' +
            item.host +
            ' (' +
            item.pieces +
            ' pcs · ' +
            item.players +
            ' online)',
          'housing',
          { label: 'Visit ' + item.code, cmd: '/visit ' + item.code },
        )
      }
      if (typeof location !== 'undefined' || cloud._fetch) {
        cloud
          .listHouses(10)
          .then((cloudList) => {
            let added = 0
            for (const item of cloudList) {
              if (seen.has(item.code)) continue
              added++
              this.push(
                '',
                '[Housing] ☁ 24/7 ' +
                  item.code +
                  ' · "' +
                  item.title +
                  '" by ' +
                  item.host +
                  ' (' +
                  item.pieces +
                  ' pcs)',
                'housing',
                { label: 'Visit ' + item.code, cmd: '/visit ' + item.code },
              )
            }
            if (!list.length && !added) {
              this.push(
                '',
                '[Housing] No public Houses found yet. Create yours in Creative with /house create <title>!',
                'housing',
              )
            }
          })
          .catch(() => {
            if (!list.length) {
              this.push(
                '',
                '[Housing] No public Houses found yet. Create yours in Creative with /house create <title>!',
                'housing',
              )
            }
          })
      } else if (!list.length) {
        this.push(
          '',
          '[Housing] No public Houses found yet. Create yours in Creative with /house create <title>!',
          'housing',
        )
      }
      return true
    }
    if (sub === 'cobuild' || sub === 'build') {
      h.toggleCobuild()
      return true
    }
    if (sub === 'play' || sub === 'race') {
      if (this.game.builder.gates.length !== 2) {
        this.push('', '[Housing] Place a Start & Finish gate (slot 9) to race this course.', 'err')
        return true
      }
      this.game.switch('Play', 0, true)
      this.push('', '[Housing] Racing current House course!', 'housing')
      return true
    }
    if (sub === 'code' || sub === 'share') {
      if (!h.active) {
        this.push('', '[Housing] You are not in a House. Run /house create first.', 'err')
        return true
      }
      const base =
        typeof location !== 'undefined'
          ? location.origin + location.pathname
          : ''
      const url = net.houseUrl(h.active.code, base)
      try {
        navigator.clipboard?.writeText(url)
      } catch {}
      this.push(
        '',
        '[Housing] Code: ' + h.active.code + ' · Link copied: ' + url,
        'housing',
      )
      return true
    }
    if (sub === 'close' || sub === 'leave') {
      if (!h.close())
        this.push('', '[Housing] You are not currently in a House.', 'err')
      return true
    }
    this.push(
      '',
      'Housing: /house create [title] · /visit <code> · /house list · /house cobuild · /house play · /house code · /house close',
      'housing',
    )
    return true
  }

  ensureParty() {
    if (!net.party) {
      const me = this.me()
      net.party = {
        id: 'pty_' + net.id + '_' + Date.now().toString(36),
        leaderId: net.id,
        leaderName: me,
        members: new Map([[net.id, me]]),
      }
    }
    return net.party
  }

  handleParty(args) {
    const sub = (args[0] || '').toLowerCase()
    const rest = args.slice(1).join(' ').trim()
    const me = this.me()

    if (!sub || sub === 'help') {
      this.push(
        '',
        '[Party] /p create · /p invite <player> · /p accept · /p warp · /p list · /p chat <msg> · /p kick <player> · /p leave · /p disband',
        'party',
      )
      return true
    }
    if (sub === 'create') {
      if (net.party) {
        this.push('', '[Party] You are already in a party led by ' + net.party.leaderName + '.', 'party')
        return true
      }
      this.ensureParty()
      this.push('', '[Party] Created a new party! Invite players with /p invite <player>.', 'party')
      return true
    }
    if (sub === 'accept') {
      const inv = net.pendingInvite
      if (!inv || Date.now() > inv.expires) {
        this.push('', '[Party] You have no pending party invite.', 'err')
        return true
      }
      net.pendingInvite = null
      net.party = {
        id: inv.partyId,
        leaderId: inv.leaderId,
        leaderName: inv.leaderName,
        members: new Map([
          [inv.leaderId, inv.leaderName],
          [net.id, me],
        ]),
      }
      net.sendParty({
        action: 'accept',
        partyId: inv.partyId,
        leaderId: inv.leaderId,
        from: me,
      })
      this.push('', '[Party] Joined ' + inv.leaderName + "'s party!", 'party')
      return true
    }
    if (sub === 'decline' || sub === 'deny') {
      const inv = net.pendingInvite
      if (!inv) {
        this.push('', '[Party] No pending party invite to decline.', 'err')
        return true
      }
      net.pendingInvite = null
      net.sendParty({
        action: 'decline',
        partyId: inv.partyId,
        targetId: inv.leaderId,
        from: me,
      })
      this.push('', '[Party] Declined ' + inv.leaderName + "'s party invite.", 'party')
      return true
    }
    if (sub === 'list') {
      if (!net.party) {
        this.push('', '[Party] You are not in a party. Use /p create.', 'party')
        return true
      }
      const names = Array.from(net.party.members.entries()).map(
        ([id, n]) => n + (id === net.party.leaderId ? ' (Leader)' : ''),
      )
      this.push('', '[Party] Members (' + names.length + '): ' + names.join(', '), 'party')
      return true
    }
    if (sub === 'chat' || sub === 'c') {
      if (!net.party) {
        this.push('', '[Party] You are not in a party.', 'err')
        return true
      }
      if (!rest) {
        this.push('', 'Usage: /p chat <message>', 'err')
        return true
      }
      net.sendParty({ action: 'chat', partyId: net.party.id, from: me, text: rest })
      this.push('[Party] ' + me, rest, 'party')
      return true
    }
    if (sub === 'leave') {
      if (!net.party) {
        this.push('', '[Party] You are not in a party.', 'err')
        return true
      }
      const pid = net.party.id
      const wasLeader = net.party.leaderId === net.id
      net.party = null
      net.sendParty({
        action: wasLeader ? 'disband' : 'leave',
        partyId: pid,
        from: me,
      })
      this.push('', wasLeader ? '[Party] Disbanded the party.' : '[Party] You left the party.', 'party')
      return true
    }
    if (sub === 'disband') {
      if (!net.party || net.party.leaderId !== net.id) {
        this.push('', '[Party] Only the party leader can disband the party.', 'err')
        return true
      }
      const pid = net.party.id
      net.party = null
      net.sendParty({ action: 'disband', partyId: pid, from: me })
      this.push('', '[Party] Party disbanded.', 'party')
      return true
    }
    if (sub === 'kick') {
      if (!net.party || net.party.leaderId !== net.id) {
        this.push('', '[Party] Only the party leader can kick members.', 'err')
        return true
      }
      const q = rest.toLowerCase()
      let targetId = '',
        targetName = ''
      for (const [id, n] of net.party.members) {
        if (id !== net.id && n.toLowerCase().startsWith(q)) {
          targetId = id
          targetName = n
          break
        }
      }
      if (!targetId) {
        this.push('', '[Party] Member "' + rest + '" not found in party.', 'err')
        return true
      }
      net.party.members.delete(targetId)
      net.sendParty({
        action: 'kick',
        partyId: net.party.id,
        targetId,
        targetName,
        from: me,
      })
      this.push('', '[Party] Removed ' + targetName + ' from the party.', 'party')
      return true
    }
    if (sub === 'warp') {
      if (!net.party || net.party.leaderId !== net.id) {
        this.push('', '[Party] Only the party leader can use /p warp.', 'err')
        return true
      }
      const houseCode = this.game.housing?.active?.code || ''
      net.sendParty({
        action: 'warp',
        partyId: net.party.id,
        from: me,
        room: net.room,
        mode: this.game.mode,
        lesson: this.game.lesson || 0,
        custom: !!this.game.custom,
        houseCode,
        arena: this.game.arenaMode
          ? {
              format: this.game.sumo.format,
              opponentMode: this.game.sumo.opponentMode,
              botSkill: this.game.sumo.botSkill,
              seed: this.game.sumo.seed,
              templateIdx: this.game.sumo.layout?.templateIdx ?? -1,
              tntRun: this.game.sumo.tntRun,
            }
          : null,
      })
      this.push(
        '',
        '[Party] Warped party to ' +
          (houseCode ? 'House ' + houseCode : this.game.mode + ' (#' + net.room + ')') +
          '!',
        'party',
      )
      return true
    }

    // /p invite <player> OR Hypixel shorthand /p <player>
    const targetQuery = sub === 'invite' ? rest : args.join(' ').trim()
    if (!targetQuery) {
      this.push('', 'Usage: /p invite <player>', 'err')
      return true
    }
    const party = this.ensureParty()
    if (party.leaderId !== net.id) {
      this.push('', '[Party] Only the party leader (' + party.leaderName + ') can invite players.', 'err')
      return true
    }
    const peer = net.findPeer(targetQuery)
    if (!peer) {
      this.push('', '[Party] Player "' + targetQuery + '" not found in #' + net.room + '.', 'err')
      return true
    }
    net.sendParty({
      action: 'invite',
      partyId: party.id,
      leaderId: net.id,
      leaderName: me,
      targetId: peer.id,
      from: me,
    })
    this.push('', '[Party] Invited ' + (peer.name || targetQuery) + ' to the party!', 'party')
    return true
  }

  onPartyMessage(m) {
    if (!m?.action) return
    if (m.action === 'invite' && m.targetId === net.id) {
      net.pendingInvite = {
        partyId: m.partyId,
        leaderId: m.leaderId || m.id,
        leaderName: String(m.leaderName || m.from || 'Leader').slice(0, 24),
        expires: Date.now() + 60000,
      }
      audio.chime('egg')
      this.push(
        '',
        '[Party] ' + net.pendingInvite.leaderName + ' invited you to their party!',
        'party',
        [
          { label: 'Accept', cmd: '/p accept' },
          { label: 'Decline', cmd: '/p decline' },
        ],
      )
      return
    }
    if (m.action === 'decline' && m.targetId === net.id) {
      this.push('', '[Party] ' + (m.from || 'Player') + ' declined your party invite.', 'party')
      return
    }
    if (!net.party || net.party.id !== m.partyId) return

    if (m.action === 'accept') {
      const who = String(m.from || 'Runner').slice(0, 24)
      net.party.members.set(m.id, who)
      this.push('', '[Party] ' + who + ' joined the party!', 'party')
      if (net.party.leaderId === net.id) {
        net.sendParty({
          action: 'roster',
          partyId: net.party.id,
          members: Array.from(net.party.members.entries()),
        })
      }
    } else if (m.action === 'roster' && Array.isArray(m.members)) {
      net.party.members = new Map(m.members)
    } else if (m.action === 'chat') {
      this.push('[Party] ' + (m.from || 'Member'), m.text, 'party')
    } else if (m.action === 'leave') {
      net.party.members.delete(m.id)
      this.push('', '[Party] ' + (m.from || 'Member') + ' left the party.', 'party')
    } else if (m.action === 'kick') {
      if (m.targetId === net.id) {
        net.party = null
        this.push('', '[Party] You were removed from the party.', 'err')
      } else {
        net.party.members.delete(m.targetId)
        this.push('', '[Party] ' + (m.targetName || 'Member') + ' was kicked from the party.', 'party')
      }
    } else if (m.action === 'disband') {
      net.party = null
      this.push('', '[Party] The party was disbanded by ' + (m.from || 'Leader') + '.', 'party')
    } else if (m.action === 'warp') {
      if (m.id !== net.party.leaderId) return
      audio.chime('start')
      if (m.houseCode) {
        this.game.housing?.visit(m.houseCode, !!m.custom)
      } else if (m.mode === 'Arena' && m.arena) {
        if (m.room && net.room !== m.room) net.connect(m.room)
        this.game.startArena(m.arena)
      } else {
        if (m.room && net.room !== m.room) net.connect(m.room)
        this.game.switch(m.mode || 'Hub', m.lesson || 0, !!m.custom)
      }
      this.push(
        '',
        '[Party] ' +
          (m.from || 'Leader') +
          ' warped you to ' +
          (m.houseCode ? 'House ' + m.houseCode : m.mode || 'Hub') +
          '!',
        'party',
      )
      this.game.message('Party warp · ' + (m.houseCode || m.mode || 'Hub'))
    }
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
    local: 'Local Multi-Tab Sync',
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

  // === HYPIXEL HOUSING SECTION ===
  el('small', 'CREATIVE HOUSING · JOIN BY CODE')
  const h = game.housing
  if (h?.active) {
    el(
      'p',
      'Active House: ' +
        h.active.code +
        ' · "' +
        h.active.title +
        '" (' +
        (h.active.isHost ? 'Host' : 'Guest') +
        ' · Co-Build ' +
        (h.active.cobuild ? 'ON' : 'OFF') +
        ')',
    )
  }
  const codeInput = el('input', '')
  codeInput.placeholder = 'Enter House code (e.g. KIN-4821) or course title'
  codeInput.maxLength = 36
  const hRow = grid()
  btn(
    'Visit House Code',
    () => {
      if (!codeInput.value.trim())
        return menu('social', 'Enter a House code like KIN-4821.')
      h.visit(codeInput.value.trim(), false)
      resume()
    },
    hRow,
    true,
  )
  btn(
    h?.active?.isHost ? 'Copy House Link' : 'Host My Creative House',
    async () => {
      if (h?.active?.isHost) {
        const base =
          typeof location !== 'undefined'
            ? location.origin + location.pathname
            : ''
        const url = net.houseUrl(h.active.code, base)
        try {
          await navigator.clipboard.writeText(url)
          menu('social', 'Copied House link for ' + h.active.code + '!')
        } catch {
          menu('social', 'House code: ' + h.active.code + ' · ' + url)
        }
      } else {
        h.host(codeInput.value.trim() || 'My Kinetic House')
        resume()
      }
    },
    hRow,
  )

  const hList = el('div', '')
  hList.className = 'records'
  const renderHouses = (items) => {
    hList.replaceChildren()
    if (!items.length) {
      el('span', 'No public Houses yet — host one in Creative!', hList)
      el('strong', '☁ 24/7', hList)
      return
    }
    for (const item of items.slice(0, 8)) {
      const tag = item.live ? '🟢 ' : '☁ '
      el(
        'span',
        tag +
          item.code +
          ' · ' +
          item.title +
          ' (' +
          item.host +
          ', ' +
          item.pieces +
          ' pcs)',
        hList,
      )
      btn(
        'Visit',
        () => {
          h.visit(item.code, false)
          resume()
        },
        hList,
      )
    }
  }
  const liveHouses = Array.from(net.houses.values()).map((x) => ({
    ...x,
    live: true,
  }))
  renderHouses(liveHouses)
  if (h?.canUseCloud?.()) {
    h.listAllHouses(8)
      .then((all) => {
        if (game.page === 'social') renderHouses(all)
      })
      .catch(() => {})
  }

  // === PARTY SECTION ===
  el('small', 'PARTY & SERVER WARPS')
  const pRow = grid()
  if (net.party) {
    const isLeader = net.party.leaderId === net.id
    el(
      'p',
      'Party (' +
        net.party.members.size +
        '): ' +
        Array.from(net.party.members.values()).join(', '),
    )
    if (isLeader)
      btn(
        'Warp Party Here (/p warp)',
        () => {
          game.chat.submit('/p warp', true)
          menu('social', 'Warped party to your server!')
        },
        pRow,
        true,
      )
    btn(
      isLeader ? 'Disband Party' : 'Leave Party',
      () => {
        game.chat.submit('/p leave', true)
        menu('social')
      },
      pRow,
    )
  } else {
    btn(
      'Create Party (/p create)',
      () => {
        game.chat.submit('/p create', true)
        menu('social')
      },
      pRow,
    )
    btn(
      'Warp to Creative',
      () => {
        game.switch('Creative')
        resume()
      },
      pRow,
    )
  }

  // === ROOM & PVP / CO-OP ===
  const roomInput = el('input', '')
  roomInput.placeholder = 'Room name (e.g. plaza, colosseum)'
  roomInput.value = net.room
  roomInput.maxLength = 24
  const row1 = grid()
  btn(
    'Join room',
    () => {
      const target = sanitizeRoom(roomInput.value)
      if (game.housing?.active) game.housing.active = null
      net.connect(target)
      game.chat.push('', 'Joined room #' + target, 'sys')
      menu('social', 'Switched to room #' + target + '.')
    },
    row1,
  )
  btn(
    'Copy room link',
    async () => {
      const base =
        typeof location !== 'undefined'
          ? location.origin + location.pathname
          : ''
      const url = net.roomUrl(base)
      try {
        await navigator.clipboard.writeText(url)
        menu('social', 'Room link copied!')
      } catch {
        menu('social', 'Share: ' + url)
      }
    },
    row1,
  )

  const row2 = grid()
  btn(
    net.pvp ? 'Colosseum PVP: ON ⚔️' : 'Colosseum PVP: OFF (Co-op)',
    () => {
      game.togglePvp()
      menu('social')
    },
    row2,
    net.pvp,
  )
  btn(
    '⚔️ Sumo PVP Arenas',
    () => menu('arena'),
    row2,
  )

  // === ONLINE ROSTER WITH QUICK INVITE ===
  const roster = el('div', '')
  roster.className = 'records'
  el('span', profiles.current.name + ' (You)', roster)
  el('strong', game.mode + (net.pvp ? ' · PVP' : ' · Co-op'), roster)
  for (const peer of net.peers.values()) {
    el('span', (peer.name || 'Runner') + ' · ' + (peer.mode || 'Hub'), roster)
    btn(
      'Invite',
      () => {
        game.chat.submit('/p invite ' + (peer.name || ''), true)
        menu('social', 'Invited ' + (peer.name || 'Runner') + ' to party.')
      },
      roster,
    )
  }

  const foot = grid()
  btn('🏆 Global Leaderboards', () => menu('leaderboard'), foot)
  btn('Resume', () => resume(), foot, true)
}
