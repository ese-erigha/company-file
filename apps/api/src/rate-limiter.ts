import { DurableObject } from 'cloudflare:workers'

import { consumeQuestionLimit, type RateLimitDecision } from './question-limit.ts'

export class QuestionLimiter extends DurableObject<Record<string, unknown>> {
  async consume(now: number): Promise<RateLimitDecision> {
    return consumeQuestionLimit({
      store: {
        get: (key) => this.ctx.storage.get<number>(key),
        put: (key, value) => this.ctx.storage.put(key, value),
      },
      now,
    })
  }
}
