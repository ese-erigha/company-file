import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import type { CompanyFileDatabase } from './create-database.ts'
import { runD1Batch } from './run-sqlite-transaction.ts'

describe('d1 batch', () => {
  it('when the batch runs, then the method keeps its database', async () => {
    let called = false
    const database = {
      async batch() {
        called = true
        assert.equal(this, database)
      },
    }

    await runD1Batch(database as unknown as CompanyFileDatabase, ['delete'])

    assert.equal(called, true)
  })
})
