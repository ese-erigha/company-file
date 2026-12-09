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
      const allowedInput = { store, now: start }
      const decision = await consumeQuestionLimit(allowedInput)
      latestAllowed = decision.allowed
    }

    const blockedInput = { store, now: start }
    const nextHourInput = { store, now: start + QUESTION_WINDOW_MS }
    const blocked = await consumeQuestionLimit(blockedInput)
    const nextHour = await consumeQuestionLimit(nextHourInput)

    assert.equal(latestAllowed, true)
    assert.equal(blocked.allowed, false)
    assert.equal(nextHour.allowed, true)
  })

  it('when the caller sets a smaller cap, then the next call after that cap is refused', async () => {
    const store = memoryCountStore()
    const now = 1_700_000_000_000
    const first = await consumeQuestionLimit({ store, now, limit: 1 })
    const second = await consumeQuestionLimit({ store, now, limit: 1 })

    assert.equal(first.allowed, true)
    assert.equal(second.allowed, false)
  })
})
