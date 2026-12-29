import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  CloudService,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
  profileToRow,
} from '../src/cloudService.js'
import { ProfileService } from '../src/profileService.js'

function makeStorage() {
  const map = new Map()
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    _map: map,
  }
}

function makeFakeSupabase({ autoConfirm = true } = {}) {
  const users = new Map() // email -> { id, email, password, metadata, confirmed }
  const profiles = new Map() // user_id -> row
  const houses = new Map() // code -> row
  const calls = []
  let seq = 1

  const jsonRes = (status, body) => ({
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? 'OK' : 'ERR',
    text: async () => (body === null ? '' : JSON.stringify(body)),
    json: async () => body,
  })

  const fetchImpl = async (url, init = {}) => {
    const method = (init.method || 'GET').toUpperCase()
    const headers = init.headers || {}
    const body = init.body ? JSON.parse(init.body) : null
    calls.push({ url, method, headers, body })

    // Verify publishable key is ALWAYS in apikey and NEVER misused in Authorization
    assert.equal(headers.apikey, SUPABASE_PUBLISHABLE_KEY)
    if (headers.Authorization) {
      assert(
        !headers.Authorization.includes('sb_publishable_'),
        'Publishable key must never be sent in Authorization header',
      )
    }

    const u = new URL(url)
    const path = u.pathname

    // POST /auth/v1/signup
    if (method === 'POST' && path === '/auth/v1/signup') {
      if (users.has(body.email))
        return jsonRes(422, { msg: 'User already registered' })
      const user = {
        id: '00000000-0000-4000-8000-' + String(seq++).padStart(12, '0'),
        email: body.email,
        password: body.password,
        user_metadata: body.data || {},
        confirmed: autoConfirm,
      }
      users.set(body.email, user)
      if (!autoConfirm) {
        return jsonRes(200, {
          user: { id: user.id, email: user.email, user_metadata: user.user_metadata },
        })
      }
      return jsonRes(200, {
        access_token: 'jwt_for_' + user.id,
        refresh_token: 'ref_for_' + user.id,
        expires_in: 3600,
        user: { id: user.id, email: user.email, user_metadata: user.user_metadata },
      })
    }

    // POST /auth/v1/token
    if (method === 'POST' && path === '/auth/v1/token') {
      const grant = u.searchParams.get('grant_type')
      if (grant === 'password') {
        const user = users.get(body.email)
        if (!user || user.password !== body.password)
          return jsonRes(400, { error_description: 'Invalid login credentials' })
        if (!user.confirmed)
          return jsonRes(400, { error_description: 'Email not confirmed' })
        return jsonRes(200, {
          access_token: 'jwt_for_' + user.id,
          refresh_token: 'ref_for_' + user.id,
          expires_in: 3600,
          user: { id: user.id, email: user.email, user_metadata: user.user_metadata },
        })
      }
      if (grant === 'refresh_token') {
        const uid = String(body.refresh_token || '').replace(/^ref_for_/, '')
        const user = Array.from(users.values()).find((x) => x.id === uid)
        if (!user) return jsonRes(400, { error_description: 'Invalid refresh token' })
        return jsonRes(200, {
          access_token: 'jwt_refreshed_' + user.id,
          refresh_token: 'ref_for_' + user.id,
          expires_in: 3600,
          user: { id: user.id, email: user.email, user_metadata: user.user_metadata },
        })
      }
    }

    // GET /auth/v1/user
    if (method === 'GET' && path === '/auth/v1/user') {
      const token = String(headers.Authorization || '').replace(/^Bearer /, '')
      const uid = token.replace(/^jwt_(?:refreshed_)?for_/, '').replace(/^jwt_refreshed_/, '')
      const user = Array.from(users.values()).find((x) => x.id === uid)
      if (!user) return jsonRes(401, { msg: 'Invalid JWT' })
      return jsonRes(200, {
        id: user.id,
        email: user.email,
        user_metadata: user.user_metadata,
      })
    }

    // POST /auth/v1/logout
    if (method === 'POST' && path === '/auth/v1/logout') {
      return jsonRes(204, null)
    }

    // /rest/v1/profiles
    if (path === '/rest/v1/profiles') {
      if (method === 'GET') {
        let rows = Array.from(profiles.values())
        const uidFilter = u.searchParams.get('user_id')
        if (uidFilter?.startsWith('eq.')) {
          const target = uidFilter.slice(3)
          rows = rows.filter((r) => r.user_id === target)
        }
        const ilike = u.searchParams.get('username')
        if (ilike?.startsWith('ilike.')) {
          const needle = ilike.slice(6).replace(/\\_/g, '_').toLowerCase()
          rows = rows.filter((r) => r.username.toLowerCase() === needle)
        }
        if (u.searchParams.get('best_score') === 'gt.0') {
          rows = rows
            .filter((r) => r.best_score > 0)
            .sort((a, b) => b.best_score - a.best_score)
        }
        if (u.searchParams.get('best_summit') === 'gt.0') {
          rows = rows
            .filter((r) => r.best_summit > 0)
            .sort((a, b) => a.best_summit - b.best_summit)
        }
        return jsonRes(200, rows)
      }
      if (method === 'POST') {
        if (!headers.Authorization?.startsWith('Bearer jwt_'))
          return jsonRes(401, { message: 'Unauthorized' })
        // Enforce case-insensitive unique username constraint
        for (const [k, existing] of profiles) {
          if (
            k !== body.user_id &&
            existing.username.toLowerCase() === body.username.toLowerCase()
          ) {
            return jsonRes(409, { message: 'duplicate key profiles_username_lower_uidx' })
          }
        }
        profiles.set(body.user_id, { ...body, updated_at: new Date().toISOString() })
        return jsonRes(201, [profiles.get(body.user_id)])
      }
    }

    // /rest/v1/houses
    if (path === '/rest/v1/houses') {
      if (method === 'GET') {
        let rows = Array.from(houses.values())
        const codeFilter = u.searchParams.get('code')
        if (codeFilter?.startsWith('eq.')) {
          rows = rows.filter((r) => r.code === codeFilter.slice(3))
        }
        return jsonRes(200, rows)
      }
      if (method === 'POST') {
        if (!headers.Authorization?.startsWith('Bearer jwt_'))
          return jsonRes(401, { message: 'Unauthorized' })
        houses.set(body.code, { ...body, updated_at: new Date().toISOString() })
        return jsonRes(201, [houses.get(body.code)])
      }
      if (method === 'DELETE') {
        const codeFilter = u.searchParams.get('code')
        if (codeFilter?.startsWith('eq.')) houses.delete(codeFilter.slice(3))
        return jsonRes(204, null)
      }
    }

    return jsonRes(404, { message: 'Not found: ' + path })
  }

  return { fetchImpl, users, profiles, houses, calls }
}

test('CloudService uses publishable key safely, syncs global accounts, persistent Housing, and leaderboards', async () => {
  const storage = makeStorage()
  globalThis.localStorage = storage
  const mock = makeFakeSupabase({ autoConfirm: true })
  const client = new CloudService({
    url: SUPABASE_URL,
    publishableKey: SUPABASE_PUBLISHABLE_KEY,
    fetchImpl: mock.fetchImpl,
    storage,
  })
  const ps = new ProfileService(client)
  ps.guest()
  ps.current.outfit.top = '#22ddaa'
  ps.current.stats.score = 1850
  ps.current.stats.wave = 7
  ps.current.stats.best = 42.15
  ps.course('Skyline_Test', '{"version":1,"pieces":[[9,0,0,-2,0],[9,0,0,-10,0]]}')

  // 1. Global Sign Up carrying over Guest progress
  const res = await ps.signUpGlobal({
    email: 'gladiator@example.com',
    password: 'strongpassword',
    username: 'Aurelius_01',
    carryProgress: true,
  })
  assert.equal(res.status, 'signed_in')
  assert.equal(ps.isCloud(), true)
  assert.equal(ps.current.name, 'Aurelius_01')
  assert.equal(ps.current.outfit.top, '#22ddaa')
  assert.equal(ps.current.stats.score, 1850)
  assert.equal(ps.current.courses.length, 1)

  // Verify username uniqueness blocks duplicate case-insensitive signup (even with underscore)
  const client2 = new CloudService({
    url: SUPABASE_URL,
    publishableKey: SUPABASE_PUBLISHABLE_KEY,
    fetchImpl: mock.fetchImpl,
    storage: makeStorage(),
  })
  await assert.rejects(
    client2.signUp({
      email: 'copycat@example.com',
      password: 'strongpassword',
      username: 'aurelius_01',
    }),
    /already taken/i,
  )

  // 2. Publish 24/7 Cloud House & load it as an unauthenticated Guest!
  const houseJson = '{"version":1,"pieces":[[9,0,0,-2,0],[2,4,0,-5,0],[9,0,0,-12,0]]}'
  await client.publishHouse({
    code: 'KIN-9042',
    title: 'Marble Gauntlet',
    hostName: 'Aurelius_01',
    json: houseJson,
    pieces: 3,
    playable: true,
    cobuild: false,
  })
  const loadedByGuest = await client2.loadHouse('KIN-9042')
  assert.ok(loadedByGuest)
  assert.equal(loadedByGuest.title, 'Marble Gauntlet')
  assert.equal(loadedByGuest.hostName, 'Aurelius_01')
  assert.equal(loadedByGuest.json, houseJson)
  assert.equal(loadedByGuest.cloud, true)

  const listed = await client2.listHouses(10)
  assert.equal(listed.length, 1)
  assert.equal(listed[0].code, 'KIN-9042')

  // 3. Global Leaderboards query
  const topScore = await client2.getLeaderboard('score', 5)
  assert.equal(topScore.length, 1)
  assert.equal(topScore[0].username, 'Aurelius_01')
  assert.equal(topScore[0].best_score, 1850)

  const topSummit = await client2.getLeaderboard('summit', 5)
  assert.equal(topSummit[0].best_summit, 42.15)

  // 4. Token refresh when access token is near expiry
  client.session.expires_at = Math.floor(Date.now() / 1000) - 10
  const refreshedToken = await client.getValidAccessToken()
  assert(refreshedToken.startsWith('jwt_refreshed_'))

  // 5. Sign out returns cleanly to Guest, then sign back in on a fresh device (new storage)
  await ps.signOutGlobal()
  assert.equal(ps.isCloud(), false)
  assert.equal(ps.current.name, 'Guest')

  const freshDevice = new ProfileService(client2)
  await freshDevice.signInGlobal({
    email: 'gladiator@example.com',
    password: 'strongpassword',
  })
  assert.equal(freshDevice.isCloud(), true)
  assert.equal(freshDevice.current.name, 'Aurelius_01')
  assert.equal(freshDevice.current.stats.score, 1850)
  assert.equal(freshDevice.current.courses[0].title, 'Skyline_Test')
  await freshDevice.signOutGlobal()
})

test('CloudService email-confirmation signup provisions profile seamlessly on confirmation callback', async () => {
  const storage = makeStorage()
  globalThis.localStorage = storage
  const mock = makeFakeSupabase({ autoConfirm: false })
  const client = new CloudService({
    url: SUPABASE_URL,
    publishableKey: SUPABASE_PUBLISHABLE_KEY,
    fetchImpl: mock.fetchImpl,
    storage,
  })
  const ps = new ProfileService(client)
  ps.guest()
  ps.current.stats.score = 999

  // Step 1: Sign up returns confirm_email and stores pending profile
  const res = await ps.signUpGlobal({
    email: 'runner@example.com',
    password: 'password123',
    username: 'NovaRunner',
    carryProgress: true,
    redirectTo: 'https://hashiraarchives.github.io/kinetic/',
  })
  assert.equal(res.status, 'confirm_email')
  assert.equal(ps.isCloud(), false)

  // Step 2: Simulate user clicking confirmation email link -> returns with #access_token=...
  const createdUser = mock.users.get('runner@example.com')
  createdUser.confirmed = true
  const restored = await ps.restoreCloudSession(
    '#access_token=jwt_for_' +
      createdUser.id +
      '&refresh_token=ref_for_' +
      createdUser.id +
      '&expires_in=3600&type=signup',
  )
  assert.ok(restored)
  assert.equal(ps.isCloud(), true)
  assert.equal(ps.current.name, 'NovaRunner')
  assert.equal(ps.current.stats.score, 999)
  assert.equal(profileToRow(createdUser.id, ps.current).best_score, 999)
  await ps.signOutGlobal()
})
