import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { getTableColumns } from 'drizzle-orm'

import { openMemoryDatabase } from '../open-memory.ts'
import { entity, entityMention } from '../schema/entity.ts'
import { ENTITY_INSERT_BATCH, EntityRepository, MENTION_INSERT_BATCH } from './entity.repository.ts'

function namedSpan(index: number) {
  return { chunkId: `chunk-${index}`, name: `Product ${index}`, type: 'product' }
}

describe('entity repository', () => {
  it('when a name insert is full, then the bound parameters stay within the D1 limit', () => {
    const fullBatch = { length: ENTITY_INSERT_BATCH }
    const rows = Array.from(fullBatch, (_, index) => ({
      id: `microsoft:entity:${index}`,
      companyId: 'microsoft',
      name: `Product ${index}`,
      type: 'product',
    }))
    const statement = openMemoryDatabase().insert(entity).values(rows).toSQL()
    const columnCount = Object.keys(getTableColumns(entity)).length

    assert.equal(statement.params.length, ENTITY_INSERT_BATCH * columnCount)
    assert.equal(statement.params.length <= 100, true)
  })

  it('when a mention insert is full, then the bound parameters stay within the D1 limit', () => {
    const fullBatch = { length: MENTION_INSERT_BATCH }
    const rows = Array.from(fullBatch, (_, index) => ({
      id: `microsoft:mention:${index}`,
      entityId: 'microsoft:entity:0',
      chunkId: `chunk-${index}`,
    }))
    const statement = openMemoryDatabase().insert(entityMention).values(rows).toSQL()
    const columnCount = Object.keys(getTableColumns(entityMention)).length

    assert.equal(statement.params.length, MENTION_INSERT_BATCH * columnCount)
    assert.equal(statement.params.length <= 100, true)
  })

  it('when a company has more names than one insert can bind, then every name is stored', async () => {
    const entities = new EntityRepository(openMemoryDatabase())
    const overflowBatch = { length: ENTITY_INSERT_BATCH + 1 }
    const rows = Array.from(overflowBatch, (_, index) => namedSpan(index))

    await entities.replaceForCompany('microsoft', rows)

    const stored = await entities.listByCompany('microsoft')
    assert.equal(stored.length, rows.length)
  })

  it('when a company has more mentions than one insert can bind, then every mention is stored', async () => {
    const entities = new EntityRepository(openMemoryDatabase())
    const overflowBatch = { length: MENTION_INSERT_BATCH + 1 }
    const rows = Array.from(overflowBatch, (_, index) => ({
      chunkId: `chunk-${index}`,
      name: 'Azure',
      type: 'product',
    }))

    await entities.replaceForCompany('microsoft', rows)

    const stored = await entities.listByCompany('microsoft')
    assert.equal(stored.length, rows.length)
  })
})
