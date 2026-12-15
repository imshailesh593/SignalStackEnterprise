import { getPool } from '../db.js'

const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'and', 'a', 'an', 'to', 'for', 'of', 'in', 'with', 'how', 'what', 'why', 'are', 'my',
])

export function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w))
}

export function scoreChunkOverlap(queryTokens, content) {
  if (!queryTokens.length) return 0
  const docTokens = new Set(tokenize(content))
  let hits = 0
  for (const qt of queryTokens) {
    if (docTokens.has(qt)) hits += 1
  }
  return hits / queryTokens.length
}

/**
 * Pure retrieval + grounded response builder (works both with DB rows and unit-test fixtures).
 */
export function buildGroundedAnswer(question, chunks = []) {
  const qTokens = tokenize(question)
  const ranked = chunks
    .map((c) => ({
      ...c,
      relevance: Number(scoreChunkOverlap(qTokens, c.content).toFixed(3)),
    }))
    .filter((c) => c.relevance > 0)
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, 5)

  if (!ranked.length) {
    return {
      question,
      grounded: false,
      answer:
        'No matching indexed property diagnostics or URL snapshots were found for that query. Run a property sync and RAG index first.',
      citations: [],
    }
  }

  const lines = ranked.map((r, i) => `${i + 1}. [${r.source_type}] ${r.content}`)
  return {
    question,
    grounded: true,
    answer: `Based on ${ranked.length} grounded property signal(s):\n${lines.join('\n')}`,
    citations: ranked.map((r) => ({
      sourceType: r.source_type,
      relevance: r.relevance,
      excerpt: r.content.slice(0, 180),
    })),
  }
}

export async function indexPropertyKnowledge(propertyId) {
  const pool = getPool()
  if (!pool) return { indexed: 0, persisted: false }

  const [urlsRes, diagRes] = await Promise.all([
    pool.query(
      `SELECT u.id, u.url, u.tier, s.http_status, s.coverage_state, s.raw_word_count, s.rendered_word_count, s.schema_types
       FROM urls u
       LEFT JOIN LATERAL (SELECT * FROM url_snapshots WHERE url_id = u.id ORDER BY captured_at DESC LIMIT 1) s ON true
       WHERE u.property_id = $1
       LIMIT 100`,
      [propertyId],
    ),
    pool.query('SELECT rule_code, severity, summary, remediation_patch FROM diagnostics WHERE property_id = $1', [propertyId]),
  ])

  await pool.query('DELETE FROM rag_chunks WHERE property_id = $1', [propertyId])

  let count = 0
  for (const u of urlsRes.rows) {
    const content = `URL ${u.url} (Tier ${u.tier}) HTTP=${u.http_status ?? 'unknown'} coverage=${u.coverage_state ?? 'unknown'} words=${u.raw_word_count ?? 0}/${u.rendered_word_count ?? 0} schema=${(u.schema_types || []).join(',') || 'none'}`
    await pool.query(
      "INSERT INTO rag_chunks (property_id, url_id, source_type, content) VALUES ($1, $2, 'page', $3)",
      [propertyId, u.id, content],
    )
    count += 1
  }

  for (const d of diagRes.rows) {
    const content = `Diagnostic ${d.rule_code} (${d.severity}): ${d.summary}. Patch: ${d.remediation_patch || 'See dashboard'}`
    await pool.query(
      "INSERT INTO rag_chunks (property_id, source_type, content) VALUES ($1, 'diagnostic', $2)",
      [propertyId, content],
    )
    count += 1
  }

  return { indexed: count, persisted: true }
}

export async function askPropertyCopilot(propertyId, question) {
  const pool = getPool()
  if (!pool) {
    return buildGroundedAnswer(question, [])
  }
  const res = await pool.query(
    'SELECT source_type, content FROM rag_chunks WHERE property_id = $1 LIMIT 300',
    [propertyId],
  )
  return buildGroundedAnswer(question, res.rows)
}
