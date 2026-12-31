import { profiles } from './profileService.js'
import { cloud } from './cloudService.js'
import { EXPRESSIONS } from './avatarRenderer.js'
import { campaignSummary } from './playLevels.js'

let authTab = 'signin' // 'signin' | 'signup' | 'local'
let lbCategory = 'score' // 'score' | 'wave' | 'summit' | 'skyline' | 'eggs'
let authState = null // null | { kind: 'signed_in' | 'created' | 'confirm_email' | 'local', name, email }
let rememberedEmail = ''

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

function makePasswordField(el, parent, placeholder, autocomplete, minLength = 6) {
  const wrap = el('div', '', parent)
  wrap.className = 'pwWrap'
  const input = el('input', '', wrap)
  input.type = 'password'
  input.placeholder = placeholder
  input.autocomplete = autocomplete
  input.required = true
  input.maxLength = 128
  if (minLength) input.minLength = minLength
  const toggle = el('button', 'Show', wrap)
  toggle.type = 'button'
  toggle.className = 'pwToggle'
  toggle.onclick = () => {
    const showing = input.type === 'text'
    input.type = showing ? 'password' : 'text'
    toggle.textContent = showing ? 'Show' : 'Hide'
    input.focus?.()
  }
  return input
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
          authState = null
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
    const campSum = campaignSummary(profiles.current)
    el(
      'p',
      campSum.hasCrown
        ? '👑 Champion Crown & Aura equipped! (14★ Play Campaign reward)'
        : 'Collect ' +
            (14 - campSum.totalStars) +
            ' more Play Star Shards (' +
            campSum.totalStars +
            '/14 ★) to unlock the wearable 3D Champion Crown!',
    )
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
    authState = null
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
    const campSum = campaignSummary(profiles.current)
    for (const [label, value] of [
      ['Play Stars', campSum.totalStars + ' / ' + campSum.maxStars + ' ★'],
      ['Play Campaign', campSum.cleared + ' / ' + campSum.totalLevels + ' cleared (' + campSum.golds + ' Gold+)'],
      ['Summit best', stats.best ? stats.best.toFixed(2) + ' s' : '—'],
      ['Skyline best', stats.roof ? stats.roof.toFixed(2) + ' s' : '—'],
      ['Lifetime eggs', profiles.current.hunt.total],
      ['Essence', profiles.current.hunt.essence],
      ['Best score', stats.score],
      ['Highest wave', stats.wave],
      ['Longest hunt', stats.seconds + ' s'],
      ['Most kills', stats.kills],
      ['PVP Arena wins', stats.arenaWins || 0],
    ]) {
      el('span', label, list)
      el('strong', value, list)
    }

    const topBtns = grid()
    btn('Wardrobe', () => menu('wardrobe'), topBtns, true)
    btn('🏆 Global Leaderboards', () => menu('leaderboard'), topBtns)

    if (profiles.isCloud()) {
      const cloudRow = grid()
      const syncBtn = el('button', '☁ Sync Now', cloudRow)
      syncBtn.onclick = async () => {
        if (game.busy) return
        try {
          game.busy = true
          syncBtn.textContent = '⏳ Syncing…'
          syncBtn.disabled = true
          showInfo('Syncing profile to Kinetic Cloud…')
          await profiles.syncNow()
          menu('profile', '✓ Profile synced to Kinetic Cloud!')
        } catch (e) {
          report(e)
          syncBtn.textContent = '☁ Sync Now'
          syncBtn.disabled = false
        } finally {
          game.busy = false
        }
      }
      const outBtn = el('button', 'Sign Out', cloudRow)
      outBtn.onclick = async () => {
        if (game.busy) return
        game.busy = true
        outBtn.textContent = 'Signing out…'
        outBtn.disabled = true
        try {
          if (game.adventure) game.combat.record()
          game.combat.live = false
          await profiles.signOutGlobal()
          game.builder.load(
            profiles.current.courses[0]?.json || '{"version":1,"pieces":[]}',
          )
          game.switch('Hub')
          menu('profile', 'Signed out cleanly. Now playing as Guest.')
        } finally {
          game.busy = false
        }
      }
    } else {
      btn(
        profiles.mode === 'local'
          ? '☁ Upgrade / Switch to Global Account'
          : '☁ Global Sign In / Create Account',
        () => {
          authState = null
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
    const user = el('input', '', form)
    user.placeholder = 'Username'
    user.autocomplete = 'username'
    user.required = true
    user.maxLength = 20
    const pin = makePasswordField(
      el,
      form,
      'Local PIN or password (4+ chars)',
      'new-password',
      4,
    )
    const statusBox = el('div', '', form)
    statusBox.className = 'authStatus'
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
        submit.disabled = true
        submit.textContent = '⏳ Importing…'
        statusBox.className = 'authStatus loading'
        statusBox.textContent = 'Importing profile & deriving local key…'
        if (game.adventure) game.combat.record()
        await profiles.login(user.value, pin.value, data)
        game.combat.live = false
        authState = {
          kind: 'local',
          name: profiles.current.name,
          email: '',
        }
        menu('login')
      } catch (err) {
        statusBox.className = 'authStatus err'
        statusBox.textContent = '⚠ ' + (err?.message || String(err))
        submit.textContent = 'Import profile'
        submit.disabled = false
      } finally {
        game.busy = false
      }
    }
    btn('Cancel', () => menu('profile'))
    return
  }

  // === POST-AUTH IN-POPUP CONFIRMATION / EMAIL CHECK SCREEN ===
  if (authState) {
    const st = authState
    const card = el('div', '')
    card.className =
      'authCard ' + (st.kind === 'confirm_email' ? 'warn' : 'ok')

    if (st.kind === 'confirm_email') {
      el('strong', '✉ Check Your Email to Finish Setup', card)
      el(
        'p',
        'Account reserved for ' +
          st.name +
          ' (' +
          st.email +
          '). Open the confirmation email from Kinetic, click the link, or sign in right below once confirmed.',
        card,
      )
      btn(
        'I Confirmed — Sign In Now →',
        () => {
          rememberedEmail = st.email
          authState = null
          authTab = 'signin'
          menu('login')
        },
        panel,
        true,
      )
      btn('Back to Create Account', () => {
        authState = null
        authTab = 'signup'
        menu('login')
      })
      btn('Continue as Guest for now', () => {
        authState = null
        resume()
      })
      return
    }

    const isCloud = st.kind === 'signed_in' || st.kind === 'created'
    el(
      'strong',
      st.kind === 'created'
        ? '✓ Global Account Created!'
        : st.kind === 'signed_in'
          ? '✓ Signed In Globally!'
          : '✓ Local Profile Ready!',
      card,
    )
    el(
      'p',
      (isCloud ? '☁ ' : '💻 ') +
        st.name +
        (st.email ? '  ·  ' + st.email : '') +
        (isCloud
          ? ' — Wardrobe, Stats, Courses, 24/7 Housing & Global Leaderboards are synced!'
          : ' — Saved on this device.'),
      card,
    )
    btn(
      'Start Playing →',
      () => {
        authState = null
        switchPlayer(isCloud ? '☁ Welcome, ' : 'Welcome, ')
      },
      panel,
      true,
    )
    const actions = grid()
    btn(
      'Wardrobe',
      () => {
        authState = null
        game.builder.load(
          profiles.current.courses[0]?.json || '{"version":1,"pieces":[]}',
        )
        menu('wardrobe')
      },
      actions,
    )
    btn(
      'Player Profile',
      () => {
        authState = null
        game.builder.load(
          profiles.current.courses[0]?.json || '{"version":1,"pieces":[]}',
        )
        menu('profile')
      },
      actions,
    )
    return
  }

  // === GLOBAL SIGN IN / CREATE ACCOUNT / LOCAL PIN ===
  const tabs = el('div', '')
  tabs.className = 'authTabs'
  const tabDefs = [
    ['signin', '☁ Sign In'],
    ['signup', '✨ Create Account'],
    ['local', '💻 Local PIN'],
  ]
  for (const [id, label] of tabDefs) {
    const b = el('button', label, tabs)
    b.type = 'button'
    b.className = authTab === id ? 'primary tabOn' : ''
    b.onclick = () => {
      if (game.busy || authTab === id) return
      authTab = id
      menu('login')
    }
  }

  const form = el('form', '')
  form.className = 'authForm'
  const statusBox = el('div', '')
  statusBox.className = 'authStatus'

  const setStatus = (kind, msg, action = null) => {
    statusBox.className = 'authStatus' + (kind ? ' ' + kind : '')
    statusBox.replaceChildren()
    if (!msg) return
    const span = el('span', msg, statusBox)
    span.className = 'authStatusText'
    if (action) {
      const ab = el('button', action.label, statusBox)
      ab.type = 'button'
      ab.className = 'authInlineBtn'
      ab.onclick = action.fn
    }
  }

  let focusTarget = null

  if (authTab === 'signin') {
    el(
      'p',
      'Sign in with your global Kinetic account to load your Wardrobe, Essence, Forge, Speedrun PBs, Courses & 24/7 Houses.',
      form,
    )
    const emailLabel = el('label', 'Email', form)
    emailLabel.className = 'fieldLabel'
    const email = el('input', '', emailLabel)
    email.type = 'email'
    email.placeholder = 'you@example.com'
    email.autocomplete = 'email'
    email.required = true
    if (rememberedEmail) email.value = rememberedEmail
    focusTarget = email

    const pwLabel = el('label', 'Password', form)
    pwLabel.className = 'fieldLabel'
    const pw = makePasswordField(
      el,
      pwLabel,
      'Your password (6+ characters)',
      'current-password',
      6,
    )

    form.append(statusBox)
    const submit = el('button', 'Sign In Globally', form)
    submit.className = 'primary authSubmit'

    const switchRow = el('div', '', form)
    switchRow.className = 'authSwitchHint'
    el('span', 'New to Kinetic? ', switchRow)
    const toSignup = el('button', 'Create a free global account →', switchRow)
    toSignup.type = 'button'
    toSignup.className = 'linkBtn'
    toSignup.onclick = () => {
      rememberedEmail = email.value.trim()
      authTab = 'signup'
      menu('login')
    }

    form.onsubmit = async (e) => {
      e.preventDefault()
      if (game.busy) return
      const cleanEm = email.value.trim()
      rememberedEmail = cleanEm
      try {
        game.busy = true
        submit.disabled = true
        submit.textContent = '⏳ Signing In…'
        setStatus('loading', 'Connecting to Kinetic Cloud & loading profile…')
        if (game.adventure) game.combat.record()
        await profiles.signInGlobal({
          email: cleanEm,
          password: pw.value,
        })
        game.combat.live = false
        game.chat?.push(
          '',
          '☁ Signed in globally as ' + profiles.current.name + '!',
          'sys',
        )
        authState = {
          kind: 'signed_in',
          name: profiles.current.name,
          email: profiles.cloudEmail || cleanEm,
        }
        menu('login')
      } catch (err) {
        const msg = err?.message || String(err)
        const action = msg.toLowerCase().includes('incorrect')
          ? {
              label: 'Create Account instead',
              fn: () => {
                authTab = 'signup'
                menu('login')
              },
            }
          : null
        setStatus('err', '⚠ ' + msg, action)
        submit.textContent = 'Sign In Globally'
        submit.disabled = false
      } finally {
        game.busy = false
      }
    }
  } else if (authTab === 'signup') {
    el(
      'p',
      'Claim a globally unique username and sync everything across devices.',
      form,
    )
    const userLabel = el('label', 'Global Username', form)
    userLabel.className = 'fieldLabel'
    const user = el('input', '', userLabel)
    user.placeholder = 'e.g. SkyRunner_01 (2–20 chars)'
    user.autocomplete = 'username'
    user.required = true
    user.maxLength = 20
    if (profiles.mode === 'local' && profiles.current.name !== 'Guest')
      user.value = profiles.current.name
    focusTarget = user

    const userHint = el('div', 'Letters, digits, _ or - (2–20 chars)', form)
    userHint.className = 'fieldHint'
    let checkTimer = null
    let checkSeq = 0
    user.oninput = () => {
      if (checkTimer) clearTimeout(checkTimer)
      const val = user.value.trim()
      if (!val) {
        userHint.className = 'fieldHint'
        userHint.textContent = 'Letters, digits, _ or - (2–20 chars)'
        return
      }
      if (!/^[a-zA-Z0-9_-]{2,20}$/.test(val) || val.toLowerCase() === 'guest') {
        userHint.className = 'fieldHint bad'
        userHint.textContent = '✗ Use 2–20 letters, digits, _ or - (Guest is reserved)'
        return
      }
      if (typeof location === 'undefined') {
        userHint.className = 'fieldHint good'
        userHint.textContent = '✓ Valid username'
        return
      }
      const seq = ++checkSeq
      userHint.className = 'fieldHint'
      userHint.textContent = 'Checking availability…'
      checkTimer = setTimeout(() => {
        cloud
          .isUsernameAvailable(val)
          .then((avail) => {
            if (seq !== checkSeq || game.page !== 'login') return
            userHint.className = avail ? 'fieldHint good' : 'fieldHint bad'
            userHint.textContent = avail
              ? '✓ "' + val + '" is available!'
              : '✗ "' + val + '" is already taken'
          })
          .catch(() => {
            if (seq !== checkSeq) return
            userHint.className = 'fieldHint'
            userHint.textContent = 'Letters, digits, _ or - (2–20 chars)'
          })
      }, 360)
    }

    const emailLabel = el('label', 'Email', form)
    emailLabel.className = 'fieldLabel'
    const email = el('input', '', emailLabel)
    email.type = 'email'
    email.placeholder = 'you@example.com'
    email.autocomplete = 'email'
    email.required = true
    if (rememberedEmail) email.value = rememberedEmail

    const pwLabel = el('label', 'Password', form)
    pwLabel.className = 'fieldLabel'
    const pw = makePasswordField(
      el,
      pwLabel,
      'Create a password (min 6 characters)',
      'new-password',
      6,
    )
    const pwHint = el('div', 'At least 6 characters', form)
    pwHint.className = 'fieldHint'
    pw.oninput = () => {
      const len = pw.value.length
      if (!len) {
        pwHint.className = 'fieldHint'
        pwHint.textContent = 'At least 6 characters'
      } else if (len < 6) {
        pwHint.className = 'fieldHint bad'
        pwHint.textContent = 'Need ' + (6 - len) + ' more character' + (6 - len === 1 ? '' : 's')
      } else {
        pwHint.className = 'fieldHint good'
        pwHint.textContent = '✓ Password ready'
      }
    }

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

    form.append(statusBox)
    const submit = el('button', 'Create Global Account', form)
    submit.className = 'primary authSubmit'

    const switchRow = el('div', '', form)
    switchRow.className = 'authSwitchHint'
    el('span', 'Already have an account? ', switchRow)
    const toSignin = el('button', 'Sign In instead →', switchRow)
    toSignin.type = 'button'
    toSignin.className = 'linkBtn'
    toSignin.onclick = () => {
      rememberedEmail = email.value.trim()
      authTab = 'signin'
      menu('login')
    }

    form.onsubmit = async (e) => {
      e.preventDefault()
      if (game.busy) return
      const cleanEm = email.value.trim()
      rememberedEmail = cleanEm
      try {
        game.busy = true
        submit.disabled = true
        submit.textContent = '⏳ Creating Account…'
        setStatus('loading', 'Checking username & registering your global account…')
        if (game.adventure) game.combat.record()
        const res = await profiles.signUpGlobal({
          email: cleanEm,
          password: pw.value,
          username: user.value,
          carryProgress: carry.checked,
          redirectTo: redirectUrl(),
        })
        if (res.status === 'confirm_email') {
          authState = {
            kind: 'confirm_email',
            name: res.username,
            email: res.email,
          }
          menu('login')
          return
        }
        game.combat.live = false
        game.chat?.push(
          '',
          '☁ Global account created! Welcome, ' + profiles.current.name + '!',
          'sys',
        )
        authState = {
          kind: 'created',
          name: profiles.current.name,
          email: profiles.cloudEmail || cleanEm,
        }
        menu('login')
      } catch (err) {
        const msg = err?.message || String(err)
        const action = msg.toLowerCase().includes('already exists')
          ? {
              label: 'Switch to Sign In →',
              fn: () => {
                authTab = 'signin'
                menu('login')
              },
            }
          : null
        setStatus('err', '⚠ ' + msg, action)
        submit.textContent = 'Create Global Account'
        submit.disabled = false
      } finally {
        game.busy = false
      }
    }
  } else {
    el(
      'p',
      'Offline local profile saved only on this browser. Enter any username and a 4+ character PIN.',
      form,
    )
    const userLabel = el('label', 'Local Username', form)
    userLabel.className = 'fieldLabel'
    const user = el('input', '', userLabel)
    user.placeholder = 'Local Username (2–20 chars)'
    user.autocomplete = 'username'
    user.required = true
    user.maxLength = 20
    focusTarget = user

    const pinLabel = el('label', 'Local PIN or Password', form)
    pinLabel.className = 'fieldLabel'
    const pin = makePasswordField(
      el,
      pinLabel,
      '4+ characters',
      'current-password',
      4,
    )

    form.append(statusBox)
    const submit = el('button', 'Open / Create Local Profile', form)
    submit.className = 'primary authSubmit'
    form.onsubmit = async (e) => {
      e.preventDefault()
      if (game.busy) return
      try {
        game.busy = true
        submit.disabled = true
        submit.textContent = '⏳ Opening Profile…'
        setStatus('loading', 'Unlocking local device profile…')
        if (game.adventure) game.combat.record()
        await profiles.login(user.value, pin.value)
        game.combat.live = false
        authState = {
          kind: 'local',
          name: profiles.current.name,
          email: '',
        }
        menu('login')
      } catch (err) {
        setStatus('err', '⚠ ' + (err?.message || String(err)))
        submit.textContent = 'Open / Create Local Profile'
        submit.disabled = false
      } finally {
        game.busy = false
      }
    }
  }

  const bottom = grid()
  btn(
    'Play as Guest',
    async () => {
      if (game.busy) return
      if (game.adventure) game.combat.record()
      game.combat.live = false
      if (profiles.isCloud()) await profiles.signOutGlobal()
      else profiles.guest()
      switchPlayer()
    },
    bottom,
  )
  btn('Back to Profile', () => menu('profile'), bottom)

  if (focusTarget && typeof location !== 'undefined') {
    setTimeout(() => focusTarget.focus?.(), 0)
  }
}
