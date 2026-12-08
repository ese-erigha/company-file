import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { FACT_KIND, FORM } from 'company-file-domain'
import { getTableColumns } from 'drizzle-orm'

import { openMemoryDatabase } from '../open-memory.ts'
import { fact, type NewFactRecord } from '../schema/fact.ts'
import { FACT_INSERT_BATCH, FactRepository } from './fact.repository.ts'

function revenueFact(index: number): NewFactRecord {
  return {
    id: `microsoft-revenue-${index}`,
    companyId: 'microsoft',
    tag: 'us-gaap:Revenues',
    period: `2024-06-${String(index + 1).padStart(2, '0')}`,
    kind: FACT_KIND.annual,
    unit: 'USD',
    value: String(1000 + index),
    form: FORM.tenK,
    filingDate: '2024-07-30',
    archiveUrl: 'https://www.sec.gov/Archives/example',
  }
}

describe('fact repository', () => {
  it('when a fact insert is full, then the bound parameters stay within the D1 limit', () => {
    const fullBatch = { length: FACT_INSERT_BATCH }
    const rows = Array.from(fullBatch, (_, index) => revenueFact(index))
    const statement = openMemoryDatabase().insert(fact).values(rows).toSQL()
    const columnCount = Object.keys(getTableColumns(fact)).length

    assert.equal(statement.params.length, FACT_INSERT_BATCH * columnCount)
    assert.equal(statement.params.length <= 100, true)
  })

  it('when a company has more facts than one insert can bind, then every fact is stored', async () => {
    const facts = new FactRepository(openMemoryDatabase())
    const overflowBatch = { length: FACT_INSERT_BATCH + 1 }
    const rows = Array.from(overflowBatch, (_, index) => revenueFact(index))

    await facts.replaceForCompany('microsoft', rows)

    const stored = await facts.listByTags('microsoft', ['us-gaap:Revenues'])
    assert.equal(stored.length, rows.length)
  })
})
