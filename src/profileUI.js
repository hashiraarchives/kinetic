import { profiles } from './profileService.js'
import { cloud } from './cloudService.js'
import { EXPRESSIONS } from './avatarRenderer.js'

let authTab = 'signin' // 'signin' | 'signup' | 'local'
let lbCategory = 'score' // 'score' | 'wave' | 'summit' | 'skyline' | 'eggs'

function download() {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([profiles.export()], { type: 'application/json' }),
  )
  a.download = 'kinetic-' + profiles.current.name + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function redirectUrl() {
  return typeof location !== 'undefined'
    ? location.origin + location.pathname
    : ''
}

function formatLbValue(cat, row) {
  if (cat === 'summit') return Number(row.best_summit || 0).toFixed(2) + ' s'
  if (cat === 'skyline') return Number(row.best_roof || 0).toFixed(2) + ' s'
  if (cat === 'wave')
    return 'Wave ' + (row.highest_wave || 0) + ' (' + (row.best_score || 0) + ' pts)'
  if (cat === 'eggs') return (row.total_eggs || 0) + ' eggs'
  return (row.best_score || 0) + ' pts · W' + (row.highest_wave || 0)
}

export function profilePanel({
  el,
  btn,
  grid,
  game,
  page,
  menu,
  resume,
  panel,
}) {
  const { name, outfit, stats, courses } = profiles.current
  const error = el('div', '')
  error.className = 'warning'
  const info = el('div', '')
  info.className = 'cloudNote'
  const report = (e) => {
    info.textContent = ''
    error.textContent = e?.message || String(e)
  }
  const showInfo = (msg) => {
    error.textContent = ''
    info.textContent = msg
  }

  // === GLOBAL LEADERBOARDS ===
  if (page === 'leaderboard') {
    el(
      'p',
      'Live global rankings across all signed-in Kinetic players. Sign in globally to post your scores & speedrun PBs!',
    )
    const tabs = el('div', '')
    tabs.className = 'authTabs'
    const cats = [
      ['score', 'Colosseum'],
      ['wave', 'Waves'],
      ['summit', 'Summit'],
      ['skyline', 'Skyline'],
      ['eggs', 'Eggs'],
    ]
    for (const [id, label] of cats) {
      btn(
        label,
        () => {
          lbCategory = id
          menu('leaderboard')
        },
        tabs,
        lbCategory === id,
      )
    }
    const list = el('div', '')
    list.className = 'records lbList'
    el('span', 'Loading global rankings…', list)
    el('strong', '☁', list)

    cloud
      .getLeaderboard(lbCategory, 10)
      .then((rows) => {
        if (game.page !== 'leaderboard') return
        list.replaceChildren()
        if (!rows.length) {
          el('span', 'No global records in this category yet.', list)
          el('strong', 'Be #1!', list)
          return
        }
        rows.forEach((r, idx) => {
          const isMe =
            profiles.isCloud() &&
            String(r.username || '').toLowerCase() === name.toLowerCase()
          const left = el(
            'span',
            '#' + (idx + 1) + '  ' + r.username + (isMe ? ' (You)' : ''),
            list,
          )
          const right = el('strong', formatLbValue(lbCategory, r), list)
          if (isMe) {
            left.className = 'lbMe'
            right.className = 'lbMe'
          }
        })
      })
      .catch((e) => {
        if (game.page !== 'leaderboard') return
        list.replaceChildren()
        report(e)
      })

    const row = grid()
    btn('Refresh', () => menu('leaderboard'), row)
    if (!profiles.isCloud())
      btn(
        '☁ Sign In to Compete',
        () => {
          authTab = 'signup'
          menu('login')
        },
        row,
        true,
      )
    else btn('Player profile', () => menu('profile'), row)
    btn('Resume', () => resume())
    return
  }

  // === WARDROBE ===
  if (page === 'wardrobe') {
    el(
      'p',
      (profiles.isCloud() ? '☁ ' : '') +
        name +
        '   ·   ' +
        stats.score +
        ' pts   ·   Wave ' +
        stats.wave +
        '   ·   ' +
        stats.seconds +
        ' s',
    )
    const fields = grid()
    fields.className += ' fields'
    for (let [key, title, options] of [
      ['head', 'Head', ['Curls', 'Beanie', 'Cap']],
      ['style', 'Outerwear', ['Hoodie', 'Jacket', 'Cloak']],
      ['hair', 'Hair'],
      ['top', 'Top'],
      ['pants', 'Pants'],
      ['shoes', 'Shoes'],
      ['skin', 'Skin'],
      ['accent', 'Trail'],
      ['tag', 'Name tag'],
    ]) {
      const label = el('label', title, fields),
        input = el(options ? 'select' : 'input', '', label)
      if (options) {
        for (let v of options) el('option', v, input)
        input.value = outfit[key]
      } else if (key === 'tag') {
        input.type = 'checkbox'
        input.checked = outfit.tag
      } else {
        input.type = 'color'
        input.value = outfit[key]
      }
      input.oninput = () => {
        outfit[key] = key === 'tag' ? input.checked : input.value
        try {
          profiles.save()
        } catch (e) {
          report(e)
        }
      }
    }
    el('p', 'Preview facial expressions (in-game keys: G H J K L N).')
    const exprRow = grid()
    for (const [id, label, key, icon] of EXPRESSIONS) {
      btn(
        icon + ' ' + label + ' (' + key + ')',
        () => {
          game.setExpression(id)
          menu('wardrobe')
        },
        exprRow,
        (game.player.expr || 'neutral') === id,
      )
    }
    el(
      'p',
      profiles.isCloud()
        ? '☁ Changes sync automatically to your Global Kinetic Account.'
        : 'Changes save on this device. Sign in globally to sync across devices.',
    )
    btn('Done', () => resume(), panel, true)
    btn('Player profile', () => menu('profile'))
    return
  }

  // === PLAYER PROFILE OVERVIEW ===
  if (page === 'profile') {
    const badge = el('div', '')
    badge.className = 'cloudBadge ' + profiles.mode
    if (profiles.isCloud()) {
      const syncText =
        cloud.syncState === 'syncing'
          ? 'Syncing…'
          : cloud.syncState === 'error'
            ? 'Sync retry pending'
            : 'Cloud Synced'
      badge.textContent =
        '☁ Global Account · ' +
        name +
        (profiles.cloudEmail ? ' (' + profiles.cloudEmail + ')' : '') +
        ' · ' +
        syncText
    } else if (profiles.mode === 'local') {
      badge.textContent = '💻 Local Profile · ' + name + ' (This device only)'
    } else {
      badge.textContent =
        '👤 Guest · Sign in globally to sync progress, claim your username & host 24/7 Houses'
    }

    el('p', name + '   /   ' + courses.length + ' courses')
    const list = el('div', '')
    list.className = 'records'
    for (const [label, value] of [
      ['Summit best', stats.best ? stats.best.toFixed(2) + ' s' : '—'],
      ['Skyline best', stats.roof ? stats.roof.toFixed(2) + ' s' : '—'],
      ['Lifetime eggs', profiles.current.hunt.total],
      ['Essence', profiles.current.hunt.essence],
      ['Best score', stats.score],
      ['Highest wave', stats.wave],
      ['Longest hunt', stats.seconds + ' s'],
      ['Most kills', stats.kills],
    ]) {
      el('span', label, list)
      el('strong', value, list)
    }

    const topBtns = grid()
    btn('Wardrobe', () => menu('wardrobe'), topBtns, true)
    btn('🏆 Global Leaderboards', () => menu('leaderboard'), topBtns)

    if (profiles.isCloud()) {
      const cloudRow = grid()
      btn(
        '☁ Sync Now',
        async () => {
          try {
            showInfo('Syncing profile to Kinetic Cloud…')
            await profiles.syncNow()
            menu('profile', '☁ Profile synced to Kinetic Cloud!')
          } catch (e) {
            report(e)
          }
        },
        cloudRow,
      )
      btn(
        'Sign Out',
        async () => {
          if (game.adventure) game.combat.record()
          game.combat.live = false
          await profiles.signOutGlobal()
          game.builder.load(
            profiles.current.courses[0]?.json || '{"version":1,"pieces":[]}',
          )
          game.switch('Hub')
          menu('profile', 'Signed out. Playing as Guest.')
        },
        cloudRow,
      )
    } else {
      btn(
        profiles.mode === 'local'
          ? '☁ Upgrade / Switch to Global Account'
          : '☁ Global Sign In / Create Account',
        () => {
          authTab = profiles.mode === 'local' ? 'signup' : 'signin'
          menu('login')
        },
        panel,
        true,
      )
    }

    const buttons = grid()
    btn('Export JSON', download, buttons)
    btn('Import JSON', () => menu('import'), buttons)
    btn('Resume', () => resume())
    return
  }

  const switchPlayer = (welcomePrefix = 'Welcome, ') => {
    game.builder.load(
      profiles.current.courses[0]?.json || '{"version":1,"pieces":[]}',
    )
    game.switch('Hub')
    resume(false)
    game.message(welcomePrefix + profiles.current.name)
  }

  // === IMPORT LOCAL PROFILE JSON ===
  if (page === 'import') {
    el(
      'p',
      'Choose a profile JSON file, a new local username and a local PIN.',
    )
    const form = el('form', '')
    const file = el('input', '', form)
    file.type = 'file'
    file.accept = '.json'
    file.required = true
    const user = el('input', '', form),
      pin = el('input', '', form)
    user.placeholder = 'Username'
    pin.placeholder = 'Local PIN or password'
    pin.type = 'password'
    user.autocomplete = 'username'
    pin.autocomplete = 'new-password'
    user.required = pin.required = true
    user.maxLength = 20
    pin.maxLength = 128
    const submit = el('button', 'Import profile', form)
    submit.className = 'primary'
    form.onsubmit = async (e) => {
      e.preventDefault()
      if (game.busy) return
      try {
        if (file.files[0].size > 2400000) throw Error('File too large')
        const data = JSON.parse(await file.files[0].text())
        if (!data?.profile) throw Error('Invalid profile file')
        game.busy = true
        panel.inert = true
        submit.textContent = 'Importing…'
        if (game.adventure) game.combat.record()
        await profiles.login(user.value, pin.value, data)
        game.combat.live = false
        switchPlayer()
      } catch (err) {
        report(err)
        submit.textContent = 'Try again'
      } finally {
        game.busy = false
        panel.inert = false
      }
    }
    btn('Cancel', () => menu('profile'))
    return
  }

  // === GLOBAL SIGN IN / CREATE ACCOUNT / LOCAL PIN ===
  const tabs = el('div', '')
  tabs.className = 'authTabs'
  btn(
    '☁ Sign In',
    () => {
      authTab = 'signin'
      menu('login')
    },
    tabs,
    authTab === 'signin',
  )
  btn(
    '☁ Create Account',
    () => {
      authTab = 'signup'
      menu('login')
    },
    tabs,
    authTab === 'signup',
  )
  btn(
    '💻 Local PIN',
    () => {
      authTab = 'local'
      menu('login')
    },
    tabs,
    authTab === 'local',
  )

  const form = el('form', '')

  if (authTab === 'signin') {
    el(
      'p',
      'Sign in to your Global Kinetic Account to sync Wardrobe, Essence, Forge, Speedrun PBs, Courses & 24/7 Housing across devices.',
    )
    const email = el('input', '', form)
    email.type = 'email'
    email.placeholder = 'Email address'
    email.autocomplete = 'email'
    email.required = true

    const pw = el('input', '', form)
    pw.type = 'password'
    pw.placeholder = 'Password (6+ characters)'
    pw.autocomplete = 'current-password'
    pw.required = true
    pw.maxLength = 128

    const submit = el('button', 'Sign In Globally', form)
    submit.className = 'primary'

    form.onsubmit = async (e) => {
      e.preventDefault()
      if (game.busy) return
      try {
        game.busy = true
        panel.inert = true
        submit.textContent = 'Signing in…'
        if (game.adventure) game.combat.record()
        await profiles.signInGlobal({
          email: email.value,
          password: pw.value,
        })
        game.combat.live = false
        game.chat?.push(
          '',
          '☁ Signed in globally as ' + profiles.current.name + '!',
          'sys',
        )
        switchPlayer('☁ Welcome back, ')
      } catch (err) {
        report(err)
        submit.textContent = 'Sign In Globally'
      } finally {
        game.busy = false
        panel.inert = false
      }
    }
  } else if (authTab === 'signup') {
    el(
      'p',
      'Claim a unique global username! Your Wardrobe, Colosseum stats, Courses & Housing codes sync across all devices.',
    )
    const user = el('input', '', form)
    user.placeholder = 'Global Username (2–20 chars)'
    user.autocomplete = 'username'
    user.required = true
    user.maxLength = 20
    if (profiles.mode === 'local' && profiles.current.name !== 'Guest')
      user.value = profiles.current.name

    const email = el('input', '', form)
    email.type = 'email'
    email.placeholder = 'Email address'
    email.autocomplete = 'email'
    email.required = true

    const pw = el('input', '', form)
    pw.type = 'password'
    pw.placeholder = 'Password (min 6 characters)'
    pw.autocomplete = 'new-password'
    pw.required = true
    pw.minLength = 6
    pw.maxLength = 128

    const carryLabel = el('label', '', form)
    carryLabel.className = 'checkRow'
    const carry = el('input', '', carryLabel)
    carry.type = 'checkbox'
    carry.checked = true
    el(
      'span',
      'Carry over my current progress, Essence & courses',
      carryLabel,
    )

    const submit = el('button', 'Create Global Account', form)
    submit.className = 'primary'

    form.onsubmit = async (e) => {
      e.preventDefault()
      if (game.busy) return
      try {
        game.busy = true
        panel.inert = true
        submit.textContent = 'Creating account…'
        if (game.adventure) game.combat.record()
        const res = await profiles.signUpGlobal({
          email: email.value,
          password: pw.value,
          username: user.value,
          carryProgress: carry.checked,
          redirectTo: redirectUrl(),
        })
        if (res.status === 'confirm_email') {
          showInfo(
            'Account created for ' +
              res.username +
              '! Check ' +
              res.email +
              ' for your confirmation link, then return here and Sign In.',
          )
          submit.textContent = 'Check your email'
          return
        }
        game.combat.live = false
        game.chat?.push(
          '',
          '☁ Global account created! Welcome, ' + profiles.current.name + '!',
          'sys',
        )
        switchPlayer('☁ Welcome, ')
      } catch (err) {
        report(err)
        submit.textContent = 'Create Global Account'
      } finally {
        game.busy = false
        panel.inert = false
      }
    }
  } else {
    el(
      'p',
      'Offline local profile saved only on this browser. Enter a username and PIN (4+ characters).',
    )
    const user = el('input', '', form),
      pin = el('input', '', form)
    user.placeholder = 'Local Username'
    pin.placeholder = 'Local PIN or password (4+ chars)'
    pin.type = 'password'
    user.autocomplete = 'username'
    pin.autocomplete = 'current-password'
    user.required = pin.required = true
    user.maxLength = 20
    pin.maxLength = 128
    const submit = el('button', 'Open / Create Local Profile', form)
    submit.className = 'primary'
    form.onsubmit = async (e) => {
      e.preventDefault()
      if (game.busy) return
      try {
        game.busy = true
        panel.inert = true
        submit.textContent = 'Opening…'
        if (game.adventure) game.combat.record()
        await profiles.login(user.value, pin.value)
        game.combat.live = false
        switchPlayer()
      } catch (err) {
        report(err)
        submit.textContent = 'Try again'
      } finally {
        game.busy = false
        panel.inert = false
      }
    }
  }

  const bottom = grid()
  btn(
    'Play as Guest',
    async () => {
      if (game.adventure) game.combat.record()
      game.combat.live = false
      if (profiles.isCloud()) await profiles.signOutGlobal()
      else profiles.guest()
      switchPlayer()
    },
    bottom,
  )
  btn('Cancel', () => menu('profile'), bottom)
}
