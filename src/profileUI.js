import { profiles } from './profileService.js'
import { EXPRESSIONS } from './avatarRenderer.js'
function download() {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([profiles.export()], { type: 'application/json' }),
  )
  a.download = 'kinetic-' + profiles.current.name + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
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
  const report = (e) => (error.textContent = e.message)
  if (page === 'wardrobe') {
    el(
      'p',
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
    el('p', 'Changes save on this device.')
    btn('Done', () => resume(), panel, true)
    btn('Player profile', () => menu('profile'))
    return
  }
  if (page === 'profile') {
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
    btn('Wardrobe', () => menu('wardrobe'), panel, true)
    btn('Sign in or switch player', () => menu('login'))
    const buttons = grid()
    btn('Export profile', download, buttons)
    btn('Import profile', () => menu('import'), buttons)
    btn('Resume', () => resume())
    return
  }
  el(
    'p',
    page === 'import'
      ? 'Choose a profile JSON file, a new username and a new PIN.'
      : 'Enter a username and PIN to open or create a profile on this device.',
  )
  const form = el('form', '')
  let file
  if (page === 'import') {
    file = el('input', '', form)
    file.type = 'file'
    file.accept = '.json'
    file.required = true
  }
  const user = el('input', '', form),
    pin = el('input', '', form)
  user.placeholder = 'Username'
  pin.placeholder = 'Local PIN or password'
  pin.type = 'password'
  user.autocomplete = 'username'
  pin.autocomplete = 'current-password'
  user.required = pin.required = true
  user.maxLength = 20
  pin.maxLength = 128
  const submit = el(
    'button',
    page === 'import' ? 'Import profile' : 'Sign in / Create',
    form,
  )
  submit.className = 'primary'
  el(
    'p',
    'Local only. Use a unique PIN. Switching returns to the Hub and discards unsaved edits.',
  )
  const switchPlayer = () => {
    game.builder.load(
      profiles.current.courses[0]?.json || '{"version":1,"pieces":[]}',
    )
    game.switch('Hub')
    resume(false)
    game.message('Welcome, ' + profiles.current.name)
  }
  form.onsubmit = async (e) => {
    e.preventDefault()
    if (game.busy) return
    try {
      let data = null
      if (file) {
        if (file.files[0].size > 2400000) throw Error('File too large')
        data = JSON.parse(await file.files[0].text())
        if (!data?.profile) throw Error('Invalid profile file')
      }
      game.busy = true
      panel.inert = true
      submit.textContent = 'Opening…'
      if (game.adventure) game.combat.record()
      await profiles.login(user.value, pin.value, data)
      game.combat.live = false
      switchPlayer()
    } catch (e) {
      report(e)
      submit.textContent = 'Try again'
    } finally {
      game.busy = false
      panel.inert = false
    }
  }
  if (!file)
    btn('Play as Guest', () => {
      if (game.adventure) game.combat.record()
      game.combat.live = false
      profiles.guest()
      switchPlayer()
    })
  btn('Cancel', () => menu('profile'))
}
