const BATCH_SIZE = 5
const BATCH_DELAY_MS = 200

// Run async tasks a few at a time; returns Promise.allSettled style results in order
export async function fetchInBatches(tasks, batchSize = BATCH_SIZE, delayMs = BATCH_DELAY_MS) {
  const results = []
  for (let i = 0; i < tasks.length; i += batchSize) {
    const batch = tasks.slice(i, i + batchSize)
    const settled = await Promise.allSettled(batch.map(fn => fn()))
    results.push(...settled)
    if (i + batchSize < tasks.length) {
      await new Promise(r => setTimeout(r, delayMs))
    }
  }
  return results
}
