import crypto from 'crypto'

const ALGO = 'aes-256-gcm'

function resolveKey(keyHex) {
  const hex = keyHex || process.env.TOKEN_ENCRYPTION_KEY || ''
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error('TOKEN_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)')
  }
  return Buffer.from(hex, 'hex')
}

export function encryptToken(plaintext, keyHex) {
  const key = resolveKey(keyHex)
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv(ALGO, key, iv)
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([iv, tag, enc])
}

export function decryptToken(payload, keyHex) {
  const key = resolveKey(keyHex)
  const buf = Buffer.isBuffer(payload) ? payload : Buffer.from(payload)
  const iv = buf.subarray(0, 12)
  const tag = buf.subarray(12, 28)
  const enc = buf.subarray(28)
  const decipher = crypto.createDecipheriv(ALGO, key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8')
}

export function signWebhook(body, secret, timestamp = Math.floor(Date.now() / 1000)) {
  const raw = typeof body === 'string' ? body : JSON.stringify(body)
  const sig = crypto.createHmac('sha256', secret).update(`${timestamp}.${raw}`).digest('hex')
  return { timestamp: String(timestamp), signature: `t=${timestamp},v1=${sig}` }
}

export function verifyWebhook(body, header, secret, maxSkewSec = 300) {
  if (!header || !secret) return false
  const parts = Object.fromEntries(header.split(',').map((kv) => kv.split('=')))
  const ts = Number(parts.t)
  const v1 = parts.v1
  if (!ts || !v1 || Math.abs(Math.floor(Date.now() / 1000) - ts) > maxSkewSec) return false
  const raw = typeof body === 'string' ? body : JSON.stringify(body)
  const expected = crypto.createHmac('sha256', secret).update(`${ts}.${raw}`).digest('hex')
  const a = Buffer.from(v1, 'hex')
  const b = Buffer.from(expected, 'hex')
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}
