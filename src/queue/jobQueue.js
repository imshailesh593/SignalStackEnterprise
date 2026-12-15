import { Queue, Worker } from 'bullmq'
import IORedis from 'ioredis'

let queue = null
let worker = null
const inMemoryHandlers = new Map()

export function initJobQueue(handlers = {}) {
  for (const [name, fn] of Object.entries(handlers)) {
    inMemoryHandlers.set(name, fn)
  }

  const redisUrl = process.env.REDIS_URL
  if (!redisUrl) {
    return { mode: 'in-memory' }
  }

  const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null })
  queue = new Queue('signalstack-jobs', { connection })
  worker = new Worker(
    'signalstack-jobs',
    async (job) => {
      const fn = inMemoryHandlers.get(job.name)
      if (!fn) throw new Error(`No handler registered for job: ${job.name}`)
      return fn(job.data)
    },
    { connection },
  )
  return { mode: 'bullmq', queue, worker }
}

export async function enqueueJob(name, data) {
  if (queue) {
    const job = await queue.add(name, data, { removeOnComplete: 50, removeOnFail: 50 })
    return { queued: true, mode: 'bullmq', jobId: job.id }
  }
  const fn = inMemoryHandlers.get(name)
  if (!fn) throw new Error(`No handler registered for job: ${name}`)
  // Run asynchronously in-process when Redis is absent
  setImmediate(() => fn(data).catch((err) => console.error(`[in-memory job ${name}]`, err)))
  return { queued: true, mode: 'in-memory', jobId: `local-${Date.now()}` }
}
