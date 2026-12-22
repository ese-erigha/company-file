import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { COMPANY_STATUS } from 'company-file-domain'
import { ChunkRepository, CompanyRepository, EntityRepository, FactRepository, QuestionTraceRepository } from 'db'

import type { ApiDeps } from '../../api-deps.ts'
import { createApp } from '../../app.ts'
import { IngestLock } from '../../ingest-lock.ts'
import { openMemoryDatabase } from '../../open-memory.ts'
import { signalEmbedder } from '../../signal-embedder.ts'
import { idleVectorIndex } from '../../vectors/vector-index.ts'

const TOKEN = 'test-admin-token'

function recordingIngest() {
  const lock = new IngestLock()
  const starts: string[] = []
  return {
    starts,
    downloaded: false,
    async start(companyId: string) {
      if (!lock.tryStart()) return false
      starts.push(companyId)
      return true
    },
    finish() {
      lock.finish()
    },
  }
}

function appWith(ingest: ReturnType<typeof recordingIngest>) {
  const database = openMemoryDatabase()
  const deps: ApiDeps = {
    companies: new CompanyRepository(database),
    facts: new FactRepository(database),
    chunks: new ChunkRepository(database),
    entities: new EntityRepository(database),
    traces: new QuestionTraceRepository(database),
    adminToken: TOKEN,
    webOrigin: 'https://web.example',
    adminOrigin: 'https://admin.example',
    now: () => 50,
    ingest,
    ingestQueue: { async start() { return true } },
    embedder: signalEmbedder,
    reranker: async (_question, passages) => passages,
    writer: { async write(request) { return { sentence: request.draft, inputTokens: 0, outputTokens: 0 } } },
    vectors: idleVectorIndex,
    evalToken: '',
    mcpToken: '',
    mcpPublicToken: '',
    limitQuestions: {
      async consume() {
        return { allowed: true }
      },
    },
  }
  return createApp(deps)
}

describe('admin companies', () => {
  it('when the admin token is missing, then the response is 401', async () => {
    const response = await appWith(recordingIngest()).request('http://localhost/api/v1/admin/companies')
    const body = (await response.json()) as { error: { code: string } }
    assert.equal(response.status, 401)
    assert.equal(body.error.code, 'unauthorized')
  })

  it('when a company is created, then the response is 201 and processing before the download ends, and a second start does not run again', async () => {
    const ingest = recordingIngest()
    const app = appWith(ingest)
    const first = await postCompany(app, 'New Filing Inc.', 'New Filing')
    const second = await postCompany(app, 'Other Filing Inc.', 'Other Filing')
    const created = (await first.json()) as { status: string; commonName: string }
    const listInit = { headers: { Authorization: `Bearer ${TOKEN}` } }
    const listed = await app.request('http://localhost/api/v1/admin/companies', listInit)
    const list = (await listed.json()) as { companies: { status: string }[] }

    assert.equal(first.status, 201)
    assert.equal(created.status, COMPANY_STATUS.processing)
    assert.equal(ingest.downloaded, false)
    assert.deepEqual(ingest.starts, ['new-filing'])
    assert.equal(second.status, 201)
    assert.equal(list.companies.length, 17)
  })

  it('when retry runs while idle, then the company is processing and a workflow starts', async () => {
    const ingest = recordingIngest()
    const app = appWith(ingest)
    await postCompany(app, 'New Filing Inc.', 'New Filing')
    ingest.finish()
    const body = '{}'
    const init = {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body,
    }
    const retry = await app.request('http://localhost/api/v1/admin/companies/new-filing/retries', init)
    const retryBody = (await retry.json()) as { status: string }
    const blocked = await app.request('http://localhost/api/v1/admin/companies/new-filing/retries', init)

    assert.equal(retry.status, 200)
    assert.equal(retryBody.status, COMPANY_STATUS.processing)
    assert.equal(blocked.status, 200)
    assert.deepEqual(ingest.starts, ['new-filing', 'new-filing'])
  })

  it('when the queue is requested, then a ready company stays out of the queue', async () => {
    const harness = queueHarness()
    const ready = { id: 'microsoft', status: COMPANY_STATUS.ready, failureReason: '', updatedAt: 2 }
    await harness.companies.setStatus(ready)
    const body = '{}'
    const init = {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body,
    }

    const response = await harness.app.request('http://localhost/api/v1/admin/companies/queues', init)
    const payload = (await response.json()) as { companyIds: string[] }

    assert.equal(response.status, 200)
    assert.equal(payload.companyIds.includes('microsoft'), false)
    assert.equal(payload.companyIds.includes('apple'), true)
    assert.deepEqual(harness.queued, [payload.companyIds])
  })
})

function queueHarness() {
  const database = openMemoryDatabase()
  const companies = new CompanyRepository(database)
  const queued: string[][] = []
  const deps: ApiDeps = {
    companies,
    facts: new FactRepository(database),
    chunks: new ChunkRepository(database),
    entities: new EntityRepository(database),
    traces: new QuestionTraceRepository(database),
    adminToken: TOKEN,
    webOrigin: 'https://web.example',
    adminOrigin: 'https://admin.example',
    now: () => 50,
    ingest: recordingIngest(),
    ingestQueue: {
      async start(companyIds: string[]) {
        queued.push(companyIds)
        return true
      },
    },
    embedder: signalEmbedder,
    reranker: async (_question, passages) => passages,
    writer: { async write(request) { return { sentence: request.draft, inputTokens: 0, outputTokens: 0 } } },
    vectors: idleVectorIndex,
    evalToken: '',
    mcpToken: '',
    mcpPublicToken: '',
    limitQuestions: {
      async consume() {
        return { allowed: true }
      },
    },
  }
  return { app: createApp(deps), companies, queued }
}

function postCompany(app: ReturnType<typeof createApp>, legalName: string, commonName: string) {
  const companyNames = { legalName, commonName }
  const body = JSON.stringify(companyNames)
  const init = {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body,
  }
  return app.request('http://localhost/api/v1/admin/companies', init)
}
