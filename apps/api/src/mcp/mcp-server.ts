import { COMPANY_STATUS, ERROR_CODE, FILE_TYPE, ROUTE, STOP_SENTENCE, type FileType } from 'company-file-domain'
import type { ChunkRepository, CompanyRecord, CompanyRepository, EntityRepository, FactRepository } from 'db'
import type { Hono } from 'hono'

import type { ApiDeps } from '../api-deps.ts'
import { RequestError } from '../http-error.ts'
import type { AnswerBody, Citation } from '../domain/questions/answer-body.ts'
import { applyDisagree } from '../domain/questions/disagree-check.ts'
import { answerFigure, refuseAnswer } from '../domain/questions/figure-answer.ts'
import { hopAnswer } from '../domain/questions/graph-hop.ts'
import type { PassageSearch } from '../domain/questions/search-passages.ts'
import { passageSearch } from '../domain/questions/search-passages.ts'
import { finishAnswer, searchAnswer } from '../domain/questions/usecases/answer-question.usecase.ts'
import type { AnswerWriter } from '../domain/questions/usecases/answer-question.usecase.ts'

export const MCP_TOOL = {
  getCompany: 'get_company',
  getFigure: 'get_figure',
  searchHtml: 'search_html',
  searchPdf: 'search_pdf',
  searchGraph: 'search_graph',
} as const

const TOOL_ROUTE = {
  company: 'company',
} as const

export type McpCompany = {
  id: string
  legalName: string
  commonName: string
  status: string
}

export type McpToolResult = {
  answer: string
  route: string
  citations: Citation[]
  companies: McpCompany[]
}

export type McpCallResult = McpToolResult & {
  content: { type: 'text'; text: string }[]
  structuredContent: McpToolResult
  isError: boolean
}

type ToolCall = {
  companies: CompanyRepository
  facts: FactRepository
  chunks: ChunkRepository
  entities: EntityRepository
  search: PassageSearch
  writer?: AnswerWriter
  name: string
  args: Record<string, unknown>
}

const NO_COMPANIES: McpCompany[] = []
const MCP_PUBLIC_BUCKET = 'mcp-public'
const TOKEN_MISSING = 'The MCP token is not set.'
const TOKEN_WRONG = 'The MCP token is wrong.'

type McpAccess = 'operator' | 'public'

export function registerMcp(app: Hono, deps: ApiDeps): void {
  app.post('/mcp', async (c) => {
    const access = readMcpAccess(c.req.header('Authorization'), deps)
    const payload = await readRpc(c)
    if (access === 'public' && payload.method === 'tools/call') await consumePublicCall(deps)
    const search = passageSearch(deps.chunks, deps.embedder, deps.vectors, deps.reranker)
    const call = {
      companies: deps.companies,
      facts: deps.facts,
      chunks: deps.chunks,
      entities: deps.entities,
      search,
      writer: deps.writer,
      id: payload.id,
      method: payload.method,
      params: payload.params,
    }
    const body = await dispatchMcp(call)
    return c.json(body)
  })
}

export async function callMcpTool(input: ToolCall): Promise<McpCallResult> {
  if (input.name === MCP_TOOL.getCompany) return getCompany(input.companies, input.args)
  if (input.name === MCP_TOOL.getFigure) return getFigure(input)
  if (input.name === MCP_TOOL.searchHtml) return searchFile(input, FILE_TYPE.html)
  if (input.name === MCP_TOOL.searchPdf) return searchFile(input, FILE_TYPE.pdf)
  if (input.name === MCP_TOOL.searchGraph) return searchGraph(input)
  return wrap(toolResult(refuseAnswer(), NO_COMPANIES), true)
}

async function dispatchMcp(input: {
  companies: CompanyRepository
  facts: FactRepository
  chunks: ChunkRepository
  entities: EntityRepository
  search: PassageSearch
  writer?: AnswerWriter
  id: unknown
  method: string
  params: unknown
}): Promise<Record<string, unknown>> {
  if (input.method === 'initialize') return rpcResult(input.id, serverInfo())
  if (input.method === 'tools/list') return rpcResult(input.id, toolList())
  if (input.method !== 'tools/call') return rpcResult(input.id, wrap(toolResult(refuseAnswer(), NO_COMPANIES), true))
  const params = asRecord(input.params)
  const toolCall = {
    companies: input.companies,
    facts: input.facts,
    chunks: input.chunks,
    entities: input.entities,
    search: input.search,
    writer: input.writer,
    name: textField(params, 'name'),
    args: asRecord(params.arguments),
  }
  const result = await callMcpTool(toolCall)
  return rpcResult(input.id, result)
}

async function getCompany(companies: CompanyRepository, args: Record<string, unknown>): Promise<McpCallResult> {
  const rows = await companies.findByName(textField(args, 'name'))
  const views = rows.map(companyView)
  const first = views[0]
  if (first === undefined) return wrap(unknownCompany(), true)
  const result = {
    answer: first.commonName,
    route: TOOL_ROUTE.company,
    citations: [],
    companies: views,
  }
  return wrap(result)
}

async function getFigure(input: ToolCall): Promise<McpCallResult> {
  const ready = await readyCompany(input.companies, input.args)
  if (ready.stop !== undefined) return wrap(ready.stop, true)
  const figureInput = {
    facts: input.facts,
    companyId: ready.company.id,
    question: textField(input.args, 'question'),
  }
  const draft = await answerFigure(figureInput)
  const pdfChunks = await input.chunks.listByCompanyAndFileType(ready.company.id, FILE_TYPE.pdf)
  const checked = await applyDisagree({
    body: draft,
    question: figureInput.question,
    companyId: ready.company.id,
    facts: input.facts,
    pdfChunks,
  })
  const finished = await finishAnswer(checked, figureInput.question, input.writer)
  return wrap(toolResult(finished.body, NO_COMPANIES))
}

async function searchFile(input: ToolCall, fileType: FileType): Promise<McpCallResult> {
  const ready = await readyCompany(input.companies, input.args)
  if (ready.stop !== undefined) return wrap(ready.stop, true)
  const searchInput = {
    company: ready.company,
    question: textField(input.args, 'question'),
    fileType,
    search: input.search,
  }
  const draft = await searchAnswer(searchInput)
  const pdfChunks = await input.chunks.listByCompanyAndFileType(ready.company.id, FILE_TYPE.pdf)
  const checked = await applyDisagree({
    body: draft,
    question: searchInput.question,
    companyId: ready.company.id,
    facts: input.facts,
    pdfChunks,
  })
  const finished = await finishAnswer(checked, searchInput.question, input.writer)
  return wrap(toolResult(finished.body, NO_COMPANIES))
}

async function searchGraph(input: ToolCall): Promise<McpCallResult> {
  const ready = await readyCompany(input.companies, input.args)
  if (ready.stop !== undefined) return wrap(ready.stop, true)
  const mentions = await input.entities.listByCompany(ready.company.id)
  const chunks = await input.chunks.listByCompany(ready.company.id)
  const hopInput = {
    companyId: ready.company.id,
    question: textField(input.args, 'question'),
    search: input.search,
    mentions,
    chunks,
  }
  const draft = await hopAnswer(hopInput)
  const finished = await finishAnswer(draft, hopInput.question, input.writer)
  return wrap(toolResult(finished.body, NO_COMPANIES))
}

type ReadyLookup =
  | { company: CompanyRecord; stop: undefined }
  | { company: undefined; stop: McpToolResult }

async function readyCompany(companies: CompanyRepository, args: Record<string, unknown>): Promise<ReadyLookup> {
  const company = await companies.get(textField(args, 'companyId'))
  if (company === undefined) return { company: undefined, stop: unknownCompany() }
  if (company.status === COMPANY_STATUS.processing) {
    return { company: undefined, stop: stopResult(STOP_SENTENCE.processing) }
  }
  if (company.status !== COMPANY_STATUS.ready) {
    const message = company.failureReason === '' ? STOP_SENTENCE.pending : company.failureReason
    return { company: undefined, stop: stopResult(message) }
  }
  return { company, stop: undefined }
}

function readMcpAccess(header: string | undefined, deps: ApiDeps): McpAccess {
  const operator = deps.mcpToken.trim()
  const publicToken = deps.mcpPublicToken.trim()
  if (operator === '' && publicToken === '') {
    throw new RequestError(401, ERROR_CODE.unauthorized, TOKEN_MISSING)
  }
  if (operator !== '' && header === `Bearer ${operator}`) return 'operator'
  if (publicToken !== '' && header === `Bearer ${publicToken}`) return 'public'
  throw new RequestError(401, ERROR_CODE.unauthorized, TOKEN_WRONG)
}

async function consumePublicCall(deps: ApiDeps): Promise<void> {
  const decision = await deps.limitQuestions.consume(MCP_PUBLIC_BUCKET, deps.now())
  if (decision.allowed) return
  throw new RequestError(429, ERROR_CODE.rateLimited, 'Too many questions this hour.', decision.retryAfterSeconds)
}

function toolResult(body: AnswerBody, companies: McpCompany[]): McpToolResult {
  return {
    answer: body.answer,
    route: body.route,
    citations: body.citations,
    companies,
  }
}

function unknownCompany(): McpToolResult {
  return stopResult(STOP_SENTENCE.unknownCompany)
}

function stopResult(answer: string): McpToolResult {
  return {
    answer,
    route: ROUTE.refuse,
    citations: [],
    companies: NO_COMPANIES,
  }
}

function wrap(result: McpToolResult, isError = false): McpCallResult {
  return {
    ...result,
    content: [{ type: 'text', text: result.answer }],
    structuredContent: result,
    isError,
  }
}

function companyView(row: { id: string; legalName: string; commonName: string; status: string }): McpCompany {
  return {
    id: row.id,
    legalName: row.legalName,
    commonName: row.commonName,
    status: row.status,
  }
}

function serverInfo(): Record<string, unknown> {
  const info = { name: 'company-file', version: '1' }
  const capabilities = { tools: {} }
  return { protocolVersion: '2024-11-05', capabilities, serverInfo: info }
}

function toolList(): Record<string, unknown> {
  const tools = [
    toolSpec(MCP_TOOL.getCompany, 'name'),
    toolSpec(MCP_TOOL.getFigure, 'companyId'),
    toolSpec(MCP_TOOL.searchHtml, 'companyId'),
    toolSpec(MCP_TOOL.searchPdf, 'companyId'),
    toolSpec(MCP_TOOL.searchGraph, 'companyId'),
  ]
  return { tools }
}

function toolSpec(name: string, field: string): Record<string, unknown> {
  const properties = { [field]: { type: 'string' }, question: { type: 'string' } }
  const schema = { type: 'object', properties }
  return { name, inputSchema: schema }
}

function rpcResult(id: unknown, result: unknown): Record<string, unknown> {
  return { jsonrpc: '2.0', id, result }
}

async function readRpc(c: { req: { json(): Promise<unknown> } }): Promise<{ id: unknown; method: string; params: unknown }> {
  try {
    const body = asRecord(await c.req.json())
    return { id: body.id ?? null, method: textField(body, 'method'), params: body.params }
  } catch {
    throw new RequestError(400, ERROR_CODE.validationFailed, 'The request is invalid.')
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return {}
  return value as Record<string, unknown>
}

function textField(record: Record<string, unknown>, name: string): string {
  const value = record[name]
  return typeof value === 'string' ? value : ''
}
