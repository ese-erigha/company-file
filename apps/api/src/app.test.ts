import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, it } from 'node:test'

import { ERROR_CODE } from 'company-file-domain'
import { ChunkRepository, CompanyRepository, EntityRepository, FactRepository, QuestionTraceRepository } from 'db'

import type { ApiDeps } from './api-deps.ts'
import { createApp } from './app.ts'
import { IngestLock } from './ingest-lock.ts'
import { openMemoryDatabase } from './open-memory.ts'
import { signalEmbedder } from './signal-embedder.ts'
import { idleVectorIndex } from './vectors/vector-index.ts'
import { consumeQuestionLimit, memoryCountStore, type CountStore } from './question-limit.ts'

const WEB_ORIGIN = 'https://web.example'
const ADMIN_ORIGIN = 'https://admin.example'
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

function buildDeps(ingest = recordingIngest(), store: CountStore = memoryCountStore()): ApiDeps & { ingest: ReturnType<typeof recordingIngest> } {
  const database = openMemoryDatabase()
  return {
    companies: new CompanyRepository(database),
    facts: new FactRepository(database),
    chunks: new ChunkRepository(database),
    entities: new EntityRepository(database),
    traces: new QuestionTraceRepository(database),
    adminToken: TOKEN,
    webOrigin: WEB_ORIGIN,
    adminOrigin: ADMIN_ORIGIN,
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
      consume(_visitor, now) {
        const limitInput = { store, now }
        return consumeQuestionLimit(limitInput)
      },
    },
  }
}

describe('api app', () => {
  it('when the scores are requested, then the body lists the counts and the golden questions', async () => {
    const response = await createApp(buildDeps()).request('http://localhost/api/v1/evals')
    const body = (await response.json()) as {
      about: string
      split: string
      publishedOn?: string
      subject?: string
      scores: { id: string; label: string; detail: string; value: number }[]
      questionsNote: string
      questions: { id: string; question: string }[]
      financebench: { hits: number; total: number; note: string }
    }
    const goldenPath = fileURLToPath(new URL('../../evals/golden/questions.jsonl', import.meta.url))
    const lines = readFileSync(goldenPath, 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as { id: string; question: string })

    const recall = body.scores.find((score) => score.id === 'recall')
    assert.equal(response.status, 200)
    assert.equal(body.subject, undefined)
    assert.equal(body.publishedOn, undefined)
    assert.equal(body.about.includes('about Microsoft'), true)
    assert.equal(body.about.includes('do not name Microsoft'), true)
    assert.equal(body.about.includes('passage'), false)
    assert.equal(body.split.includes('one part of the yearly form'), true)
    assert.equal(recall?.value, 0.893)
    assert.equal(recall !== undefined && recall.label.includes('passage'), false)
    assert.equal(recall !== undefined && recall.detail.includes('passage'), false)
    assert.equal(body.questionsNote.includes('before this page'), true)
    assert.equal(body.financebench.note.includes('passage'), false)
    assert.equal(body.scores.some((score) => score.id === 'precision'), true)
    assert.equal(body.financebench.hits, 3)
    assert.equal(body.financebench.total, 36)
    assert.deepEqual(
      body.questions.map((question) => question.id),
      lines.map((line) => line.id),
    )
    assert.deepEqual(
      body.questions.map((question) => question.question),
      lines.map((line) => line.question),
    )
  })

  it('when health is requested, then the body is ok', async () => {
    const response = await createApp(buildDeps()).request('http://localhost/health')
    assert.equal(response.status, 200)
    const health = { ok: true }
    assert.deepEqual(await response.json(), health)
  })

  it('when the path is an unknown api route, then the response is the error envelope', async () => {
    const response = await createApp(buildDeps()).request('http://localhost/api/v1/missing')
    const body = (await response.json()) as { error: { code: string; message: string } }
    assert.equal(response.status, 404)
    assert.equal(body.error.code, ERROR_CODE.notFound)
    assert.equal(typeof body.error.message, 'string')
  })

  it('when the request comes from the web or admin origin, then CORS allows it, and a third origin gets none', async () => {
    const app = createApp(buildDeps())
    const webInit = { headers: { Origin: WEB_ORIGIN } }
    const adminInit = { headers: { Origin: ADMIN_ORIGIN } }
    const otherInit = { headers: { Origin: 'https://other.example' } }
    const web = await app.request('http://localhost/health', webInit)
    const admin = await app.request('http://localhost/health', adminInit)
    const other = await app.request('http://localhost/health', otherInit)
    assert.equal(web.headers.get('access-control-allow-origin'), WEB_ORIGIN)
    assert.equal(admin.headers.get('access-control-allow-origin'), ADMIN_ORIGIN)
    assert.equal(other.headers.get('access-control-allow-origin'), null)
  })
})
