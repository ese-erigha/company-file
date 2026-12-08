import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { namesMatch } from './name-match.ts'

describe('name match', () => {
  it('when the shorter name is a whole word in the longer name, then the names match', () => {
    assert.equal(namesMatch('Apple', 'Apple Inc.'), true)
  })

  it('when the shorter name sits inside another word, then the names do not match', () => {
    assert.equal(namesMatch('Apple', 'Pineapple'), false)
  })
})
