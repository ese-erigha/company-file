import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { COMPANY_STATUS } from 'company-file-domain'
import { ChunkRepository, CompanyRepository, FactRepository } from 'db'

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
    adminToken: TOKEN,
    webOrigin: 'https://web.example',
    adminOrigin: 'https://admin.example',
    now: () => 50,
    ingest,
    embedder: signalEmbedder,
    vectors: idleVectorIndex,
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

  it('when a company is created, then the response is 201 and pending before any download, and a second start does not run again', async () => {
    const ingest = recordingIngest()
    const app = appWith(ingest)
    const first = await postCompany(app, 'New Filing Inc.', 'New Filing')
    const second = await postCompany(app, 'Other Filing Inc.', 'Other Filing')
    const created = (await first.json()) as { status: string; commonName: string }
    const listed = await app.request('http://localhost/api/v1/admin/companies', {
      headers: { Authorization: `Bearer ${TOKEN}` },
    })
    const list = (await listed.json()) as { companies: { status: string }[] }

    assert.equal(first.status, 201)
    assert.equal(created.status, COMPANY_STATUS.pending)
    assert.equal(ingest.downloaded, false)
    assert.deepEqual(ingest.starts, ['new-filing'])
    assert.equal(second.status, 201)
    assert.equal(list.companies.length, 17)
  })

  it('when retry runs while idle, then the company is pending and a workflow starts', async () => {
    const ingest = recordingIngest()
    const app = appWith(ingest)
    await postCompany(app, 'New Filing Inc.', 'New Filing')
    ingest.finish()
    const retry = await app.request('http://localhost/api/v1/admin/companies/new-filing/retries', {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: '{}',
    })
    const body = (await retry.json()) as { status: string }
    const blocked = await app.request('http://localhost/api/v1/admin/companies/new-filing/retries', {
      method: 'POST',
      headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
      body: '{}',
    })

    assert.equal(retry.status, 200)
    assert.equal(body.status, COMPANY_STATUS.pending)
    assert.equal(blocked.status, 200)
    assert.deepEqual(ingest.starts, ['new-filing', 'new-filing'])
  })
})

function postCompany(app: ReturnType<typeof createApp>, legalName: string, commonName: string) {
  return app.request('http://localhost/api/v1/admin/companies', {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ legalName, commonName }),
  })
}
