// Zero-dependency Supabase Auth + PostgREST client for Kinetic.
// Uses ONLY the public Supabase publishable key (safe in browser code; RLS protects all rows).

export const SUPABASE_URL = 'https://bexwaqfhvkpdnfryxmzz.supabase.co'
export const SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_tSQu5XCYiCGv8uMAbElxcQ_71q2s-Nn'

const SESSION_KEY = 'kinetic.cloud.session.v1'
const PENDING_KEY = 'kinetic.cloud.pending.v1'

function getStore(custom) {
  if (custom) return custom
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null
  } catch {
    return null
  }
}

function getFetch(custom) {
  if (custom) return custom
  return typeof fetch === 'function' ? fetch.bind(globalThis) : null
}

function cleanUsername(raw) {
  const name = String(raw || '').trim()
  if (!/^[a-zA-Z0-9_-]{2,20}$/.test(name) || name.toLowerCase() === 'guest')
    throw Error(
      'Username must be 2–20 letters, digits, underscores or hyphens (Guest is reserved).',
    )
  return name
}

function cleanEmail(raw) {
  const email = String(raw || '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    throw Error('Enter a valid email address.')
  return email
}

function cleanPassword(raw) {
  const pw = String(raw || '')
  if (pw.length < 6 || pw.length > 128)
    throw Error('Password must be 6–128 characters.')
  return pw
}

function friendlyError(status, body, fallback) {
  const raw =
    body?.msg ||
    body?.error_description ||
    body?.message ||
    body?.error ||
    fallback ||
    'Request failed'
  const low = String(raw).toLowerCase()
  if (low.includes('invalid login credentials'))
    return 'Incorrect email or password.'
  if (low.includes('email not confirmed'))
    return 'Please confirm your email address first (check your inbox), then sign in.'
  if (low.includes('user already registered'))
    return 'An account with this email already exists. Try signing in instead.'
  if (low.includes('profiles_username_lower_uidx') || low.includes('duplicate key'))
    return 'That global username is already taken. Choose another.'
  if (low.includes('rate limit') || status === 429)
    return 'Too many attempts right now. Please wait a minute and try again.'
  return String(raw)
}

function decodeJwtExp(token) {
  try {
    const part = String(token || '').split('.')[1]
    if (!part) return 0
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/')
    const pad = b64 + '='.repeat((4 - (b64.length % 4)) % 4)
    const json =
      typeof atob === 'function'
        ? atob(pad)
        : Buffer.from(pad, 'base64').toString('utf8')
    const payload = JSON.parse(json)
    return Number(payload.exp) || 0
  } catch {
    return 0
  }
}

export function profileToRow(userId, profile) {
  const stats = profile?.stats || {}
  const hunt = profile?.hunt || {}
  return {
    user_id: userId,
    username: cleanUsername(profile?.name),
    outfit: profile?.outfit || {},
    hunt,
    forge: profile?.forge || {},
    stats,
    courses: Array.isArray(profile?.courses) ? profile.courses.slice(0, 20) : [],
    best_summit: Number.isFinite(stats.best) && stats.best > 0 ? stats.best : 0,
    best_roof: Number.isFinite(stats.roof) && stats.roof > 0 ? stats.roof : 0,
    best_score:
      Number.isFinite(stats.score) && stats.score > 0
        ? Math.floor(stats.score)
        : 0,
    highest_wave:
      Number.isFinite(stats.wave) && stats.wave > 0
        ? Math.floor(stats.wave)
        : 0,
    most_kills:
      Number.isFinite(stats.kills) && stats.kills > 0
        ? Math.floor(stats.kills)
        : 0,
    total_eggs:
      Number.isFinite(hunt.total) && hunt.total > 0
        ? Math.floor(hunt.total)
        : 0,
  }
}

export function rowToProfileData(row) {
  if (!row || typeof row !== 'object') return null
  return {
    name: row.username,
    outfit: row.outfit || {},
    hunt: row.hunt || {},
    forge: row.forge || {},
    stats: row.stats || {},
    courses: Array.isArray(row.courses) ? row.courses : [],
  }
}

export class CloudService {
  session = null
  syncState = 'idle' // 'idle' | 'syncing' | 'synced' | 'error'
  lastSyncError = ''
  _syncTimer = null
  _houseTimer = null
  _listeners = new Set()

  constructor({
    url = SUPABASE_URL,
    publishableKey = SUPABASE_PUBLISHABLE_KEY,
    fetchImpl = null,
    storage = null,
  } = {}) {
    this.url = url.replace(/\/+$/, '')
    this.publishableKey = publishableKey
    this._fetch = fetchImpl
    this._storage = storage
    this.loadStoredSession()
  }

  onChange(fn) {
    this._listeners.add(fn)
    return () => this._listeners.delete(fn)
  }

  _emit() {
    for (const fn of this._listeners) {
      try {
        fn(this)
      } catch {}
    }
  }

  isSignedIn() {
    return Boolean(this.session?.access_token && this.session?.user?.id)
  }

  get user() {
    return this.session?.user || null
  }

  loadStoredSession() {
    const store = getStore(this._storage)
    if (!store) return null
    try {
      const raw = JSON.parse(store.getItem(SESSION_KEY) || 'null')
      if (raw?.access_token && raw?.user?.id) {
        this.session = raw
        return raw
      }
    } catch {}
    return null
  }

  _saveSession(data) {
    const store = getStore(this._storage)
    if (!data) {
      this.session = null
      try {
        store?.removeItem(SESSION_KEY)
      } catch {}
      this._emit()
      return null
    }
    const exp =
      Number(data.expires_at) ||
      decodeJwtExp(data.access_token) ||
      Math.floor(Date.now() / 1000) + (Number(data.expires_in) || 3600)
    const user = {
      id: data.user?.id || this.session?.user?.id || '',
      email: data.user?.email || this.session?.user?.email || '',
      username:
        data.user?.user_metadata?.username ||
        this.session?.user?.username ||
        '',
    }
    this.session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || this.session?.refresh_token || '',
      expires_at: exp,
      user,
    }
    try {
      store?.setItem(SESSION_KEY, JSON.stringify(this.session))
    } catch {}
    this._emit()
    return this.session
  }

  _savePending(payload) {
    const store = getStore(this._storage)
    try {
      if (!payload) store?.removeItem(PENDING_KEY)
      else store?.setItem(PENDING_KEY, JSON.stringify(payload))
    } catch {}
  }

  _readPending() {
    const store = getStore(this._storage)
    try {
      return JSON.parse(store?.getItem(PENDING_KEY) || 'null')
    } catch {
      return null
    }
  }

  async _request(path, { method = 'GET', body = null, auth = false, headers = {} } = {}) {
    const fetchFn = getFetch(this._fetch)
    if (!fetchFn) throw Error('Network unavailable in this environment.')
    const reqHeaders = {
      apikey: this.publishableKey,
      Accept: 'application/json',
      ...headers,
    }
    if (auth) {
      const token = await this.getValidAccessToken()
      if (!token) throw Error('Sign in to your global account first.')
      reqHeaders.Authorization = 'Bearer ' + token
    }
    if (body !== null) reqHeaders['Content-Type'] = 'application/json'

    let res
    const controller =
      typeof AbortController === 'function' ? new AbortController() : null
    const timeoutId = controller
      ? setTimeout(() => controller.abort(), 12000)
      : null
    timeoutId?.unref?.()
    try {
      res = await fetchFn(this.url + path, {
        method,
        headers: reqHeaders,
        body: body !== null ? JSON.stringify(body) : undefined,
        signal: controller?.signal,
      })
    } catch (e) {
      throw Error(
        e?.name === 'AbortError'
          ? 'Kinetic Cloud timed out. Please try again.'
          : 'Could not reach Kinetic Cloud. Check your connection.',
      )
    } finally {
      if (timeoutId) clearTimeout(timeoutId)
    }
    const text = await res.text()
    let data = null
    if (text) {
      try {
        data = JSON.parse(text)
      } catch {
        data = { message: text }
      }
    }
    if (!res.ok) {
      const err = Error(friendlyError(res.status, data, res.statusText))
      err.status = res.status
      err.details = data
      throw err
    }
    return data
  }

  async getValidAccessToken() {
    if (!this.session?.access_token) return null
    const now = Math.floor(Date.now() / 1000)
    if (this.session.expires_at && this.session.expires_at - now < 60) {
      if (!this.session.refresh_token) {
        this._saveSession(null)
        return null
      }
      try {
        const refreshed = await this._request(
          '/auth/v1/token?grant_type=refresh_token',
          {
            method: 'POST',
            body: { refresh_token: this.session.refresh_token },
          },
        )
        if (refreshed?.access_token) {
          this._saveSession(refreshed)
          return this.session.access_token
        }
      } catch {
        this._saveSession(null)
        return null
      }
    }
    return this.session.access_token
  }

  async isUsernameAvailable(rawUsername) {
    const name = cleanUsername(rawUsername)
    const escaped = name.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')
    const rows = await this._request(
      '/rest/v1/profiles?select=username&username=ilike.' +
        encodeURIComponent(escaped) +
        '&limit=5',
    )
    if (!Array.isArray(rows)) return true
    return !rows.some(
      (r) => String(r.username || '').toLowerCase() === name.toLowerCase(),
    )
  }

  async signUp({ email, password, username, initialProfile = null, redirectTo = '' }) {
    const cleanEm = cleanEmail(email)
    const cleanPw = cleanPassword(password)
    const cleanName = cleanUsername(username)

    const available = await this.isUsernameAvailable(cleanName)
    if (!available)
      throw Error('That global username is already taken. Choose another.')

    const query = redirectTo
      ? '?redirect_to=' + encodeURIComponent(redirectTo)
      : ''
    const data = await this._request('/auth/v1/signup' + query, {
      method: 'POST',
      body: {
        email: cleanEm,
        password: cleanPw,
        data: { username: cleanName },
      },
    })

    const seedProfile = initialProfile
      ? { ...initialProfile, name: cleanName }
      : { name: cleanName }

    // Case 1: Instant session (mailer_autoconfirm enabled)
    if (data?.access_token && data?.user?.id) {
      this._saveSession(data)
      this._savePending(null)
      const saved = await this.upsertProfile(seedProfile)
      return {
        status: 'signed_in',
        user: this.session.user,
        profile: saved || rowToProfileData(profileToRow(data.user.id, seedProfile)),
      }
    }

    // Case 2: Email verification required before session is active
    this._savePending({
      email: cleanEm,
      username: cleanName,
      profile: seedProfile,
    })
    return {
      status: 'confirm_email',
      email: cleanEm,
      username: cleanName,
    }
  }

  async signIn({ email, password, fallbackProfile = null }) {
    const cleanEm = cleanEmail(email)
    const cleanPw = cleanPassword(password)

    const data = await this._request('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: { email: cleanEm, password: cleanPw },
    })
    if (!data?.access_token || !data?.user?.id)
      throw Error('Sign in did not return a valid session.')

    this._saveSession(data)
    return this._hydrateOrProvisionProfile(fallbackProfile)
  }

  async _hydrateOrProvisionProfile(fallbackProfile = null) {
    const uid = this.session?.user?.id
    if (!uid) return null

    const existing = await this.fetchProfile(uid)
    if (existing) {
      this._savePending(null)
      this.syncState = 'synced'
      this._emit()
      return { user: this.session.user, profile: existing }
    }

    // First sign-in after confirming email: provision the profile row
    const pending = this._readPending()
    const baseName =
      (pending?.email === this.session.user.email && pending?.username) ||
      this.session.user.username ||
      this._fallbackUsername(this.session.user.email, uid)
    const seed =
      pending?.email === this.session.user.email && pending?.profile
        ? { ...pending.profile, name: baseName }
        : { ...(fallbackProfile || {}), name: baseName }

    let created = null
    try {
      created = await this.upsertProfile(seed)
    } catch (e) {
      // If pending username was claimed while waiting for confirmation, append short suffix
      const alt = (baseName.slice(0, 15) + '_' + uid.slice(0, 4)).replace(
        /[^a-zA-Z0-9_-]/g,
        '',
      )
      created = await this.upsertProfile({ ...seed, name: alt })
    }
    this._savePending(null)
    this.syncState = 'synced'
    this._emit()
    return { user: this.session.user, profile: created }
  }

  _fallbackUsername(email, uid) {
    const prefix = String(email || 'runner')
      .split('@')[0]
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 14)
    const clean =
      prefix.length >= 2 && prefix.toLowerCase() !== 'guest'
        ? prefix
        : 'Runner_' + String(uid || '01').slice(0, 4)
    return clean
  }

  async consumeAuthHash(hash) {
    if (!hash || !hash.includes('access_token=')) return null
    const params = new URLSearchParams(String(hash).replace(/^#/, ''))
    const access_token = params.get('access_token')
    const refresh_token = params.get('refresh_token') || ''
    const expires_in = Number(params.get('expires_in')) || 3600
    if (!access_token) return null

    // Verify token & fetch user identity directly from Supabase Auth
    const fetchFn = getFetch(this._fetch)
    if (!fetchFn) return null
    const res = await fetchFn(this.url + '/auth/v1/user', {
      headers: {
        apikey: this.publishableKey,
        Authorization: 'Bearer ' + access_token,
      },
    })
    if (!res.ok) return null
    const user = await res.json()
    if (!user?.id) return null

    this._saveSession({ access_token, refresh_token, expires_in, user })
    return this._hydrateOrProvisionProfile()
  }

  async restoreSession(hash = '') {
    if (hash && hash.includes('access_token=')) {
      try {
        const fromHash = await this.consumeAuthHash(hash)
        if (fromHash) return fromHash
      } catch {}
    }
    if (!this.isSignedIn()) return null
    const token = await this.getValidAccessToken()
    if (!token) return null
    try {
      return await this._hydrateOrProvisionProfile()
    } catch {
      return null
    }
  }

  async signOut() {
    if (this._syncTimer) {
      clearTimeout(this._syncTimer)
      this._syncTimer = null
    }
    if (this._houseTimer) {
      clearTimeout(this._houseTimer)
      this._houseTimer = null
    }
    if (this.session?.access_token) {
      try {
        await this._request('/auth/v1/logout', { method: 'POST', auth: true })
      } catch {}
    }
    this.syncState = 'idle'
    this.lastSyncError = ''
    this._saveSession(null)
  }

  async fetchProfile(userId) {
    const id = userId || this.session?.user?.id
    if (!id) return null
    const rows = await this._request(
      '/rest/v1/profiles?user_id=eq.' + encodeURIComponent(id) + '&select=*&limit=1',
      { auth: this.isSignedIn() },
    )
    if (!Array.isArray(rows) || !rows.length) return null
    return rowToProfileData(rows[0])
  }

  async upsertProfile(profile) {
    if (!this.isSignedIn()) return null
    this.syncState = 'syncing'
    this.lastSyncError = ''
    this._emit()
    try {
      const row = profileToRow(this.session.user.id, profile)
      const rows = await this._request(
        '/rest/v1/profiles?on_conflict=user_id',
        {
          method: 'POST',
          auth: true,
          headers: {
            Prefer: 'resolution=merge-duplicates,return=representation',
          },
          body: row,
        },
      )
      this.syncState = 'synced'
      this._emit()
      return Array.isArray(rows) && rows[0]
        ? rowToProfileData(rows[0])
        : rowToProfileData(row)
    } catch (e) {
      this.syncState = 'error'
      this.lastSyncError = e.message || 'Cloud sync failed'
      this._emit()
      throw e
    }
  }

  scheduleProfileSync(profile, delayMs = 900) {
    if (!this.isSignedIn()) return
    if (this._syncTimer) clearTimeout(this._syncTimer)
    const snapshot = JSON.parse(JSON.stringify(profile))
    this._syncTimer = setTimeout(() => {
      this._syncTimer = null
      this.upsertProfile(snapshot).catch(() => {})
    }, delayMs)
    this._syncTimer.unref?.()
  }

  // === 24/7 PERSISTENT HOUSING ===
  async publishHouse({ code, title, hostName, json, pieces = 0, playable = false, cobuild = false }) {
    if (!this.isSignedIn()) return null
    const cleanCode = String(code || '')
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 12)
    if (cleanCode.length < 3) throw Error('Invalid House code.')
    const row = {
      code: cleanCode,
      owner_id: this.session.user.id,
      host_name: String(hostName || 'Runner').trim().slice(0, 24),
      title: String(title || 'My Kinetic House').trim().slice(0, 36),
      course_json: String(json || '{"version":1,"pieces":[]}'),
      pieces: Math.max(0, Math.min(500, Math.floor(Number(pieces) || 0))),
      playable: Boolean(playable),
      cobuild: Boolean(cobuild),
    }
    const rows = await this._request('/rest/v1/houses?on_conflict=code', {
      method: 'POST',
      auth: true,
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: row,
    })
    return Array.isArray(rows) ? rows[0] || row : row
  }

  scheduleHouseSync(payload, delayMs = 1500) {
    if (!this.isSignedIn()) return
    if (this._houseTimer) clearTimeout(this._houseTimer)
    this._houseTimer = setTimeout(() => {
      this._houseTimer = null
      this.publishHouse(payload).catch(() => {})
    }, delayMs)
    this._houseTimer.unref?.()
  }

  async loadHouse(rawCode) {
    const code = String(rawCode || '')
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 12)
    if (code.length < 3) return null
    const rows = await this._request(
      '/rest/v1/houses?code=eq.' +
        encodeURIComponent(code) +
        '&select=code,owner_id,host_name,title,course_json,pieces,playable,cobuild,updated_at&limit=1',
    )
    if (!Array.isArray(rows) || !rows.length) return null
    const r = rows[0]
    return {
      code: r.code,
      ownerId: r.owner_id,
      hostName: r.host_name,
      title: r.title,
      json: r.course_json,
      pieces: r.pieces || 0,
      playable: Boolean(r.playable),
      cobuild: Boolean(r.cobuild),
      updatedAt: r.updated_at,
      cloud: true,
    }
  }

  async listHouses(limit = 20) {
    const rows = await this._request(
      '/rest/v1/houses?select=code,host_name,title,pieces,playable,cobuild,updated_at&order=updated_at.desc&limit=' +
        Math.max(1, Math.min(50, limit)),
    )
    if (!Array.isArray(rows)) return []
    return rows.map((r) => ({
      code: r.code,
      host: r.host_name,
      title: r.title,
      pieces: r.pieces || 0,
      playable: Boolean(r.playable),
      cobuild: Boolean(r.cobuild),
      updatedAt: r.updated_at,
      players: 0,
      cloud: true,
    }))
  }

  async deleteHouse(rawCode) {
    if (!this.isSignedIn()) return false
    const code = String(rawCode || '')
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 12)
    if (code.length < 3) return false
    await this._request(
      '/rest/v1/houses?code=eq.' +
        encodeURIComponent(code) +
        '&owner_id=eq.' +
        encodeURIComponent(this.session.user.id),
      { method: 'DELETE', auth: true },
    )
    return true
  }

  // === GLOBAL LEADERBOARDS ===
  async getLeaderboard(category = 'score', limit = 10) {
    const lim = Math.max(1, Math.min(25, limit))
    const queryMap = {
      score: 'best_score=gt.0&order=best_score.desc,highest_wave.desc',
      wave: 'highest_wave=gt.0&order=highest_wave.desc,best_score.desc',
      summit: 'best_summit=gt.0&order=best_summit.asc',
      skyline: 'best_roof=gt.0&order=best_roof.asc',
      eggs: 'total_eggs=gt.0&order=total_eggs.desc',
    }
    const filter = queryMap[category] || queryMap.score
    const rows = await this._request(
      '/rest/v1/profiles?select=username,best_score,highest_wave,most_kills,best_summit,best_roof,total_eggs&' +
        filter +
        '&limit=' +
        lim,
    )
    return Array.isArray(rows) ? rows : []
  }
}

export const cloud = new CloudService()
