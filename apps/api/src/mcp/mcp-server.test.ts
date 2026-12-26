import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { COMPANY_STATUS, ERROR_CODE, FACT_KIND, FILE_TYPE, FORM, ROUTE, STOP_SENTENCE } from 'company-file-domain'
import {
  ChunkRepository,
  CompanyRepository,
  EntityRepository,
  FactRepository,
  QuestionTraceRepository,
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
      chunks: new ChunkRepository(database),
      entities: new EntityRepository(database),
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
      chunks: new ChunkRepository(database),
      entities: new EntityRepository(database),
      search,
      name: MCP_TOOL.searchHtml,
      args: { companyId: 'apple', question },
    }
    const tool = await callMcpTool(toolInput)

    assert.deepEqual(tool.citations, http.citations)
    assert.equal(tool.citations[0]?.location, 'Item 1A')
  })

  it('when the bearer token is missing, then the response is unauthorized', async () => {
    const app = createApp(depsWithToken('mcp-secret'))
    const payload = { jsonrpc: '2.0', id: 1, method: 'tools/call' }
    const body = JSON.stringify(payload)
    const init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }
    const response = await app.request('http://localhost/mcp', init)
    const result = (await response.json()) as { error: { code: string; message: string } }

    assert.equal(response.status, 401)
    assert.equal(result.error.code, ERROR_CODE.unauthorized)
    assert.equal(result.error.message, 'The MCP token is wrong.')
  })

  it('when the public token lists tools, then the limiter is not called', async () => {
    const limit = recordingLimit(true)
    const app = createApp(depsWithToken('mcp-secret', { mcpPublicToken: 'public-secret', limitQuestions: limit.gate }))
    const response = await postMcp(app, 'public-secret', 'tools/list')

    assert.equal(response.status, 200)
    assert.deepEqual(limit.visitors, [])
  })

  it('when the public token calls a tool under the cap, then the tool runs', async () => {
    const limit = recordingLimit(true)
    const app = createApp(depsWithToken('mcp-secret', { mcpPublicToken: 'public-secret', limitQuestions: limit.gate }))
    const params = { name: 'get_company', arguments: { name: 'Apple' } }
    const response = await postMcp(app, 'public-secret', 'tools/call', params)
    const result = (await response.json()) as { result: { route: string } }

    assert.equal(response.status, 200)
    assert.equal(result.result.route, 'company')
    assert.deepEqual(limit.visitors, ['mcp-public'])
  })

  it('when a tool returns, then the result includes MCP content', async () => {
    const app = createApp(depsWithToken('mcp-secret'))
    const params = { name: 'get_company', arguments: { name: 'Apple' } }
    const response = await postMcp(app, 'mcp-secret', 'tools/call', params)
    const result = (await response.json()) as {
      result: { content: { type: string; text: string }[]; isError: boolean; answer: string }
    }

    assert.equal(result.result.content[0]?.type, 'text')
    assert.equal(result.result.content[0]?.text, result.result.answer)
    assert.equal(result.result.isError, false)
  })

  it('when the name is unknown, then the tool returns the unknown-company sentence', async () => {
    const database = openMemoryDatabase()
    const toolInput = {
      companies: new CompanyRepository(database),
      facts: new FactRepository(database),
      chunks: new ChunkRepository(database),
      entities: new EntityRepository(database),
      search: searchOf([]),
      name: MCP_TOOL.getCompany,
      args: { name: 'Stripe' },
    }
    const tool = await callMcpTool(toolInput)

    assert.equal(tool.answer, STOP_SENTENCE.unknownCompany)
    assert.equal(tool.isError, true)
    assert.deepEqual(tool.companies, [])
  })

  it('when the company id is missing, then the figure tool returns the unknown-company sentence', async () => {
    const database = openMemoryDatabase()
    const toolInput = {
      companies: new CompanyRepository(database),
      facts: new FactRepository(database),
      chunks: new ChunkRepository(database),
      entities: new EntityRepository(database),
      search: searchOf([]),
      name: MCP_TOOL.getFigure,
      args: { companyId: 'stripe', question: 'How much did they take in last year?' },
    }
    const tool = await callMcpTool(toolInput)

    assert.equal(tool.answer, STOP_SENTENCE.unknownCompany)
    assert.equal(tool.isError, true)
    assert.deepEqual(tool.citations, [])
  })

  it('when the graph tool runs, then the citations match the hop answer', async () => {
    const database = openMemoryDatabase()
    const companies = await readyCompany(database)
    const chunks = new ChunkRepository(database)
    const entities = new EntityRepository(database)
    const itemOne: ChunkRecord = {
      id: 'apple:chunk:0',
      companyId: 'apple',
      fileType: FILE_TYPE.html,
      form: FORM.tenK,
      filingDate: '2024-11-01',
      location: 'Item 1',
      text: 'Apple sells devices.',
      archiveUrl: 'https://www.sec.gov/Archives/example',
    }
    const itemOneA: ChunkRecord = {
      ...itemOne,
      id: 'apple:chunk:1',
      location: 'Item 1A',
      text: 'Apple Inc. faces supply risk.',
    }
    await chunks.replaceForCompany('apple', [itemOne, itemOneA])
    await entities.replaceForCompany('apple', [
      { chunkId: itemOne.id, name: 'Apple', type: 'product' },
      { chunkId: itemOneA.id, name: 'Apple Inc.', type: 'product' },
    ])
    const search = searchOf([itemOne, itemOneA])
    const question = 'What risk does Item 1A state for the business Item 1 describes?'
    const toolInput = {
      companies,
      facts: new FactRepository(database),
      chunks,
      entities,
      search,
      name: MCP_TOOL.searchGraph,
      args: { companyId: 'apple', question },
    }
    const tool = await callMcpTool(toolInput)

    assert.equal(tool.route, ROUTE.graph)
    assert.equal(tool.citations[0]?.location, 'Item 1')
    assert.equal(tool.citations[1]?.location, 'Item 1A')
    assert.equal(tool.isError, false)
  })

  it('when tools are listed, then the graph tool is present', async () => {
    const app = createApp(depsWithToken('mcp-secret'))
    const response = await postMcp(app, 'mcp-secret', 'tools/list')
    const result = (await response.json()) as { result: { tools: { name: string }[] } }
    const names = result.result.tools.map((tool) => tool.name)

    assert.equal(names.includes(MCP_TOOL.searchGraph), true)
  })

  it('when the public token is over the hourly cap, then the response is 429', async () => {
    const limit = recordingLimit(false)
    const app = createApp(depsWithToken('mcp-secret', { mcpPublicToken: 'public-secret', limitQuestions: limit.gate }))
    const params = { name: 'get_company', arguments: { name: 'Apple' } }
    const response = await postMcp(app, 'public-secret', 'tools/call', params)
    const result = (await response.json()) as { error: { code: string } }

    assert.equal(response.status, 429)
    assert.equal(result.error.code, ERROR_CODE.rateLimited)
    assert.equal(response.headers.get('Retry-After'), '60')
  })

  it('when the operator token calls a tool, then the limiter is not called', async () => {
    const limit = recordingLimit(true)
    const app = createApp(depsWithToken('mcp-secret', { mcpPublicToken: 'public-secret', limitQuestions: limit.gate }))
    const params = { name: 'get_company', arguments: { name: 'Apple' } }
    const response = await postMcp(app, 'mcp-secret', 'tools/call', params)

    assert.equal(response.status, 200)
    assert.deepEqual(limit.visitors, [])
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

function postMcp(app: ReturnType<typeof createApp>, token: string, method: string, params?: unknown) {
  const payload = { jsonrpc: '2.0', id: 1, method, params }
  const init = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  }
  return app.request('http://localhost/mcp', init)
}

function recordingLimit(allowed: boolean): { gate: ApiDeps['limitQuestions']; visitors: string[] } {
  const visitors: string[] = []
  return {
    visitors,
    gate: {
      async consume(visitor) {
        visitors.push(visitor)
        if (!allowed) return { allowed: false, retryAfterSeconds: 60 }
        return { allowed: true }
      },
    },
  }
}

function depsWithToken(
  mcpToken: string,
  options?: { mcpPublicToken?: string; limitQuestions?: ApiDeps['limitQuestions'] },
): ApiDeps {
  const database = openMemoryDatabase()
  return {
    companies: new CompanyRepository(database),
    facts: new FactRepository(database),
    chunks: new ChunkRepository(database),
    entities: new EntityRepository(database),
    traces: new QuestionTraceRepository(database),
    adminToken: 'test-admin-token',
    webOrigin: 'https://web.example',
    adminOrigin: 'https://admin.example',
    now: () => 1,
    ingest: { async start() { return false } },
    ingestQueue: { async start() { return true } },
    embedder: signalEmbedder,
    reranker: async (_question, passages) => passages,
    writer: { async write(request) { return { sentence: request.draft, inputTokens: 0, outputTokens: 0 } } },
    vectors: idleVectorIndex,
    evalToken: '',
    mcpToken,
    mcpPublicToken: options?.mcpPublicToken ?? '',
    limitQuestions: options?.limitQuestions ?? { async consume() { return { allowed: true } } },
  }
}
