import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { COMPANY_STATUS, FACT_KIND, FILE_TYPE, FORM } from 'company-file-domain'
import { ChunkRepository, CompanyRepository, FactRepository } from 'db'

import { openMemoryDatabase } from '../open-memory.ts'
import { applyParseResult } from './apply-parse-result.ts'
import type { ParseBody } from './parse-body.ts'

const READY: ParseBody = {
  ok: true,
  failureReason: '',
  cik: '0000320193',
  facts: [
    {
      tag: 'us-gaap:Revenues',
      period: '2025-09-27',
      kind: FACT_KIND.annual,
      unit: 'USD',
      value: '100',
      form: FORM.tenK,
      filingDate: '2025-11-01',
      archiveUrl: 'https://example.test/k.htm',
    },
  ],
  chunks: [
    {
      fileType: FILE_TYPE.html,
      form: FORM.tenK,
      filingDate: '2025-11-01',
      location: 'Item 1A',
      text: 'Supply risk.',
      archiveUrl: 'https://example.test/k.htm',
    },
  ],
}

describe('apply parse result', () => {
  it('when the parse succeeds, then the company is ready and a second run does not duplicate the fact', async () => {
    const database = openMemoryDatabase()
    const companies = new CompanyRepository(database)
    const facts = new FactRepository(database)
    const chunks = new ChunkRepository(database)

    const first = await applyParseResult({
      companies,
      facts,
      chunks,
      companyId: 'apple',
      parsed: READY,
      now: 1,
    })
    const second = await applyParseResult({
      companies,
      facts,
      chunks,
      companyId: 'apple',
      parsed: READY,
      now: 2,
    })

    const row = await companies.get('apple')
    const stored = await facts.listByTags('apple', ['us-gaap:Revenues'])
    const passages = await chunks.listByCompany('apple')
    assert.equal(first, COMPANY_STATUS.ready)
    assert.equal(second, COMPANY_STATUS.ready)
    assert.equal(row?.status, COMPANY_STATUS.ready)
    assert.equal(row?.cik, '0000320193')
    assert.equal(stored.length, 1)
    assert.equal(stored[0]?.filingDate, '2025-11-01')
    assert.equal(passages.length, 1)
    assert.equal(passages[0]?.location, 'Item 1A')
  })

  it('when the parse has more facts than one insert batch, then every fact is stored', async () => {
    const database = openMemoryDatabase()
    const facts = Array.from({ length: 25 }, (_, index) => ({
      tag: 'us-gaap:Revenues',
      period: `2000-12-${String(index + 1).padStart(2, '0')}`,
      kind: FACT_KIND.annual,
      unit: 'USD',
      value: String(index),
      form: FORM.tenK,
      filingDate: '2025-11-01',
      archiveUrl: 'https://example.test/k.htm',
    }))

    await applyParseResult({
      companies: new CompanyRepository(database),
      facts: new FactRepository(database),
      chunks: new ChunkRepository(database),
      companyId: 'apple',
      parsed: { ...READY, facts },
      now: 1,
    })

    const stored = await new FactRepository(database).listByTags('apple', ['us-gaap:Revenues'])
    assert.equal(stored.length, 25)
  })

  it('when the annual report is missing, then the company is failed and the reason is stored', async () => {
    const companies = new CompanyRepository(openMemoryDatabase())

    const status = await applyParseResult({
      companies,
      facts: new FactRepository(openMemoryDatabase()),
      chunks: new ChunkRepository(openMemoryDatabase()),
      companyId: 'apple',
      parsed: { ok: false, failureReason: 'The annual report PDF is missing.', cik: '', facts: [], chunks: [] },
      now: 1,
    })

    const row = await companies.get('apple')
    assert.equal(status, COMPANY_STATUS.failed)
    assert.equal(row?.status, COMPANY_STATUS.failed)
    assert.equal(row?.failureReason, 'The annual report PDF is missing.')
  })
})
