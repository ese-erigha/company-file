import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { QUESTION_HOURLY_LIMIT, QUESTION_WINDOW_MS } from 'company-file-domain'

import { consumeQuestionLimit, memoryCountStore } from './question-limit.ts'

describe('question limit', () => {
  it('when the visitor asks a 31st question in the hour, then the counter refuses, and the next hour allows the first question', async () => {
    const store = memoryCountStore()
    const start = 1_700_000_000_000
    let latestAllowed = false
    for (let count = 0; count < QUESTION_HOURLY_LIMIT; count += 1) {
      const decision = await consumeQuestionLimit({ store, now: start })
      latestAllowed = decision.allowed
    }

    const blocked = await consumeQuestionLimit({ store, now: start })
    const nextHour = await consumeQuestionLimit({ store, now: start + QUESTION_WINDOW_MS })

    assert.equal(latestAllowed, true)
    assert.equal(blocked.allowed, false)
    assert.equal(nextHour.allowed, true)
  })
})
