import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  COMPANY_STATUS,
  FACT_KIND,
  FORM,
  QUESTION_GLOBAL_HOURLY_LIMIT,
  QUESTION_HOURLY_LIMIT,
  QUESTION_MAX_CHARS,
  QUESTION_WINDOW_MS,
  type CompanyStatus,
} from 'company-file-domain'
import { ChunkRepository, CompanyRepository, EntityRepository, FactRepository, QuestionTraceRepository } from 'db'

import type { ApiDeps } from '../../api-deps.ts'
import { createApp } from '../../app.ts'
import { openMemoryDatabase } from '../../open-memory.ts'
import { consumeQuestionLimit, memoryCountStore } from '../../question-limit.ts'
import { signalEmbedder } from '../../signal-embedder.ts'
import { idleVectorIndex } from '../../vectors/vector-index.ts'

describe('question route', () => {
  it('when the question is longer than 1000 characters, then the response is 400', async () => {
    const { app } = readyApp()
    const response = await ask(app, 'a'.repeat(QUESTION_MAX_CHARS + 1))
    assert.equal(response.status, 400)
  })

  it('when the company is not ready, then the response is 409', async () => {
    const harness = readyApp(COMPANY_STATUS.pending)
    await harness.prepare()
    const response = await ask(harness.app, 'How much did they take in last year?')
    assert.equal(response.status, 409)
  })

  it('when the visitor asks a 31st question in the hour, then the response is 429, and the next hour returns 200', async () => {
    let now = 1_700_000_000_000
    const harness = readyApp(COMPANY_STATUS.ready, () => now)
    await harness.prepare()
    const app = harness.app
    let status = 0
    for (let count = 0; count < QUESTION_HOURLY_LIMIT; count += 1) {
      status = (await ask(app, 'How much did they take in last year?')).status
    }
    const blocked = await ask(app, 'How much did they take in last year?')
    now += QUESTION_WINDOW_MS
    const nextHour = await ask(app, 'How much did they take in last year?')

    assert.equal(status, 200)
    assert.equal(blocked.status, 429)
    assert.equal(nextHour.status, 200)
  })

  it('when the site has answered 200 questions this hour, then a new visitor gets 429', async () => {
    const harness = readyApp()
    await harness.prepare()
    let status = 0
    for (let count = 0; count < QUESTION_GLOBAL_HOURLY_LIMIT; count += 1) {
      status = (await ask(harness.app, 'How much did they take in last year?', '', `visitor-${count}`)).status
    }
    const blocked = await ask(harness.app, 'How much did they take in last year?', '', 'visitor-new')

    assert.equal(status, 200)
    assert.equal(blocked.status, 429)
  })

  it('when the eval token matches, then the hourly cap does not apply', async () => {
    const harness = readyApp(COMPANY_STATUS.ready, () => 1_700_000_000_000, 'eval-token', 'closed')
    await harness.prepare()
    const response = await ask(harness.app, 'How much did they take in last year?', 'eval-token')
    const body = (await response.json()) as { usage?: { inputTokens: number; outputTokens: number } }
    assert.equal(response.status, 200)
    assert.equal(body.usage?.inputTokens, 2)
    assert.equal(body.usage?.outputTokens, 3)
  })

  it('when the eval token is missing, then the answer omits the token count', async () => {
    const harness = readyApp(COMPANY_STATUS.ready, () => 1_700_000_000_000, 'eval-token', 'open')
    await harness.prepare()
    const response = await ask(harness.app, 'How much did they take in last year?', '')
    const body = (await response.json()) as { usage?: unknown }
    assert.equal(response.status, 200)
    assert.equal(body.usage, undefined)
  })
})

function readyApp(
  status: CompanyStatus = COMPANY_STATUS.ready,
  now: () => number = () => 1_700_000_000_000,
  evalToken = '',
  limit: 'open' | 'closed' = 'open',
) {
  const database = openMemoryDatabase()
  const companies = new CompanyRepository(database)
  const facts = new FactRepository(database)
  const buckets = new Map<string, ReturnType<typeof memoryCountStore>>()
  const deps: ApiDeps = {
    companies,
    facts,
    chunks: new ChunkRepository(database),
    entities: new EntityRepository(database),
    traces: new QuestionTraceRepository(database),
    adminToken: 'test-admin-token',
    webOrigin: 'https://web.example',
    adminOrigin: 'https://admin.example',
    now,
    ingest: { async start() { return false } },
    ingestQueue: { async start() { return true } },
    embedder: signalEmbedder,
    reranker: async (_question, passages) => passages,
    writer: { async write(request) { return { sentence: request.draft, inputTokens: 2, outputTokens: 3 } } },
    vectors: idleVectorIndex,
    evalToken,
    mcpToken: '',
    mcpPublicToken: '',
    limitQuestions: {
      consume(visitor, at, max) {
        if (limit === 'closed') {
          const refusal = { allowed: false as const, retryAfterSeconds: 60 }
          return Promise.resolve(refusal)
        }
        let bucket = buckets.get(visitor)
        if (bucket === undefined) {
          bucket = memoryCountStore()
          buckets.set(visitor, bucket)
        }
        const limitInput = { store: bucket, now: at, limit: max }
        return consumeQuestionLimit(limitInput)
      },
    },
  }
  return {
    app: createApp(deps),
    prepare: async () => {
      const pendingCompany = { id: 'apple-live', legalName: 'Apple Inc.', commonName: 'Apple Live', updatedAt: 1 }
      await companies.insertPending(pendingCompany)
      const companyStatus = { id: 'apple-live', status, failureReason: '', updatedAt: 2 }
      await companies.setStatus(companyStatus)
      await facts.replaceForCompany('apple-live', [
        {
          id: 'revenue-2024',
          companyId: 'apple-live',
          tag: 'us-gaap:Revenues',
          period: '2024-09-28',
          kind: FACT_KIND.annual,
          unit: 'USD',
          value: '391035000000',
          form: FORM.tenK,
          filingDate: '2024-11-01',
          archiveUrl: 'https://www.sec.gov/Archives/example',
        },
      ])
    },
  }
}

async function ask(
  app: ReturnType<typeof createApp>,
  question: string,
  evalToken = '',
  visitor = 'visitor-a',
): Promise<Response> {
  const payload = { question }
  const body = JSON.stringify(payload)
  const headers = {
    'Content-Type': 'application/json',
    'cf-connecting-ip': visitor,
    'x-eval-token': evalToken,
  }
  const init = { method: 'POST', headers, body }
  return app.request('http://localhost/api/v1/companies/apple-live/questions', init)
}
