import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { readErrorText } from './error-text'

describe('readErrorText', () => {
  it('when the API sends a message, then the text is that message', () => {
    const detail = { code: 'bad_request', message: 'A question can be at most 1000 characters.' }
    const text = readErrorText(detail)

    assert.equal(text, 'A question can be at most 1000 characters.')
  })

  it('when the connection fails, then the text is the network sentence', () => {
    const detail = { code: 'network', message: 'The server did not respond.' }
    const text = readErrorText(detail)

    assert.equal(text, 'Company File could not reach the server. Check the connection and try again.')
  })

  it('when the rate limit includes a wait, then the text names the minutes left', () => {
    const detail = {
      code: 'rate_limited',
      message: 'Too many questions this hour.',
      retryAfterSeconds: 18 * 60,
    }
    const text = readErrorText(detail)

    assert.equal(text, 'Too many questions this hour. You can ask again in 18 minutes.')
  })

  it('when the wait is under one minute, then the text says one minute', () => {
    const detail = {
      code: 'rate_limited',
      message: 'Too many questions this hour.',
      retryAfterSeconds: 30,
    }
    const text = readErrorText(detail)

    assert.equal(text, 'Too many questions this hour. You can ask again in 1 minute.')
  })
})
