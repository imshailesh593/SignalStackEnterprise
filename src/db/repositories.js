import { getPool } from '../db.js'

export function requirePool() {
  const pool = getPool()
  if (!pool) throw new Error('DATABASE_URL not configured')
  return pool
}

export async function createTenantAndUser({ tenantName, email, passwordHash, role = 'owner' }) {
  const pool = requirePool()
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const t = await client.query('INSERT INTO tenants (name) VALUES ($1) RETURNING *', [tenantName])
    const u = await client.query(
      'INSERT INTO users (tenant_id, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, tenant_id, email, role, created_at',
      [t.rows[0].id, email.toLowerCase(), passwordHash, role],
    )
    await client.query('COMMIT')
    return { tenant: t.rows[0], user: u.rows[0] }
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}

export async function findUserByEmail(email) {
  const pool = requirePool()
  const res = await pool.query('SELECT * FROM users WHERE email = $1', [email.toLowerCase()])
  return res.rows[0] || null
}

export async function upsertOAuthConnection({ tenantId, provider, accountEmail, accessTokenEnc, refreshTokenEnc, expiresAt }) {
  const pool = requirePool()
  const res = await pool.query(
    `INSERT INTO oauth_connections (tenant_id, provider, account_email, access_token_enc, refresh_token_enc, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, tenant_id, provider, account_email, expires_at`,
    [tenantId, provider, accountEmail, accessTokenEnc, refreshTokenEnc, expiresAt],
  )
  return res.rows[0]
}

export async function listPropertiesByTenant(tenantId) {
  const pool = requirePool()
  const res = await pool.query('SELECT * FROM properties WHERE tenant_id = $1 ORDER BY created_at DESC', [tenantId])
  return res.rows
}

export async function getPropertyById(propertyId, tenantId) {
  const pool = requirePool()
  const res = await pool.query('SELECT * FROM properties WHERE id = $1 AND tenant_id = $2', [propertyId, tenantId])
  return res.rows[0] || null
}

export async function upsertDiscoveredUrls(propertyId, entries) {
  const pool = requirePool()
  const inserted = []
  for (const e of entries) {
    const res = await pool.query(
      `INSERT INTO urls (property_id, url, tier, in_sitemap, page_group)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (property_id, url) DO UPDATE SET tier = EXCLUDED.tier, in_sitemap = EXCLUDED.in_sitemap, page_group = EXCLUDED.page_group
       RETURNING *`,
      [propertyId, e.url, e.tier, e.inSitemap, e.pageGroup],
    )
    inserted.push(res.rows[0])
  }
  return inserted
}

export async function insertUrlSnapshot(snap) {
  const pool = requirePool()
  const res = await pool.query(
    `INSERT INTO url_snapshots
      (property_id, url_id, http_status, coverage_state, google_canonical, user_canonical, raw_word_count, rendered_word_count, raw_h1, rendered_h1, schema_types)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [
      snap.propertyId,
      snap.urlId,
      snap.httpStatus,
      snap.coverageState || null,
      snap.googleCanonical || null,
      snap.userCanonical || null,
      snap.rawWordCount ?? 0,
      snap.renderedWordCount ?? null,
      snap.rawH1 || null,
      snap.renderedH1 || null,
      snap.schemaTypes || [],
    ],
  )
  return res.rows[0]
}

export async function saveDiagnostics(propertyId, diagnostics) {
  const pool = requirePool()
  const saved = []
  for (const d of diagnostics) {
    const res = await pool.query(
      `INSERT INTO diagnostics (property_id, rule_code, severity, affected_count, summary, remediation_patch)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [propertyId, d.ruleCode, d.severity, d.affectedCount || 1, d.summary, d.remediationPatch || null],
    )
    saved.push(res.rows[0])
  }
  return saved
}

export async function logAudit({ tenantId, actorId = null, action, targetType = null, targetId = null, metadata = {} }) {
  const pool = requirePool()
  await pool.query(
    'INSERT INTO audit_logs (tenant_id, actor_id, action, target_type, target_id, metadata) VALUES ($1,$2,$3,$4,$5,$6)',
    [tenantId, actorId, action, targetType, targetId, JSON.stringify(metadata)],
  )
}
