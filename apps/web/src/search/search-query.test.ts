import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { searchQuery } from './search-query.ts'

describe('search query', () => {
  it('when the name has fewer than 3 characters, then the lookup waits', () => {
    assert.equal(searchQuery('mi'), null)
  })

  it('when the name has 3 characters, then the lookup uses that text', () => {
    assert.equal(searchQuery(' Mic '), 'Mic')
  })
})
