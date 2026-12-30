import { readFileSync } from 'fs'
import crypto from 'crypto'

/**
 * Lightweight Google Search Console & GA4 REST client using Service Account JWT.
 * Zero heavy SDK dependencies — uses Node's built-in crypto + fetch.
 */
export async function getServiceAccountToken(saPath, scopes = ['https://www.googleapis.com/auth/webmasters.readonly']) {
  const sa = JSON.parse(readFileSync(saPath, 'utf8'))
  const now = Math.floor(Date.now() / 1000)
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: sa.client_email,
    scope: scopes.join(' '),
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })}`
  const sig = crypto.sign('RSA-SHA256', Buffer.from(unsigned), sa.private_key).toString('base64url')
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${sig}`,
    }),
  })
  if (!res.ok) throw new Error(`Google OAuth token error ${res.status}: ${await res.text()}`)
  const data = await res.json()
  return data.access_token
}

export async function inspectUrl(accessToken, siteUrl, inspectionUrl) {
  const res = await fetch('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ inspectionUrl, siteUrl }),
  })
  if (!res.ok) throw new Error(`URL Inspection ${res.status}: ${await res.text()}`)
  return res.json()
}

export async function querySearchAnalytics(accessToken, siteUrl, { startDate, endDate, rowLimit = 100, startRow = 0, dimensions = ['page'] }) {
  const res = await fetch(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ startDate, endDate, dimensions, rowLimit, startRow }),
    },
  )
  if (!res.ok) throw new Error(`Search Analytics ${res.status}: ${await res.text()}`)
  return res.json()
}
