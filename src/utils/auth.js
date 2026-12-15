import crypto from 'crypto'

const getSecret = () => process.env.JWT_SECRET || 'dev-insecure-jwt-secret-change-me'

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${hash}`
}

export function verifyPassword(password, stored) {
  const [salt, hashHex] = String(stored || '').split(':')
  if (!salt || !hashHex) return false
  const derived = crypto.scryptSync(password, salt, 64)
  const storedBuf = Buffer.from(hashHex, 'hex')
  return derived.length === storedBuf.length && crypto.timingSafeEqual(derived, storedBuf)
}

export function signJwt(payload, expiresInSec = 86400) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  const body = Buffer.from(JSON.stringify({ ...payload, iat: now, exp: now + expiresInSec })).toString('base64url')
  const sig = crypto.createHmac('sha256', getSecret()).update(`${header}.${body}`).digest('base64url')
  return `${header}.${body}.${sig}`
}

export function verifyJwt(token) {
  const parts = String(token || '').split('.')
  if (parts.length !== 3) return null
  const [header, body, sig] = parts
  const expected = crypto.createHmac('sha256', getSecret()).update(`${header}.${body}`).digest('base64url')
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
  if (parsed.exp && Math.floor(Date.now() / 1000) > parsed.exp) return null
  return parsed
}

export async function requireAuth(req, reply) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  const claims = verifyJwt(token)
  if (!claims) return reply.code(401).send({ error: 'Unauthorized' })
  req.user = claims
}

export function requireRole(allowedRoles) {
  return async function roleGuard(req, reply) {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return reply.code(403).send({ error: 'Forbidden: insufficient role' })
    }
  }
}
