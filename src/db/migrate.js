import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { getPool } from '../db.js'

const __dirname = dirname(fileURLToPath(import.meta.url))

export async function runMigrations() {
  const pool = getPool()
  if (!pool) throw new Error('DATABASE_URL is required to run migrations')
  const sql = readFileSync(join(__dirname, '../../sql/001_init.sql'), 'utf8')
  await pool.query(sql)
  return { applied: '001_init.sql' }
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
