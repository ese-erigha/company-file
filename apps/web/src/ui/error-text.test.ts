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
})
