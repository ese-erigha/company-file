import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { FACT_KIND, FILE_TYPE, FORM } from 'company-file-domain'
import type { SQL } from 'drizzle-orm'
import { sql } from 'drizzle-orm'

import type { CompanyFileDatabase } from '../create-database.ts'
import { writeChunkEmbeddings } from '../embed-chunks.ts'
import { openMemoryDatabase } from '../open-memory.ts'
import type { NewChunkRecord } from '../schema/chunk.ts'
import type { NewFactRecord } from '../schema/fact.ts'
import { ChunkRepository } from './chunk.repository.ts'
import { FactRepository } from './fact.repository.ts'

const FIXED_VECTOR = [0.25, 0.5, 0.75]

function chunkRow(id: string, companyId: string, fileType: string, text: string): NewChunkRecord {
  return {
    id,
    companyId,
    fileType,
    form: fileType === FILE_TYPE.pdf ? FORM.ars : FORM.tenK,
    filingDate: '2024-11-01',
    location: fileType === FILE_TYPE.pdf ? '1' : 'Item 1A',
    text,
    archiveUrl: 'https://www.sec.gov/Archives/example',
    embedding: null,
  }
}

function revenueFact(): NewFactRecord {
  return {
    id: 'apple-revenue-2024',
    companyId: 'apple',
    tag: 'us-gaap:Revenues',
    period: '2024-09-28',
    kind: FACT_KIND.annual,
    unit: 'USD',
    value: '391035000000',
    form: FORM.tenK,
    filingDate: '2024-11-01',
    archiveUrl: 'https://www.sec.gov/Archives/example',
  }
}

describe('chunk repository', () => {
  it('when the keyword query names one company and one file type, then other rows stay out', async () => {
    const chunks = new ChunkRepository(openMemoryDatabase())
    await chunks.replaceForCompany('apple', [
      chunkRow('apple-html', 'apple', FILE_TYPE.html, 'Supply risk in the business.'),
      chunkRow('apple-pdf', 'apple', FILE_TYPE.pdf, 'Supply risk on the glossy page.'),
    ])
    await chunks.replaceForCompany('meta', [chunkRow('meta-html', 'meta', FILE_TYPE.html, 'Supply risk at Meta.')])

    const rows = await chunks.searchKeywords({
      companyId: 'apple',
      fileType: FILE_TYPE.html,
      query: 'supply risk',
    })

    assert.deepEqual(
      rows.map((row) => row.id),
      ['apple-html'],
    )
  })

  it('when embeddings are written twice, then the fact table has no vector and the chunk keeps one vector', async () => {
    const database = openMemoryDatabase()
    const facts = new FactRepository(database)
    const chunks = new ChunkRepository(database)
    await facts.replaceForCompany('apple', [revenueFact()])
    const original = chunkRow('apple-html', 'apple', FILE_TYPE.html, 'Supply risk in the business.')
    await chunks.replaceForCompany('apple', [original])

    await writeChunkEmbeddings(chunks, 'apple', async () => FIXED_VECTOR)
    await chunks.replaceForCompany('apple', [original])
    await writeChunkEmbeddings(chunks, 'apple', async () => FIXED_VECTOR)

    const stored = await chunks.listByCompany('apple')
    const columns = await tableColumns(database)
    assert.equal(columns.fact.includes('embedding'), false)
    assert.equal(columns.chunk.includes('embedding'), true)
    assert.equal(stored.length, 1)
    assert.deepEqual(JSON.parse(stored[0]?.embedding ?? 'null'), FIXED_VECTOR)
  })
})

async function tableColumns(database: CompanyFileDatabase): Promise<{ fact: string[]; chunk: string[] }> {
  const runner = database as unknown as { all<T>(query: SQL): T[] | Promise<T[]> }
  const factInfo = await runner.all<{ name: string }>(sql`PRAGMA table_info(fact)`)
  const chunkInfo = await runner.all<{ name: string }>(sql`PRAGMA table_info(chunk)`)
  return {
    fact: factInfo.map((column) => column.name),
    chunk: chunkInfo.map((column) => column.name),
  }
}
