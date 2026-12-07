import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { opensCompanyPage } from './match-choice'

describe('opensCompanyPage', () => {
  it('when the search returns one company, then the company page opens', () => {
    assert.equal(opensCompanyPage(1), true)
  })

  it('when the search returns two companies, then the company page stays closed', () => {
    assert.equal(opensCompanyPage(2), false)
  })
})
