export const rarities = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary']
export const colors = ['#e2e6ed', '#68f4ae', '#65ceff', '#cb95ff', '#ffc456']
export const parts = ['Helmet', 'Chestplate', 'Boots']
export const gear = {
  Bow: {
    name: 'Gale Shortbow',
    slot: 2,
    cost: 20,
    flow: 30,
    info: 'Composite recurve · Draw to fire or RMB gale fan with aerial crits',
  },
  Spear: {
    name: 'Valkyrie Spear',
    slot: 3,
    cost: 24,
    flow: 25,
    info: 'Winged partisan · 2-hit piercing combo or RMB runic javelin throw',
  },
  Blade: {
    name: 'Blink Blade',
    slot: 4,
    cost: 28,
    flow: 35,
    info: 'Runed gladius · 3-hit combo or RMB 6 m blink surge',
  },
  Skyblade: {
    name: 'Skybreaker Odachi',
    slot: 6,
    cost: 65,
    flow: 35,
    info: 'Double-jump greatsword · 3 air-jumps + gale cleave · RMB sky-launch or meteor slam',
  },
  ZephyrSpurs: {
    name: 'Zephyr Twin-Spurs',
    relic: true,
    cost: 40,
    info: 'Relic · Double side-dash (2 charges) with faster recharge',
  },
  AegisCharm: {
    name: 'Aegis Buckler Seal',
    relic: true,
    cost: 45,
    info: 'Relic · Wider Perfect Parry window, fast cooldown & parry blast',
  },
  Windrunner: { cost: 35, info: 'Longer wall runs, stronger flips and dashes' },
  Vanguard: {
    cost: 45,
    info: 'Heavy protection · Landing rolls stun nearby foes',
  },
  Shadowstalker: {
    cost: 55,
    info: 'Vault, flip or dash for a guaranteed crit within 3 s',
  },
}
export const display = (id) => gear[id]?.name || id
export const costOf = (id, rank) => gear[id].cost * (rank + 1)
export function readForge(data) {
  const f = { levels: {}, weapon: '', armor: '', relic: '' }
  for (const [id, item] of Object.entries(gear)) {
    const n = data?.levels?.[id]
    if (!Number.isInteger(n) || n < 1 || n > 5) continue
    f.levels[id] = n
    const key = item.slot ? 'weapon' : item.relic ? 'relic' : 'armor'
    if (data[key] === id) f[key] = id
  }
  return f
}
export function forge(service, id, buy) {
  if (!Object.hasOwn(gear, id)) return false
  const profile = service.current,
    f = profile.forge,
    n = f.levels[id] || 0,
    item = gear[id],
    key = item.slot ? 'weapon' : item.relic ? 'relic' : 'armor'
  if (buy) {
    const price = costOf(id, n)
    if (n >= 5 || profile.hunt.essence < price) return false
    profile.hunt.essence -= price
    f.levels[id] = n + 1
  } else if (!n) return false
  f[key] = !buy && f[key] === id ? '' : id
  service.update({})
  return true
}
export const fullSet = (armor) =>
  parts.every((k) => armor[k] === armor.Helmet) ? armor.Helmet || '' : ''
export const power = (rank) => 1 + 0.15 * Math.max(0, rank - 1)
export const radius = 6.65
export function variant(type, wave) {
  const [base, elite, title, color, aura] = {
    Stalker: [1, 5, 'Void Stalker', 0xff4160, 0xca83ff],
    Sentinel: [3, 8, 'Arcane Sentinel', 0xd69cff, 0x58fff3],
    Golem: [6, 12, 'Obsidian Brute', 0xff9849, 0xff455d],
  }[type]
  const level = base + wave - 1,
    advanced = level >= elite
  return {
    level,
    advanced,
    title: advanced ? title : type,
    color: advanced ? aura : color,
  }
}
// One timing contract for damage, poses, and recovery.
export function attack(kind, wind, strike, recover) {
  return {
    kind,
    wind,
    strike,
    recover,
    age: 0,
    phase: 'anticipation',
    progress: 0,
  }
}
export function advanceAttack(a, dt) {
  const before = a.phase
  a.age += dt
  const t = a.age - a.wind
  a.phase =
    t < 0
      ? 'anticipation'
      : t < a.strike
        ? 'strike'
        : t < a.strike + a.recover
          ? 'recovery'
          : 'done'
  a.progress =
    a.phase === 'anticipation'
      ? a.age / a.wind
      : a.phase === 'strike'
        ? t / a.strike
        : Math.min(1, (t - a.strike) / a.recover)
  return before === 'anticipation' && a.phase !== 'anticipation'
}
