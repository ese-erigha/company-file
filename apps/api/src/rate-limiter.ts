import { DurableObject } from 'cloudflare:workers'

import { consumeQuestionLimit, type RateLimitDecision } from './question-limit.ts'

export class QuestionLimiter extends DurableObject<Record<string, unknown>> {
  async consume(now: number, limit?: number): Promise<RateLimitDecision> {
    const limitInput = {
      store: {
        get: (key: string) => this.ctx.storage.get<number>(key),
        put: (key: string, value: number) => this.ctx.storage.put(key, value),
      },
      now,
      limit,
    }
    return consumeQuestionLimit(limitInput)
  }
}
