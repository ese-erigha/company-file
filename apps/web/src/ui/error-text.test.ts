import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { readErrorText } from './error-text'

describe('readErrorText', () => {
  it('when the API sends a message, then the text is that message', () => {
    const text = readErrorText({ code: 'bad_request', message: 'A question can be at most 1000 characters.' })

    assert.equal(text, 'A question can be at most 1000 characters.')
  })

  it('when the connection fails, then the text is the network sentence', () => {
    const text = readErrorText({ code: 'network', message: 'The server did not respond.' })

    assert.equal(text, 'Company File could not reach the server. Check the connection and try again.')
  })
})
