import { QUESTION_HOURLY_LIMIT, QUESTION_WINDOW_MS } from 'company-file-domain'

export type CountStore = {
  get(key: string): Promise<number | undefined>
  put(key: string, value: number): Promise<void>
}

export type RateLimitDecision = { allowed: true } | { allowed: false; retryAfterSeconds: number }

export async function consumeQuestionLimit(input: {
  store: CountStore
  now: number
  limit?: number
}): Promise<RateLimitDecision> {
  const max = input.limit ?? QUESTION_HOURLY_LIMIT
  const windowStart = input.now - (input.now % QUESTION_WINDOW_MS)
  const key = `questions:${windowStart}`
  const count = (await input.store.get(key)) ?? 0
  if (count >= max) {
    const retryAfterSeconds = Math.max(1, Math.ceil((windowStart + QUESTION_WINDOW_MS - input.now) / 1000))
    return { allowed: false, retryAfterSeconds }
  }
  await input.store.put(key, count + 1)
  return { allowed: true }
}

export function memoryCountStore(): CountStore {
  const counts = new Map<string, number>()
  return {
    async get(key: string) {
      return counts.get(key)
    },
    async put(key: string, value: number) {
      counts.set(key, value)
    },
  }
}
