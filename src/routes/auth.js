import { createTenantAndUser, findUserByEmail, upsertOAuthConnection, logAudit } from '../db/repositories.js'
import { hashPassword, verifyPassword, signJwt, requireAuth, requireRole } from '../utils/auth.js'
import { encryptToken } from '../utils/crypto.js'

export async function authRoutes(app) {
  app.post('/v1/auth/register', async (req, reply) => {
    const { tenantName, email, password } = req.body || {}
    if (!tenantName || !email || !password || password.length < 8) {
      return reply.code(400).send({ error: 'tenantName, email, and password (min 8 chars) are required' })
    }
    try {
      const { tenant, user } = await createTenantAndUser({
        tenantName,
        email,
        passwordHash: hashPassword(password),
        role: 'owner',
      })
      const token = signJwt({ sub: user.id, tenantId: tenant.id, role: user.role, email: user.email })
      await logAudit({ tenantId: tenant.id, actorId: user.id, action: 'tenant.registered' })
      return reply.code(201).send({ token, tenant, user })
    } catch (err) {
      if (err.code === '23505') return reply.code(409).send({ error: 'Email already registered' })
      return reply.code(500).send({ error: err.message })
    }
  })

  app.post('/v1/auth/login', async (req, reply) => {
    const { email, password } = req.body || {}
    if (!email || !password) return reply.code(400).send({ error: 'email and password are required' })
    const user = await findUserByEmail(email)
    if (!user || !verifyPassword(password, user.password_hash)) {
      return reply.code(401).send({ error: 'Invalid credentials' })
    }
    const token = signJwt({ sub: user.id, tenantId: user.tenant_id, role: user.role, email: user.email })
    return { token, user: { id: user.id, tenantId: user.tenant_id, email: user.email, role: user.role } }
  })

  app.get('/v1/oauth/google/url', { preHandler: [requireAuth, requireRole(['owner', 'admin'])] }, async (req, reply) => {
    const clientId = process.env.GOOGLE_CLIENT_ID
    const redirectUri = process.env.GOOGLE_REDIRECT_URI
    if (!clientId || !redirectUri) {
      return reply.code(503).send({ error: 'GOOGLE_CLIENT_ID / GOOGLE_REDIRECT_URI not configured' })
    }
    const state = signJwt({ tenantId: req.user.tenantId, actorId: req.user.sub }, 600)
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      access_type: 'offline',
      prompt: 'consent',
      scope: 'https://www.googleapis.com/auth/webmasters.readonly https://www.googleapis.com/auth/analytics.readonly',
      state,
    })
    return { url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}` }
  })

  app.get('/v1/oauth/google/callback', async (req, reply) => {
    const { code, state } = req.query
    const claims = verifyJwtState(state)
    if (!code || !claims) return reply.code(400).send({ error: 'Invalid OAuth code or state' })

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID || '',
        client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
        redirect_uri: process.env.GOOGLE_REDIRECT_URI || '',
        grant_type: 'authorization_code',
      }),
    })
    if (!res.ok) return reply.code(400).send({ error: 'Google token exchange failed' })
    const tokens = await res.json()

    await upsertOAuthConnection({
      tenantId: claims.tenantId,
      provider: 'google',
      accountEmail: null,
      accessTokenEnc: encryptToken(tokens.access_token),
      refreshTokenEnc: tokens.refresh_token ? encryptToken(tokens.refresh_token) : null,
      expiresAt: new Date(Date.now() + (tokens.expires_in || 3600) * 1000),
    })
    await logAudit({ tenantId: claims.tenantId, actorId: claims.actorId, action: 'oauth.google.connected' })
    return { connected: true, provider: 'google' }
  })
}

import { verifyJwt } from '../utils/auth.js'
function verifyJwtState(state) {
  return verifyJwt(state)
}
