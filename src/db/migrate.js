import { readFileSync, readdirSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { getPool } from '../db.js'

const __dirname = dirname(fileURLToPath(import.meta.url))

export async function runMigrations() {
  const pool = getPool()
  if (!pool) throw new Error('DATABASE_URL is required to run migrations')
  const dir = join(__dirname, '../../sql')
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()
  for (const file of files) await pool.query(readFileSync(join(dir, file), 'utf8'))
  return { applied: files.join(', ') }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runMigrations()
    .then((r) => {
      console.log('Migrations applied:', r.applied)
      process.exit(0)
    })
    .catch((err) => {
      console.error('Migration failed:', err.message)
      process.exit(1)
    })
}
