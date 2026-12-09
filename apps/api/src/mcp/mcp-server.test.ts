import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { COMPANY_STATUS, FACT_KIND, FILE_TYPE, FORM, STOP_SENTENCE } from 'company-file-domain'
import {
  ChunkRepository,
  CompanyRepository,
  EntityRepository,
  FactRepository,
  type ChunkRecord,
  type CompanyRecord,
  type NewFactRecord,
} from 'db'

import type { ApiDeps } from '../api-deps.ts'
import { createApp } from '../app.ts'
import { openMemoryDatabase } from '../open-memory.ts'
import { signalEmbedder } from '../signal-embedder.ts'
import { idleVectorIndex } from '../vectors/vector-index.ts'
import type { PassageQuery, PassageSearch } from '../domain/questions/search-passages.ts'
import { answerQuestion } from '../domain/questions/usecases/answer-question.usecase.ts'
import { callMcpTool, MCP_TOOL } from './mcp-server.ts'

const company: CompanyRecord = {
  id: 'apple',
  legalName: 'Apple Inc.',
  commonName: 'Apple',
  cik: '',
  status: COMPANY_STATUS.ready,
  failureReason: '',
  updatedAt: 1,
}

function revenue(period: string, value: string): NewFactRecord {
  return {
    id: `revenue-${period}`,
    companyId: 'apple',
    tag: 'us-gaap:Revenues',
    period,
    kind: FACT_KIND.annual,
    unit: 'USD',
    value,
    form: FORM.tenK,
    filingDate: '2024-11-01',
    archiveUrl: 'https://www.sec.gov/Archives/example',
  }
}

function searchOf(rows: ChunkRecord[]): PassageSearch & { calls: PassageQuery[] } {
  const calls: PassageQuery[] = []
  return {
    calls,
    async search(query) {
      calls.push(query)
      return rows.filter((row) => row.fileType === query.fileType && row.companyId === query.companyId)
    },
  }
}

describe('mcp tools', () => {
  it('when the figure tool runs, then the citations match the HTTP answer and search is not called', async () => {
    const database = openMemoryDatabase()
    const companies = await readyCompany(database)
    const facts = new FactRepository(database)
    await facts.replaceForCompany('apple', [revenue('2023-09-30', '383285000000'), revenue('2024-09-28', '391035000000')])
    const search = searchOf([])
    const question = 'How much did they take in last year?'
    const httpInput = { company, question, facts, search, embedder: signalEmbedder }
    const http = await answerQuestion(httpInput)
    const toolInput = {
      companies,
      facts,
      search,
      name: MCP_TOOL.getFigure,
      args: { companyId: 'apple', question },
    }
    const tool = await callMcpTool(toolInput)

    assert.equal(search.calls.length, 0)
    assert.deepEqual(tool.citations, http.citations)
  })

  it('when the html tool runs, then the citations match the HTTP answer', async () => {
    const database = openMemoryDatabase()
    const companies = await readyCompany(database)
    const facts = new FactRepository(database)
    const chunk: ChunkRecord = {
      id: 'apple-risk',
      companyId: 'apple',
      fileType: FILE_TYPE.html,
      form: FORM.tenK,
      filingDate: '2024-11-01',
      location: 'Item 1A',
      text: 'The risks include supply delays.',
      archiveUrl: 'https://www.sec.gov/Archives/example',
    }
    const search = searchOf([chunk])
    const question = 'What risks does the company face?'
    const httpInput = { company, question, facts, search, embedder: signalEmbedder }
    const http = await answerQuestion(httpInput)
    const toolInput = {
      companies,
      facts,
      search,
      name: MCP_TOOL.searchHtml,
      args: { companyId: 'apple', question },
    }
    const tool = await callMcpTool(toolInput)

    assert.deepEqual(tool.citations, http.citations)
    assert.equal(tool.citations[0]?.location, 'Item 1A')
  })

  it('when the token is missing, then the response has no citation', async () => {
    const app = createApp(depsWithToken('mcp-secret'))
    const payload = { jsonrpc: '2.0', id: 1, method: 'tools/call' }
    const body = JSON.stringify(payload)
    const init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }
    const response = await app.request('http://localhost/mcp', init)
    const result = (await response.json()) as { result: { answer: string; citations: unknown[] } }

    assert.equal(response.status, 200)
    assert.equal(result.result.answer, STOP_SENTENCE.refuse)
    assert.deepEqual(result.result.citations, [])
  })

  it('when the secret is missing, then the tool route is rejected and health stays up', async () => {
    const app = createApp(depsWithToken(''))
    const payload = { jsonrpc: '2.0', id: 1, method: 'tools/call' }
    const body = JSON.stringify(payload)
    const init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }
    const rejected = await app.request('http://localhost/mcp', init)
    const health = await app.request('http://localhost/health')

    assert.equal(rejected.status, 401)
    assert.equal(health.status, 200)
  })
})

async function readyCompany(database: ReturnType<typeof openMemoryDatabase>): Promise<CompanyRepository> {
  const companies = new CompanyRepository(database)
  const ready = { id: 'apple', status: COMPANY_STATUS.ready, failureReason: '', updatedAt: 2 }
  await companies.setStatus(ready)
  return companies
}

function depsWithToken(mcpToken: string): ApiDeps {
  const database = openMemoryDatabase()
  return {
    companies: new CompanyRepository(database),
    facts: new FactRepository(database),
    chunks: new ChunkRepository(database),
    entities: new EntityRepository(database),
    adminToken: 'test-admin-token',
    webOrigin: 'https://web.example',
    adminOrigin: 'https://admin.example',
    now: () => 1,
    ingest: { async start() { return false } },
    ingestQueue: { async start() { return true } },
    embedder: signalEmbedder,
    reranker: async (_question, passages) => passages,
    writer: { async write(request) { return request.draft } },
    vectors: idleVectorIndex,
    limitQuestions: { async consume() { return { allowed: true } } },
    evalToken: '',
    mcpToken,
  }
}
