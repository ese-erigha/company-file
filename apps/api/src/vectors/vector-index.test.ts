import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { vectorIndexFromBinding, type VectorIndex } from './vector-index.ts'

describe('vector index', () => {
  it('when the caller detaches upsert, then the binding method still runs on the binding', async () => {
    let called = false
    const binding: VectorIndex = {
      async upsert() {
        called = true
        assert.equal(this, binding)
        return undefined
      },
      async deleteByIds() {
        return undefined
      },
      async describe() {
        return {}
      },
      async query() {
        return { matches: [] }
      },
    }

    const upsert = vectorIndexFromBinding(binding).upsert
    await upsert([])

    assert.equal(called, true)
  })
})
