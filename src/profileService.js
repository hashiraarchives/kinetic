import { readForge } from './rpgLoot.js'
import { newHunt, readHunt } from './hubEvents.js'
import { parseCourse } from './course.js'
import { cloud } from './cloudService.js'
export const defaults = {
  hair: '#2d2132',
  top: '#ff6125',
  pants: '#242637',
  shoes: '#f7f3e7',
  skin: '#ab6341',
  accent: '#61ffdc',
  style: 'Hoodie',
  head: 'Curls',
  tag: true,
}
export const make = (name) => ({
  name,
  outfit: { ...defaults },
  hunt: newHunt(),
  forge: readForge(),
  stats: {
    roof: 0,
    medals: 0,
    best: 0,
    score: 0,
    wave: 0,
    seconds: 0,
    kills: 0,
    arenaWins: 0,
    campaign: { levels: {}, runs: 0 },
  },
  courses: [],
})
export function username(s) {
  const name = s.trim()
  if (!/^[a-zA-Z0-9_-]{2,20}$/.test(name) || name.toLowerCase() === 'guest')
    throw Error(
      'Use 2–20 letters, digits, underscores or hyphens. Guest is reserved.',
    )
  return name
}
async function verify(pin, salt) {
  if (pin.length < 4 || pin.length > 128)
    throw Error('Choose a local PIN or password of 4–128 characters.')
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      iterations: 600000,
      salt: new Uint8Array(salt),
    },
    key,
    256,
  )
  return Array.from(new Uint8Array(bits)).join('.')
}
export function checked(data, name) {
  const profile = make(name)
  profile.hunt = readHunt(data.hunt)
  profile.forge = readForge(data.forge)
  for (const [key, val] of Object.entries(data.outfit || {})) {
    if (
      /^#[a-f\d]{6}$/i.test(val) &&
      typeof val === 'string' &&
      ['hair', 'top', 'pants', 'shoes', 'skin', 'accent'].includes(key)
    )
      profile.outfit[key] = val
    if (
      (key === 'head' && ['Curls', 'Cap', 'Beanie'].includes(val)) ||
      (key === 'style' && ['Hoodie', 'Jacket', 'Cloak'].includes(val)) ||
      (key === 'tag' && typeof val === 'boolean')
    )
      profile.outfit[key] = val
  }
  for (const k of Object.keys(profile.stats)) {
    if (k === 'campaign') continue
    if (Number.isFinite(data.stats?.[k]) && data.stats[k] >= 0)
      profile.stats[k] = data.stats[k]
  }
  const rawCamp = data.stats?.campaign
  if (rawCamp && typeof rawCamp === 'object') {
    const clean = { levels: {}, runs: 0 }
    if (Number.isInteger(rawCamp.runs) && rawCamp.runs >= 0)
      clean.runs = rawCamp.runs
    if (rawCamp.levels && typeof rawCamp.levels === 'object') {
      for (const [id, e] of Object.entries(rawCamp.levels)) {
        if (!/^[a-z0-9_]{2,24}$/.test(id) || !e || typeof e !== 'object') continue
        const medal = ['', 'bronze', 'silver', 'gold', 'ace'].includes(e.medal)
          ? e.medal
          : ''
        const stars =
          Array.isArray(e.stars) && e.stars.length === 3
            ? e.stars.map(Boolean)
            : [false, false, false]
        clean.levels[id] = {
          best: Number.isFinite(e.best) && e.best > 0 ? +e.best.toFixed(2) : 0,
          medal,
          stars,
          flawless: Boolean(e.flawless),
        }
      }
    }
    profile.stats.campaign = clean
  }
  if (!Array.isArray(data.courses) || data.courses.length > 20)
    throw Error('Invalid course collection')
  profile.courses = data.courses.map((c) => {
    if (
      typeof c.title !== 'string' ||
      typeof c.json !== 'string' ||
      c.json.length > 100000
    )
      throw Error('Invalid course')
    parseCourse(c.json)
    return {
      title: c.title.slice(0, 36),
      json: c.json,
      best: Number.isFinite(c.best) && c.best > 0 ? c.best : 0,
    }
  })
  return profile
}
export class ProfileService {
  current = make('Guest')
  mode = 'guest' // 'guest' | 'local' | 'cloud'
  cloudEmail = ''
  cloudUserId = ''
  cloudClient = cloud
  _authEpoch = 0

  constructor(cloudClient = cloud) {
    this.cloudClient = cloudClient
  }

  isCloud() {
    return this.mode === 'cloud' && Boolean(this.cloudClient?.isSignedIn())
  }

  key(name) {
    return 'kinetic.profile.1.' + name.toLowerCase()
  }
  read(name) {
    return JSON.parse(localStorage.getItem(this.key(name)) || 'null')
  }
  guest() {
    this._authEpoch++
    this.auth = null
    this.mode = 'guest'
    this.cloudEmail = ''
    this.cloudUserId = ''
    this.current = make('Guest')
    try {
      const prev = this.read('Guest')
      if (prev) this.current = checked(prev.profile, 'Guest')
      else {
        const old = localStorage.getItem('kinetic.course.v1')
        if (old) {
          parseCourse(old)
          this.current.courses.push({ title: 'My course', json: old })
        }
        this.current.stats.medals = +localStorage.kineticDrills || 0
        this.current.stats.best = +localStorage.kineticBest || 0
      }
    } catch {}
    return this.current
  }
  async login(raw, pin, backup = null) {
    const name = username(raw),
      record = this.read(name)
    if (record && backup)
      throw Error(
        'Import into a new username to preserve the existing profile.',
      )
    const salt =
      record?.auth?.salt ||
      Array.from(crypto.getRandomValues(new Uint8Array(16)))
    const hash = await verify(pin, salt)
    if (record && record.auth && record.auth.hash !== hash)
      throw Error('Incorrect PIN for this local profile.')
    if (backup && backup.version !== 1)
      throw Error('Unsupported profile version.')
    const profile = record
      ? checked(record.profile, record.profile.name)
      : backup
        ? checked(backup.profile, name)
        : make(name)
    const auth = { salt, hash }
    localStorage.setItem(this.key(name), JSON.stringify({ auth, profile }))
    this.current = profile
    this.auth = auth
    this.mode = 'local'
    this.cloudEmail = ''
    this.cloudUserId = ''
    this._authEpoch++
    return profile
  }
  applyCloudProfile(cloudData, user) {
    const cleanName = username(cloudData?.name || user?.username || 'Runner')
    let profile
    try {
      profile = checked(
        {
          outfit: cloudData?.outfit || {},
          hunt: cloudData?.hunt || {},
          forge: cloudData?.forge || {},
          stats: cloudData?.stats || {},
          courses: Array.isArray(cloudData?.courses) ? cloudData.courses : [],
        },
        cleanName,
      )
    } catch {
      // Fallback: salvage everything except malformed courses
      profile = checked(
        {
          outfit: cloudData?.outfit || {},
          hunt: cloudData?.hunt || {},
          forge: cloudData?.forge || {},
          stats: cloudData?.stats || {},
          courses: [],
        },
        cleanName,
      )
    }
    this.current = profile
    this.auth = null
    this.mode = 'cloud'
    this.cloudEmail = user?.email || ''
    this.cloudUserId = user?.id || ''
    try {
      localStorage.setItem(
        'kinetic.profile.cloud.' + this.cloudUserId,
        JSON.stringify({ cloud: true, profile }),
      )
    } catch {}
    return profile
  }
  async signUpGlobal({
    email,
    password,
    username: rawName,
    carryProgress = true,
    redirectTo = '',
  }) {
    const cleanName = username(rawName)
    const initialProfile = carryProgress
      ? { ...JSON.parse(JSON.stringify(this.current)), name: cleanName }
      : make(cleanName)
    const res = await this.cloudClient.signUp({
      email,
      password,
      username: cleanName,
      initialProfile,
      redirectTo,
    })
    if (res.status === 'signed_in' && res.profile) {
      this.applyCloudProfile(res.profile, res.user)
    }
    return res
  }
  async signInGlobal({ email, password }) {
    const res = await this.cloudClient.signIn({
      email,
      password,
      fallbackProfile: this.current,
    })
    if (res?.profile) this.applyCloudProfile(res.profile, res.user)
    return res
  }
  async signOutGlobal() {
    await this.cloudClient.signOut()
    return this.guest()
  }
  async syncNow() {
    if (!this.isCloud()) return false
    await this.cloudClient.upsertProfile(this.current)
    return true
  }
  async restoreCloudSession(hash = '') {
    const epoch = this._authEpoch
    const res = await this.cloudClient.restoreSession(hash)
    if (epoch !== this._authEpoch) return null
    if (res?.profile) {
      return this.applyCloudProfile(res.profile, res.user)
    }
    return null
  }
  save() {
    if (this.mode === 'cloud' && this.cloudUserId) {
      localStorage.setItem(
        'kinetic.profile.cloud.' + this.cloudUserId,
        JSON.stringify({ cloud: true, profile: this.current }),
      )
      if (this.cloudClient?.isSignedIn()) {
        this.cloudClient.scheduleProfileSync(this.current)
      }
      return
    }
    localStorage.setItem(
      this.key(this.current.name),
      JSON.stringify({ auth: this.auth, profile: this.current }),
    )
  }
  update(stats) {
    Object.assign(this.current.stats, stats)
    try {
      this.save()
    } catch {
      this.unsaved = true
    }
  }
  addEssence(amount) {
    const h = this.current.hunt
    if (
      !Number.isSafeInteger(amount) ||
      !Number.isSafeInteger(h.essence + amount) ||
      h.essence + amount < 0
    )
      return false
    h.essence += amount
    this.update({})
    return true
  }
  course(title, json) {
    parseCourse(json)
    const prev = this.current.courses,
      keep = prev.filter((c) => c.title !== title)
    if (keep.length >= 20)
      throw Error('20 courses saved. Choose an existing name to replace.')
    this.current.courses = [
      { title, json, best: prev.find((c) => c.json === json)?.best || 0 },
      ...keep,
    ]
    try {
      this.save()
    } catch (e) {
      this.current.courses = prev
      throw e
    }
  }
  best(time, json) {
    let c = json
      ? this.current.courses.find((c) => c.json === json)
      : this.current.stats
    if (!c) return time
    c.best = Math.min(time, c.best || Infinity)
    this.update({})
    return c.best
  }
  export() {
    return JSON.stringify({ version: 1, profile: this.current })
  }
}
export const profiles = new ProfileService()
profiles.guest()
