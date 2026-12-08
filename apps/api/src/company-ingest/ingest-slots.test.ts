import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { COMPANY_STATUS } from 'company-file-domain'

import { companiesForNextSlot, queueIsDone } from './ingest-slots.ts'

describe('ingest slots', () => {
  it('when two companies are processing, then the next slot waits', () => {
    const statusById = new Map([
      ['nvidia', COMPANY_STATUS.processing],
      ['microsoft', COMPANY_STATUS.processing],
      ['tesla', COMPANY_STATUS.failed],
    ])

    const next = companiesForNextSlot(['nvidia', 'microsoft', 'tesla'], statusById, new Set())

    assert.deepEqual(next, [])
  })

  it('when one company is processing, then one waiting company fills the open slot', () => {
    const statusById = new Map([
      ['nvidia', COMPANY_STATUS.processing],
      ['microsoft', COMPANY_STATUS.failed],
      ['tesla', COMPANY_STATUS.failed],
    ])
    const started = new Set(['nvidia'])

    const next = companiesForNextSlot(['nvidia', 'microsoft', 'tesla'], statusById, started)

    assert.deepEqual(next, ['microsoft'])
  })

  it('when no company is processing, then the next slot takes two companies', () => {
    const statusById = new Map([
      ['nvidia', COMPANY_STATUS.failed],
      ['microsoft', COMPANY_STATUS.failed],
      ['tesla', COMPANY_STATUS.failed],
    ])

    const next = companiesForNextSlot(['nvidia', 'microsoft', 'tesla'], statusById, new Set())

    assert.deepEqual(next, ['nvidia', 'microsoft'])
  })

  it('when every company has started and left processing, then the queue is done', () => {
    const statusById = new Map([
      ['nvidia', COMPANY_STATUS.ready],
      ['apple', COMPANY_STATUS.failed],
    ])
    const started = new Set(['nvidia', 'apple'])

    assert.equal(queueIsDone(['nvidia', 'apple'], statusById, started), true)
  })

  it('when a company has not started, then the queue is not done', () => {
    const statusById = new Map([['nvidia', COMPANY_STATUS.failed]])

    assert.equal(queueIsDone(['nvidia'], statusById, new Set()), false)
  })
})
