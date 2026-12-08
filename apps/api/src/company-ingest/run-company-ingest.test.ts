import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { INGEST_STEP } from './ingest-steps.ts'
import type { ParserContract } from './parser-contract.ts'
import { runCompanyIngest, type IngestStep } from './run-company-ingest.ts'

describe('company ingest', () => {
  it('when the ingest step runs, then it calls the parser contract and does not download', async () => {
    let calls = 0
    const parser: ParserContract = {
      async parseCompany(companyId: string) {
        calls += 1
        return { companyId, downloaded: false }
      },
    }
    const steps: string[] = []

    const step: IngestStep = {
      async do(name, callback) {
        steps.push(name)
        return callback()
      },
    }
    const ingestInput = {
      companyId: 'apple',
      parser,
      step,
    }
    const result = await runCompanyIngest(ingestInput)

    assert.deepEqual(steps, [INGEST_STEP.parseCompany])
    assert.equal(calls, 1)
    assert.equal(result.downloaded, false)
  })
})
