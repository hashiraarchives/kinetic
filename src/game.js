import { armory } from './armory.js'
import { audio, mixer } from './audioService.js'
import { eventsPanel } from './hubActivities.js'
import { profiles } from './profileService.js'
import { profilePanel } from './profileUI.js'
import { portrait, renderView } from './animation.js'
import { hub } from './hub.js'
import { arena } from './combatSystem.js'
import { $, cam, canvas, r, scene, sun, drills, park, school } from './world.js'
import { Game } from './modeManager.js'
import { bind } from './input.js'
import { items, encodeCourseHash } from './building.js'
import { decodeCourseHash } from './course.js'
import { settings, settingsPanel } from './settings.js'
import { socialPanel } from './chat.js'
import { net, decodeRoomHash, decodeHouseHash } from './netService.js'
import { remoteRoot, updateRemoteAvatars } from './remoteAvatars.js'
import { arenaPanel, arenaRoot } from './sumoArena.js'
import {
  playRoot,
  PLAY_LEVELS,
  HUB_BONUSES,
  MEDAL_INFO,
  campaignSummary,
} from './playLevels.js'

const art = [
  'M12 23V12a2 2 0 0 1 4 0v8V7a2 2 0 0 1 4 0v12V6a2 2 0 0 1 4 0v14V9a2 2 0 0 1 4 0v13l2-4q4-3 4 1l-5 12-5 4H14L6 23q-2-6 3-3Z',
  'M5 12 20 5 35 12V29L20 36 5 29Z M5 12 20 19 35 12 M20 19V36',
  'M5 12H35 M8 12V32 M32 12V32 M8 22H32',
  'M3 15 29 9 37 13V27L11 33 3 29Z M3 15 11 19 37 13 M11 19V33',
  'M12 8 21 4 30 8V32L21 36 12 32Z M12 8 21 12 30 8 M21 12V36',
  'M5 9 34 4V31L5 36Z M13 15 18 20 13 25 M22 13 27 18 22 23',
  'M3 21 15 12 37 18 26 28Z M3 21V26L26 33 37 23V18 M26 28V33',
  'M4 29 18 24 36 29 21 35Z M17 28V5L32 10 17 16Z',
  'M6 33V7H34V33 M10 33V11H30V33 M5 33H35',
  'M7 6H33V34H7Z M14 6V34 M21 6V34 M28 6V34 M7 13H33 M7 20H33 M7 27H33',
  'M4 25 20 19 36 25 20 31Z M8 28V33 M20 31V35 M32 28V33 M15 14 20 7 25 14',
]
$('hotbar').innerHTML = art
  .map(
    (d, i) =>
      '<div class="slot" aria-label="' +
      items[i + 1][0] +
      '"><span>' +
      (i < 9 ? i + 1 : i === 9 ? '0' : '-') +
      '</span><svg viewBox="0 0 40 40" fill="#ffffff10" stroke="' +
      [
        '#f7e9d6',
        '#e2e6ed',
        '#ff834a',
        '#ffd1a0',
        '#d1dded',
        '#ff834a',
        '#48eac3',
        '#64d5ff',
        '#8bffcf',
        '#e0b472',
        '#56f7e8',
      ][i] +
      '" stroke-width="2.3"><path d="' +
      d +
      '"/></svg></div>',
  )
  .join('')
export const game = new Game()
settings.apply(game, sun, r)
game.input = bind(canvas, game)
const panel = document.querySelector('article')
const overlay = $('overlay')
let lastLayout = ''
function controls() {
  const building = game.builder.slot > 1
  const layout = [game.mode, building, game.first].join()
  if (lastLayout === layout) return
  lastLayout = layout
  const rows = [
    ['W A S D', 'Move'],
    ['Shift', 'Sprint'],
    ['Space', 'Jump / kick'],
    ['Space ×2', 'Front flip'],
    ['A×2 D×2', 'Dash / roll'],
    ['X', 'Lie / crawl'],
  ]
  if (game.adventure)
    rows.push(
      ['E', 'Pick up / vault'],
      ['Q / F', 'Buckler parry'],
      ['1', 'Hands · Boxing (LMB)'],
      ['2', 'Bow · hold LMB'],
      ['3', 'Spear · 2-hit / RMB'],
      ['4', 'Gladius · 3-hit / RMB'],
      ['5', 'Tonic'],
      ['6', 'Skyblade · 3× jump'],
      ['RMB', 'Fan / throw / slam'],
      ['C', 'Roll / tuck'],
    )
  else if (game.arenaMode)
    rows.push(
      ['LMB', 'Boxing combo'],
      ['Q / F', 'Buckler parry'],
      ['E', 'Wall-run / vault'],
      ['A×2 D×2', 'Side dash'],
      ['R', 'New random arena'],
    )
  else if (building)
    rows.push(
      ['RMB', 'Place'],
      ['LMB', 'Remove'],
      ['Q', 'Rotate'],
      ['0 / -', 'Net / trampoline'],
      ['Z / Y', 'Undo / redo'],
      ['1', 'Parkour'],
    )
  else
    rows.push(
      ['LMB', 'Boxing combo'],
      ['E', 'Vault / net / grab'],
      ['C', 'Tuck / roll'],
      ['RMB Space', 'Backflip'],
      ['RMB A/D', 'Cartwheel'],
      ['RMB C', 'Handstand'],
    )
  if (game.creative)
    rows.push(
      ['Space ×2', 'Flight'],
      ['Space / C', 'Up / down'],
      ['Esc', 'Save / load'],
    )
  rows.push(
    ['T / P', 'Chat / Social'],
    ['G–N', 'Expressions'],
    ['V', game.first ? 'Third person' : 'First person'],
    ['R', 'Respawn'],
  )
  game.controls.innerHTML = rows
    .map(
      ([key, name]) =>
        '<div>' +
        key
          .split(' ')
          .map((l) => '<kbd>' + l + '</kbd>')
          .join('') +
        '</div>' +
        name,
    )
    .join('')
  document.body.classList.toggle('creative', game.creative)
  document.body.classList.toggle('play', game.play)
}
function resume(lock = true) {
  if (game.busy) return
  if (game.adventure && game.done) return menu('defeat')
  game.page = ''
  document.body.classList.remove('theming')
  document.body.classList.remove('preview')
  game.paused = false
  overlay.hidden = true
  document.activeElement?.blur()
  if (lock) game.input.lock()
}
function go(mode, i = 0, custom = false) {
  game.switch(mode, i, custom)
  resume()
}
function menu(page, msg = '') {
  game.chat?.close(false)
  game.page = page
  document.body.classList.toggle('theming', page === 'events')
  document.body.classList.toggle('preview', page === 'wardrobe')
  if (game.adventure) {
    game.combat.record()
    game.combat.select(game.combat.slot)
  }
  game.paused = true
  game.input.release()
  overlay.hidden = false
  panel.replaceChildren()
  const el = (type, label, parent = panel) => {
    let e = document.createElement(type)
    e.textContent = label
    parent.append(e)
    return e
  }
  const btn = (label, fn, parent = panel, primary = false) => {
    let b = el('button', label, parent)
    b.onclick = fn
    if (primary) b.className = 'primary'
  }
  const grid = () => {
    let g = el('div', '')
    g.className = 'grid'
    return g
  }
  el('small', 'KINETIC   /   ' + game.mode.toUpperCase())
  el(
    'h1',
    {
      pause: 'Paused',
      forge: 'Armory',
      events: 'Hub events',
      profile: 'Player profile',
      login: 'Global sign in',
      leaderboard: 'Global leaderboards',
      import: 'Import profile',
      wardrobe: 'Wardrobe',
      defeat: 'Hunt ended',
      modes: 'Choose mode',
      lessons: 'Training',
      courses: 'Play Campaign · 6 Levels',
      finish: game.custom ? 'Course complete' : 'Level complete!',
      help: 'Movement guide',
      replace: 'Replace course?',
      library: 'Saved courses',
      settings: 'Settings',
      social: 'Social · Multiplayer',
      arena: 'PVP Arenas · Sumo',
      arena_end: 'Match Complete',
      welcome: 'Welcome to Kinetic',
      shared: 'Shared course loaded',
    }[page],
  )
  if (msg) el('p', msg)
  if (page === 'settings')
    return settingsPanel({ el, btn, grid, game, sun, r, menu, resume, panel })
  if (page === 'social')
    return socialPanel({ el, btn, grid, game, menu, resume, panel })
  if (page === 'arena' || page === 'arena_end')
    return arenaPanel({ el, btn, grid, game, page, menu, resume, panel })
  if (page === 'welcome') {
    el(
      'p',
      '3D parkour sandbox & Colosseum arena. Capture the mouse to look around, chain vaults and wall-runs, build custom courses, or battle waves with historical-arcane arms and timed buckler parries.',
    )
    const dismiss = (fn) => {
      settings.set('welcomed', true)
      fn()
    }
    btn('Enter Central Hub', () => dismiss(() => resume()), panel, true)
    const g = grid()
    btn('Training drills', () => dismiss(() => go('Training', 0)), g)
    btn('Play Campaign (6 Levels)', () => dismiss(() => menu('courses')), g)
    btn('PVP Sumo Arenas', () => dismiss(() => menu('arena')), g)
    btn('Colosseum combat', () => dismiss(() => go('Adventure')), g)
    btn('Creative builder', () => dismiss(() => go('Creative')), g)
    const g2 = grid()
    btn(
      'Settings & Controls',
      () => {
        settings.set('welcomed', true)
        menu('settings')
      },
      g2,
    )
    btn(
      '☁ Global Sign In',
      () => {
        settings.set('welcomed', true)
        menu('login')
      },
      g2,
    )
    return
  }
  if (page === 'shared') {
    const count = game.builder.pieces.length
    const playable = game.builder.gates.length === 2
    el(
      'p',
      'Loaded ' +
        count +
        ' pieces from the shared URL.' +
        (playable
          ? ' Ready to race immediately or customize in Creative.'
          : ' Open in Creative to explore or add start/finish gates.'),
    )
    if (playable)
      btn('Play shared course', () => go('Play', 0, true), panel, true)
    btn('Edit in Creative', () => go('Creative'), panel, !playable)
    btn('Return to Hub', () => go('Hub'))
    return
  }
  if (page === 'forge') return armory({ el, btn, menu, resume, panel })
  if (page === 'events')
    return eventsPanel({ el, btn, grid, game, menu, resume, panel })
  if (['profile', 'wardrobe', 'login', 'import', 'leaderboard'].includes(page))
    return profilePanel({ el, btn, grid, game, page, menu, resume, panel })
  if (page === 'defeat') {
    const c = game.combat
    el(
      'p',
      'Wave ' +
        c.wave +
        ' · ' +
        c.kills +
        ' kills · ' +
        c.score +
        ' pts · ' +
        Math.floor(c.time) +
        ' s',
    )
    btn('Hunt again', () => go('Adventure'), panel, true)
    btn('Return to Hub', () => go('Hub'))
    return
  }
  const builder = game.builder
  const visitHubTrophies = () => {
    game.switch('Hub')
    game.player.spawn({ x: -6.2, y: 0, z: 4.4, yaw: 0.52 })
    resume()
  }
  if (page === 'finish') {
    const dStr = game.ghost.formatDelta(game.lastDelta)
    if (game.custom || !game.campaign.lastSummary) {
      el(
        'p',
        'Time ' +
          game.time.toFixed(2) +
          ' s' +
          (dStr ? ' (' + dStr + ' vs PB)' : '') +
          ' · Personal best ' +
          game.best.toFixed(2) +
          ' s',
      )
      btn('Run again', () => go('Play', 0, game.custom), panel, true)
      btn('Choose course', () => menu('courses'))
      btn('Central Hub', () => go('Hub'))
      return
    }
    const s = game.campaign.lastSummary
    const mInfo = MEDAL_INFO[s.medal] || MEDAL_INFO.bronze
    const hero = el('div', '')
    hero.className = 'finishHero ' + s.medal
    const titleEl = el(
      'div',
      mInfo.icon +
        ' ' +
        mInfo.label +
        ' Medal' +
        (s.isFirstClear ? ' · FIRST CLEAR!' : s.isNewBest ? ' · NEW PB!' : ''),
      hero,
    )
    titleEl.className = 'finishMedal'
    titleEl.style.color = mInfo.color
    const timeEl = el(
      'div',
      s.def.num +
        ' ' +
        s.def.name +
        '  ·  ' +
        s.time.toFixed(2) +
        ' s' +
        (dStr ? ' (' + dStr + ' vs PB)' : '') +
        '  ·  PB ' +
        game.best.toFixed(2) +
        ' s',
      hero,
    )
    timeEl.className = 'finishTime'
    const paceLine = s.nextTarget
      ? '🎯 Next medal: ' +
        s.nextTarget.icon +
        ' ' +
        s.nextTarget.label +
        ' ≤ ' +
        s.nextTarget.time.toFixed(2) +
        's (' +
        Math.max(0.01, s.time - s.nextTarget.time).toFixed(2) +
        's faster!)'
      : '✦ Maximum Kinetic Ace medal achieved on this course!'
    const paceEl = el('div', paceLine, hero)
    paceEl.className = 'finishSub'
    const starText =
      '⭐ Stars: ' +
      '★'.repeat(s.totalStarsLevel) +
      '☆'.repeat(3 - s.totalStarsLevel) +
      ' (' +
      s.totalStarsLevel +
      '/3 saved' +
      (s.starsThisRun ? ', +' + s.starsThisRun + ' this run' : '') +
      ')' +
      (s.flawless ? '  ·  ✨ FLAWLESS (+15)' : '')
    const starEl = el('div', starText, hero)
    starEl.className = 'finishSub'
    const parts = [
      s.cpEssence ? 'Checkpoints +' + s.cpEssence : '',
      s.starEssence ? 'Stars +' + s.starEssence : '',
      'Clear +' + s.clearBonus,
      s.medalBonus ? 'Medal Upgrade +' + s.medalBonus : '',
      s.flawlessBonus ? 'Flawless +' + s.flawlessBonus : '',
      s.magnetApplied ? '✨ Magnet +25%' : '',
    ]
      .filter(Boolean)
      .join(' · ')
    const essEl = el(
      'div',
      '💎 +' + s.totalEssence + ' Essence earned  (' + parts + ')',
      hero,
    )
    essEl.className = 'finishSub'

    const banner = el('div', '')
    if (s.newlyUnlocked.length) {
      banner.className = 'unlockBanner new'
      const unlocked = s.newlyUnlocked[0]
      el('strong', '🎉 NEW HUB BONUS UNLOCKED: ' + unlocked.icon + ' ' + unlocked.name + '!', banner)
      el('div', unlocked.desc + ' — Now live in your Hub Plaza!', banner)
    } else if (s.afterSum.nextBonus) {
      banner.className = 'unlockBanner'
      const nb = s.afterSum.nextBonus
      const left = nb.stars - s.afterSum.totalStars
      el(
        'strong',
        'Hub Bonus Progress · ' +
          s.afterSum.totalStars +
          ' / ' +
          nb.stars +
          ' ★ toward ' +
          nb.icon +
          ' ' +
          nb.name,
        banner,
      )
      el(
        'div',
        'Collect ' +
          left +
          ' more Star Shard' +
          (left === 1 ? '' : 's') +
          ' in Play levels to unlock: ' +
          nb.desc,
        banner,
      )
    } else {
      banner.className = 'unlockBanner new'
      el('strong', '👑 ALL 4 HUB CHAMPION BONUSES ACTIVE!', banner)
      el(
        'div',
        'Your 3D Hub Trophy Monument & wearable Champion Crown showcase your mastery (' +
          s.afterSum.totalStars +
          '/' +
          s.afterSum.maxStars +
          ' ★).',
        banner,
      )
    }

    const hasNext = game.playLevel < PLAY_LEVELS.length - 1
    if (hasNext) {
      const nextDef = PLAY_LEVELS[game.playLevel + 1]
      btn(
        'Next Level: ' + nextDef.num + ' ' + nextDef.name + ' →',
        () => go('Play', game.playLevel + 1, false),
        panel,
        true,
      )
    } else {
      btn(
        'Replay ' + s.def.name + ' for Faster Medal',
        () => go('Play', game.playLevel, false),
        panel,
        true,
      )
    }
    const row = grid()
    if (hasNext)
      btn('Retry (Faster Medal)', () => go('Play', game.playLevel, false), row)
    btn('All Levels & Hub Bonuses', () => menu('courses'), row)
    btn('🏆 Visit Hub Trophies', visitHubTrophies, hasNext ? panel : row)
    return
  }
  if (page === 'modes') {
    btn('Central Hub', () => go('Hub'), panel, true)
    btn('Training', () => menu('lessons'))
    btn('Play · 6-Level Campaign', () => menu('courses'))
    btn('Creative sandbox', () => go('Creative'))
    btn('⚔️ PVP Arenas · 1v1 & 1v1v1 Sumo', () => menu('arena'))
    btn('Adventure · Monsters & loot', () => go('Adventure'))
    btn('Wardrobe', () => menu('wardrobe'))
    btn('Player profile', () => menu('profile'))
    if (game.mode === 'Hub') btn('Armory · Forge', () => menu('forge'))
    if (game.mode === 'Hub') btn('Hub events · Skyline', () => menu('events'))
  } else if (page === 'courses') {
    const sum = campaignSummary(profiles.current)
    const banner = el('div', '')
    banner.className = 'campBanner'
    const statsRow = el('div', '', banner)
    statsRow.className = 'campStats'
    el('span', '⭐ ' + sum.totalStars + ' / ' + sum.maxStars + ' Stars', statsRow)
    el(
      'span',
      sum.cleared + '/' + sum.totalLevels + ' Cleared · ' + sum.golds + ' Gold+',
      statsRow,
    )
    const perks = el('div', '', banner)
    perks.className = 'perkGrid'
    for (const b of HUB_BONUSES) {
      const unlocked = sum.totalStars >= b.stars
      const chip = el('div', '', perks)
      chip.className = 'perkChip' + (unlocked ? ' on' : '')
      el(
        'strong',
        b.icon + ' ' + b.name + (unlocked ? ' ✓' : ' · ' + b.stars + '★'),
        chip,
      )
      el('span', b.desc, chip)
    }

    const list = el('div', '')
    list.className = 'levelList'
    PLAY_LEVELS.forEach((def, idx) => {
      const rec = sum.campaign.levels[def.id]
      const card = el('button', '', list)
      card.type = 'button'
      card.className = 'levelCard'
      card.onclick = () => go('Play', idx, false)
      const top = el('div', '', card)
      top.className = 'lvlTop'
      const title = el('span', def.num + '  ' + def.name + '  ' + def.diff, top)
      title.className = 'lvlTitle'
      const pill = el(
        'span',
        rec?.medal
          ? MEDAL_INFO[rec.medal].icon + ' ' + MEDAL_INFO[rec.medal].label
          : 'NEW',
        top,
      )
      pill.className = 'medalPill ' + (rec?.medal || '')
      const tag = el('div', def.tag, card)
      tag.className = 'lvlTag'
      const foot = el('div', '', card)
      foot.className = 'lvlFoot'
      const starCount = rec ? rec.stars.filter(Boolean).length : 0
      el(
        'span',
        '⭐ ' +
          '★'.repeat(starCount) +
          '☆'.repeat(3 - starCount) +
          (rec?.flawless ? '  ✨' : ''),
        foot,
      )
      el(
        'span',
        rec?.best
          ? 'PB ' + rec.best.toFixed(2) + 's · Ace ≤ ' + def.par.ace.toFixed(1) + 's'
          : 'Gold ≤ ' + def.par.gold.toFixed(1) + 's · +' + def.clearBonus + ' Essence',
        foot,
      )
    })

    const extra = grid()
    if (builder.gates.length === 2)
      btn('My course (' + builder.pieces.length + ' pcs)', () => go('Play', 0, true), extra)
    else btn('Open Creative', () => go('Creative'), extra)
    btn('🏆 Hub Trophy Plaza', visitHubTrophies, extra)
    if (builder.gates.length === 2) btn('Open Creative', () => go('Creative'))
    btn('All modes', () => menu('modes'))
  } else if (page === 'lessons') {
    let medals = 0
    try {
      medals = profiles.current.stats.medals || 0
    } catch {}
    drills.forEach(([title], i) =>
      btn('0' + (i + 1) + '　' + title + (medals & (1 << i) ? '　✓' : ''), () =>
        go('Training', i),
      ),
    )
    btn('All modes', () => menu('modes'))
  } else if (page === 'help') {
    el(
      'p',
      'Press Space again in the air to front flip. A wall run, grab or landing refreshes it. In Creative, wait 300 ms before the second press to avoid toggling flight.',
    )
    el(
      'p',
      'Double-tap A or D, or press Shift + C with a direction to dash. Turn toward your strafe in the air to gain speed.',
    )
    for (let line of [
      'Click the world to capture the mouse. Esc releases it. V changes view. B toggles hints.',
      'Sprint into a rail with E. Face a wall and hold E to climb, or grab a ledge in the air. Face outward at an edge and press E to hang.',
      'A / D shimmy. Space pulls up or kicks off a wall. Sprint along a panel in the air with E to wall-run. C drops, crouches, tucks or rolls on impact.',
      'With empty hands left click to throw a 4-hit boxing combo (Jab → Cross → Hook → Uppercut), or hold right click and tap Space, A / D or C to flip, cartwheel or toggle handstand.',
      'Press X on the ground to lie prone and crawl under low tunnels. Double-tap A or D while prone to barrel-roll sideways. Press X or Space to stand.',
      'Press E on Rope Climbing Nets to scramble freely with WASD, look over your shoulder to turn, and press Space for a directional Net Leap.',
      'Step onto Kinetic Trampolines to launch high into the air (hold Space for extra height, or hold C to dampen and stop).',
      'Equip Relics in the Hub Forge or on Training Proving Grounds pedestals: Zephyr Twin-Spurs grant Double Side-Dash, Skybreaker Odachi grants 3× Air-Jumps & Skyfall Slam, and Aegis Seal boosts Buckler Parries.',
      'Press T to open scrollable chat (Up/Down history, Tab autocomplete). Hypixel commands: /p create|invite|accept|warp, /pc <msg>, /msg <user> <msg>, /r <msg>, /warp creative|hub|colosseum, /house create, /visit <code>.',
      'In Creative use 1–9, 0 (Rope Net), - (Trampoline), or scroll. Right click places, left click removes, Q rotates, Z/Y undo/redo.',
    ])
      el('p', line)
    btn('Back', () => menu('pause'))
  } else if (page === 'library') {
    if (!profiles.current.courses.length) el('p', 'No courses saved yet.')
    for (const c of profiles.current.courses)
      btn(c.title, () => {
        pending = c.json
        menu('replace', 'Open ' + c.title + '?')
      })
    btn('Back', () => menu('pause'))
  } else if (page === 'replace') {
    btn('Replace current build', () => {
      try {
        builder.load(pending)
        game.switch('Creative')
        menu('pause', 'Course loaded.')
      } catch (err) {
        menu('pause', err.message)
      }
      pending = undefined
    })
    btn('Keep current build', () => {
      pending = undefined
      menu('pause')
    })
  } else {
    btn('Resume', () => resume(), panel, true)
    const quick = grid()
    btn('Switch mode', () => menu('modes'), quick)
    btn('Social · PVP / Co-op', () => menu('social'), quick)
    btn('Settings', () => menu('settings'), quick)
    btn('Movement guide', () => menu('help'), quick)
    btn('Wardrobe', () => menu('wardrobe'), quick)
    btn('Player profile', () => menu('profile'), quick)
    if (game.mode === 'Hub') btn('Armory · Forge', () => menu('forge'), quick)
    if (game.mode === 'Hub') btn('Hub events · Skyline', () => menu('events'))
    mixer(el, grid, btn)
    if (game.adventure)
      el(
        'p',
        'Hold LMB for bow draw or chain LMB melee combos (3-hit Gladius, 2-hit Spear). Press Q or F for Buckler Parry to deflect attacks & unlock Riposte crits. RMB fires fan / throws spear / blinks.',
      )
    if (game.training) btn('Select lesson', () => menu('lessons'))
    if (game.arenaMode) {
      const aRow = grid()
      if (game.sumo.state === 'waiting') {
        btn(
          'Copy Arena Invite Link',
          async () => {
            const base =
              typeof location !== 'undefined'
                ? location.origin + location.pathname
                : ''
            const url = net.roomUrl(base)
            try {
              await navigator.clipboard.writeText(url)
              menu('pause', 'Arena room link copied! Send it to friends to start.')
            } catch {
              menu('pause', 'Share link: ' + url)
            }
          },
          aRow,
          true,
        )
        btn(
          'Fill With Bots & Start',
          () => {
            game.startArena({
              format: game.sumo.format,
              opponentMode: 'auto',
              botSkill: game.sumo.botSkill,
              templateIdx: game.sumo.selectedTemplate,
              tntRun: game.sumo.tntRun,
            })
            resume()
          },
          aRow,
        )
      } else {
        btn(
          '🎲 New Random Arena',
          () => {
            game.startArena({
              format: game.sumo.format,
              opponentMode: game.sumo.opponentMode,
              botSkill: game.sumo.botSkill,
              templateIdx: -1,
              tntRun: game.sumo.tntRun,
            })
            resume()
          },
          aRow,
          true,
        )
      }
      btn('Arena Settings (Bots / Players)', () => menu('arena'), aRow)
    }
    if (game.play) {
      const pRow = grid()
      btn('Restart Level', () => go('Play', game.playLevel || 0, game.custom), pRow, true)
      btn('All Levels & Bonuses', () => menu('courses'), pRow)
    }
    if (game.creative) {
      el(
        'p',
        'First gate starts the run. Second gate finishes it. Name a course to save it. Drafts autosave on this device.',
      )
      const title = el('input', '')
      title.placeholder = 'Course / House name'
      title.maxLength = 36
      const h = game.housing
      const hBar = grid()
      if (h.active) {
        el(
          'p',
          'Live House ' +
            h.active.code +
            ' · "' +
            h.active.title +
            '" · Co-Build ' +
            (h.active.cobuild ? 'ON' : 'OFF'),
        )
        btn(
          'Copy House link (' + h.active.code + ')',
          async () => {
            const base =
              typeof location !== 'undefined'
                ? location.origin + location.pathname
                : ''
            const url = net.houseUrl(h.active.code, base)
            try {
              await navigator.clipboard.writeText(url)
              menu('pause', 'Copied House link for ' + h.active.code + '!')
            } catch {
              menu('pause', 'Code: ' + h.active.code + ' · ' + url)
            }
          },
          hBar,
          true,
        )
        if (h.active.isHost)
          btn(
            'Co-Build: ' + (h.active.cobuild ? 'ON' : 'OFF'),
            () => {
              h.toggleCobuild()
              menu('pause')
            },
            hBar,
          )
        if (net.party?.leaderId === net.id)
          btn(
            'Warp Party Here',
            () => {
              game.chat.submit('/p warp', true)
              menu('pause', 'Warped party to House ' + h.active.code + '!')
            },
            hBar,
          )
        btn(
          h.active.isHost ? 'Close House' : 'Leave House',
          () => {
            h.close()
            menu('pause', 'Returned to #plaza.')
          },
          hBar,
        )
      } else {
        btn(
          'Host Live House (Get Code)',
          () => {
            const active = h.host(title.value.trim() || 'My Kinetic House')
            menu('pause', 'House open! Share code: ' + active.code)
          },
          hBar,
          true,
        )
        btn('Browse / Join House', () => menu('social'), hBar)
      }
      const g = grid()
      btn(
        'Save locally',
        () => {
          try {
            builder.save(title.value.trim() || 'My course')
            menu('pause', 'Saved ' + builder.pieces.length + ' pieces locally.')
          } catch (err) {
            menu('pause', err.message)
          }
        },
        g,
      )
      btn(
        'Load saved',
        () => {
          menu('library')
        },
        g,
      )
      btn('Undo (Z)', () => menu('pause', builder.undo()), g)
      btn('Redo (Y)', () => menu('pause', builder.redo()), g)
      btn('Export JSON', () => builder.export(), g)
      btn('Import JSON', () => $('file').click(), g)
      const shareWrap = el('div', '')
      shareWrap.className = 'shareBox'
      btn(
        'Copy shareable course link',
        async () => {
          if (!builder.pieces.length)
            return menu('pause', 'Place at least one piece to share a link.')
          const base =
            typeof location !== 'undefined'
              ? location.origin + location.pathname
              : ''
          const url = base + encodeCourseHash(builder.serialize())
          try {
            await navigator.clipboard.writeText(url)
            menu('pause', 'Share link copied! Anyone with this link can play.')
          } catch {
            shareWrap.replaceChildren()
            const box = el('input', '', shareWrap)
            box.value = url
            box.readOnly = true
            box.select()
          }
        },
        shareWrap,
      )
      if (builder.gates.length === 2)
        btn('Play my course', () => go('Play', 0, true))
      btn('Clear build', () => {
        pending = '{"version":1,"pieces":[]}'
        menu(
          'replace',
          'Clear all placed items? Your local save stays available.',
        )
      })
    }
    return
  }
  btn('Resume', () => (game.done && game.play ? menu('finish') : resume()))
}
let pending
$('file').onchange = async (e) => {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file) return
  try {
    if (file.size > 150000) throw Error('The file exceeds 150 KB.')
    pending = await file.text()
    menu(
      'replace',
      'Import ' + file.name + '? Invalid files leave your build unchanged.',
    )
  } catch (err) {
    menu('pause', err.message)
  }
}
$('hubInfo').onclick = () => menu('events')
$('social').onclick = () => menu('social')
$('profile').onclick = () =>
  menu(profiles.current.name === 'Guest' ? 'login' : 'profile')
game.menu = menu
game.resume = () => (game.done && game.play ? menu('finish') : resume())
$('pause').onclick = () => menu('pause')
$('modes').onclick = () => menu('modes')
$('hud').onclick = () => game.toggleControls()
$('lessons').onclick = () => menu('lessons')
// Adapt WebGL pixel cost gradually, with hysteresis to avoid oscillation.
let average = 1 / 60,
  samples = 0
function adaptQuality(dt) {
  if (!r.isWebGLRenderer || game.paused || dt > 0.1) return
  average += (dt - average) * 0.05
  if (++samples < 120) return
  samples = 0
  const ratio = r.getPixelRatio(),
    budget = Math.min(devicePixelRatio, 1.4)
  const target =
    average > 0.021
      ? Math.max(0.78, ratio - 0.15)
      : average < 0.0175
        ? Math.min(budget, ratio + 0.08)
        : ratio
  if (Math.abs(target - ratio) > 0.02) r.setPixelRatio(target)
}
let last = performance.now(),
  elapsed = 0,
  lastUser = '',
  lastOnline = ''
function frame(now) {
  requestAnimationFrame(frame)
  try {
    const dt = Math.min(0.2, (now - last) / 1000)
    last = now
    adaptQuality(dt)
    audio.update(game)
    game.chat.step(dt)
    game.housing.step(dt)
    const onlineSig = net.onlineCount() + ':' + net.status
    if (onlineSig !== lastOnline) {
      lastOnline = onlineSig
      $('online').textContent = String(net.onlineCount())
      $('social').classList?.toggle('local', net.status !== 'online')
    }
    const userLabel =
      profiles.current.name === 'Guest'
        ? 'Guest · Sign in'
        : (profiles.isCloud() ? '☁ ' : '') + profiles.current.name
    if (userLabel !== lastUser) {
      lastUser = userLabel
      $('user').textContent = userLabel
    }
    if (game.page === 'events') {
      cam.position.set(3, 3.55, 6.7)
      cam.lookAt(1.6, 2.75, 16)
      cam.updateMatrixWorld()
      r.render(scene, cam, false)
    } else if (game.page === 'wardrobe') {
      elapsed += dt
      portrait.armor = game.player.armor
      portrait.expr = game.player.expr
      portrait.crown = !!game.player.crown
      const groups = [hub, park, playRoot, school, arena, arenaRoot, game.builder.root, game.ghost.mesh.root, remoteRoot],
        before = groups.map((g) => g.visible)
      groups.forEach((g) => (g.visible = false))
      portrait(elapsed)
      r.render(scene, cam, false)
      groups.forEach((g, i) => (g.visible = before[i]))
    } else if (!game.paused) {
      elapsed += dt
      for (let left = dt; left > 0 && !game.paused; left -= 1 / 120)
        game.step(Math.min(left, 1 / 120))
      renderView(game.player, dt, elapsed, game.first, game.blocks)
      updateRemoteAvatars(game, dt, elapsed)
      game.broadcastState()
      controls()
      game.hud(dt)
      r.render(
        scene,
        cam,
        game.player.speed > 0.05 ||
          game.player.action ||
          !game.player.floor ||
          document.pointerLockElement === canvas,
      )
    }
  } catch (err) {
    console.error('Frame error:', err)
  }
}
requestAnimationFrame(frame)
window.addEventListener('beforeunload', (e) => {
  net.disconnect(true)
  if (game.builder.dirty && game.builder.pieces.length) {
    e.preventDefault()
    e.returnValue = ''
  }
})
if (typeof location !== 'undefined') {
  const rawHash = location.hash || ''
  const isAuthCallback = rawHash.includes('access_token=')
  if (isAuthCallback) {
    try {
      history.replaceState(null, '', location.pathname + location.search)
    } catch {}
  }
  profiles
    .restoreCloudSession(isAuthCallback ? rawHash : '')
    .then((cloudProfile) => {
      if (!cloudProfile) return
      if (!game.builder.dirty && !game.builder.pieces.length && cloudProfile.courses[0]?.json) {
        try {
          game.builder.load(cloudProfile.courses[0].json)
        } catch {}
      }
      game.applyActiveProfile()
      $('user').textContent = '☁ ' + cloudProfile.name
      lastUser = '☁ ' + cloudProfile.name
      game.chat.push(
        '',
        '☁ Signed in globally as ' + cloudProfile.name + ' · Cloud sync active!',
        'sys',
      )
      if (isAuthCallback) game.message('☁ Email confirmed · Welcome, ' + cloudProfile.name)
    })
    .catch(() => {})

  const houseCode = isAuthCallback ? '' : decodeHouseHash(rawHash)
  const room = isAuthCallback ? 'plaza' : decodeRoomHash(rawHash) || 'plaza'
  if (houseCode) {
    settings.set('welcomed', true)
    game.housing.visit(houseCode, false)
  } else {
    net.connect(room)
    game.chat.push(
      '',
      'Connected to #' +
        room +
        ' · Press T for chat & commands (/p, /msg, /warp creative, /house create, /visit, /lb, /help)',
      'sys',
    )
    const shared = isAuthCallback ? null : decodeCourseHash(rawHash)
    if (shared) {
      try {
        game.builder.load(shared)
        menu('shared')
      } catch {}
    } else if (!settings.data.welcomed && !isAuthCallback) {
      menu('welcome')
    }
  }
}
