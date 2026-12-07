import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { FACT_KIND, FORM } from 'company-file-domain'
import type { FactRecord } from 'db'

import { selectAnnualFact } from './select-period.ts'

function fact(period: string, kind: string): FactRecord {
  return {
    id: `${kind}-${period}`,
    companyId: 'apple',
    tag: 'us-gaap:Revenues',
    period,
    kind,
    unit: 'USD',
    value: period,
    form: FORM.tenK,
    filingDate: '2024-11-01',
    archiveUrl: 'https://www.sec.gov/Archives/example',
  }
}

const facts = [
  fact('2023-09-30', FACT_KIND.annual),
  fact('2024-09-28', FACT_KIND.annual),
  fact('2024-06-29', FACT_KIND.quarterly),
]

describe('select annual fact', () => {
  it('when the question has no 4-digit year, then the newest annual fact is selected', () => {
    const selected = selectAnnualFact(facts, 'How much did they take in last year?')
    assert.equal(selected?.period, '2024-09-28')
    assert.equal(selected?.kind, FACT_KIND.annual)
  })

  it('when the question names a year with no row, then the selection is empty', () => {
    const selected = selectAnnualFact(facts, 'What was revenue in 1999?')
    assert.equal(selected, null)
  })
})
