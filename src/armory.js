import { gear, display, costOf, forge, colors, rarities } from './rpgLoot.js'
import { profiles } from './profileService.js'
import { playCombatSfx } from './audioService.js'
const marks = {
  Bow: 'M5 3Q21 3 21 19ZM4 20L17 7M10 7H17V14',
  Spear: 'M3 21L16 8M13 5L21 3L19 11L13 5M5 15L9 19',
  Blade: 'M3 21L8 16M4 12L12 20M6 14L15 5L21 3L19 9L10 18',
  Windrunner: 'M12 21L2 11V4L12 9L22 4V11ZM2 10L12 15L22 10',
  Vanguard: 'M12 2L21 6V13L12 22L3 13V6ZM12 3V21M4 10H20',
  Shadowstalker: 'M2 12L6 4L12 2L18 4L22 12L12 22ZM5 12L10 14M19 12L14 14',
}
export function armory({ el, btn, menu, resume, panel }) {
  const { hunt, forge: f } = profiles.current
  const summary = el('div', '')
  summary.className = 'forgeSummary'
  el('b', '◆ ' + hunt.essence + ' Essence', summary)
  el('span', 'Earn Essence from monsters and Mystery Eggs.', summary)
  el('p', 'Equip one weapon and one armor set for your next hunt.')
  const action = (id, buy) => {
    if (forge(profiles, id, buy)) playCombatSfx(buy ? 'loot' : 'hit')
    menu('forge')
  }
  for (const [id, item] of Object.entries(gear)) {
    const rank = f.levels[id] || 0,
      price = costOf(id, rank),
      worn = [f.weapon, f.armor].includes(id)
    const row = el('div', '')
    row.className = 'forgeRow'
    const icon = el('span', '', row)
    icon.className = 'gearIcon'
    icon.style.color = colors[Math.max(0, rank - 1)]
    icon.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.7" aria-hidden="true"><path d="' +
      marks[id] +
      '"/></svg>'
    const desc = el('div', '', row)
    const head = el(
      'b',
      display(id) + (rank ? ' · ' + rarities[rank - 1] : ''),
      desc,
    )
    head.style.color = colors[Math.max(0, rank - 1)]
    el('div', item.info + (item.flow ? ' · ' + item.flow + ' Flow' : ''), desc)
    if (rank)
      btn(worn ? 'Equipped' : 'Equip', () => action(id, false), row, worn)
    if (rank < 5) {
      const buy = el(
        'button',
        (rank ? 'Upgrade' : 'Unlock') + ' · ' + price,
        row,
      )
      buy.disabled = hunt.essence < price
      buy.onclick = () => action(id, true)
    }
  }
  el(
    'p',
    'Each upgrade adds 15% base damage or 3 armor. Purchases auto-equip. Select Equipped to remove.',
  )
  btn('Return to Hub', () => resume(), panel, true)
}
