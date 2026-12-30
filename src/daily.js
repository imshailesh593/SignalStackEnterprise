// Syncs every website once. Run by the server each day, or by hand: npm run daily
import { fileURLToPath } from 'url'
import { listAllProperties } from './db/repositories.js'
import { syncPropertyPipeline } from './services/syncService.js'

export async function syncAllProperties(log = console.log) {
  // One at a time, so the audit never hammers a shared host.
  for (const property of await listAllProperties()) {
    try {
      const r = await syncPropertyPipeline(property)
      log(`${property.canonical_origin}: score ${r.score}, Search Console ${JSON.stringify(r.searchConsole)}`)
    } catch (err) {
      log(`${property.canonical_origin}: sync failed: ${err.message}`)
    }
  }
}

/** Runs at the given UTC hour every day (default 1, which is 06:30 in India). */
export function scheduleDaily(log, hour = Number(process.env.SYNC_HOUR_UTC ?? 1)) {
  const next = new Date()
  next.setUTCHours(hour, 0, 0, 0)
  if (next <= new Date()) next.setUTCDate(next.getUTCDate() + 1)
  setTimeout(async () => {
    await syncAllProperties(log).catch((err) => log(`daily sync failed: ${err.message}`))
    scheduleDaily(log, hour)
  }, next - new Date()).unref()
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await syncAllProperties()
  process.exit(0)
}
