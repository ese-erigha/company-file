import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { needsFilingRefresh, type FilingDates } from './filing-refresh.ts'

const STORED: FilingDates = { tenK: '2026-02-18', ars: '2026-04-08' }

describe('filing refresh', () => {
  it('when the 10-K and the annual report match the stored dates, then the company stays', () => {
    assert.equal(needsFilingRefresh(STORED, STORED), false)
  })

  it('when the 10-K date is newer, then the company downloads again', () => {
    const latest = { tenK: '2027-02-18', ars: '2026-04-08' }
    assert.equal(needsFilingRefresh(STORED, latest), true)
  })

  it('when no filing is stored, then the company stays', () => {
    const empty = { tenK: null, ars: null }
    const latest = { tenK: '2026-02-18', ars: '2026-04-08' }
    assert.equal(needsFilingRefresh(empty, latest), false)
  })
})
