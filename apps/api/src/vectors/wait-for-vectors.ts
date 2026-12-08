import type { VectorIndex } from './vector-index.ts'

export async function waitForVectors(vectors: VectorIndex, lastUpsertAt: string): Promise<void> {
  const described = await vectors.describe()
  const processed = toMillis(described.processedUpToDatetime)
  if (processed < Date.parse(lastUpsertAt)) {
    const processedText = described.processedUpToDatetime == null ? 'missing' : String(described.processedUpToDatetime)
    throw new Error(
      `The vectors are not ready. Vectorize processed up to ${processedText}. The last upsert was at ${lastUpsertAt}.`,
    )
  }
}

function toMillis(value: string | number | null | undefined): number {
  if (typeof value === 'number') return value < 1_000_000_000_000 ? value * 1000 : value
  if (typeof value !== 'string') return 0
  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? 0 : parsed
}
