import {
  COMPANY_STATUS,
  ERROR_CODE,
  FILE_TYPE,
  QUESTION_GLOBAL_HOURLY_LIMIT,
  QUESTION_MAX_CHARS,
  STOP_SENTENCE,
} from 'company-file-domain'
import type { Hono } from 'hono'

import type { ApiDeps } from '../../api-deps.ts'
import { RequestError } from '../../http-error.ts'
import { answerQuestion, finishAnswer } from './usecases/answer-question.usecase.ts'
import { passageSearch } from './search-passages.ts'

export function registerQuestions(routes: Hono, deps: ApiDeps): void {
  routes.post('/:id/questions', async (c) => {
    const question = readQuestion(await readJson(c))
    if (question.length > QUESTION_MAX_CHARS) {
      throw new RequestError(400, ERROR_CODE.validationFailed, 'The question is too long.')
    }
    const company = await deps.companies.get(c.req.param('id'))
    if (company === undefined) {
      throw new RequestError(404, ERROR_CODE.notFound, 'This company does not exist.')
    }
    if (!skipsQuestionLimit(c.req.header(EVAL_HEADER), deps.evalToken)) {
      const decision = await allowQuestion(deps, visitorOf(c))
      if (!decision.allowed) {
        throw new RequestError(429, ERROR_CODE.rateLimited, 'Too many questions this hour.', decision.retryAfterSeconds)
      }
    }
    if (company.status === COMPANY_STATUS.processing) {
      throw new RequestError(409, ERROR_CODE.conflict, STOP_SENTENCE.processing)
    }
    if (company.status !== COMPANY_STATUS.ready) {
      const message = company.failureReason === '' ? STOP_SENTENCE.pending : company.failureReason
      throw new RequestError(409, ERROR_CODE.conflict, message)
    }
    const search = passageSearch(deps.chunks, deps.embedder, deps.vectors, deps.reranker)
    const graph = async () => {
      const mentions = await deps.entities.listByCompany(company.id)
      const chunks = await deps.chunks.listByCompany(company.id)
      return { mentions, chunks }
    }
    const pdfChunks = async () => deps.chunks.listByCompanyAndFileType(company.id, FILE_TYPE.pdf)
    const questionInput = {
      company,
      question,
      facts: deps.facts,
      search,
      embedder: deps.embedder,
      graph,
      pdfChunks,
    }
    const draft = await answerQuestion(questionInput)
    const started = deps.now()
    const finished = await finishAnswer(draft, question, deps.writer)
    const trace = {
      id: crypto.randomUUID(),
      companyId: company.id,
      question,
      route: finished.body.route,
      locations: JSON.stringify(finished.body.citations.map((citation) => citation.location)),
      answer: finished.body.answer,
      latencyMs: deps.now() - started,
      inputTokens: finished.inputTokens,
      outputTokens: finished.outputTokens,
      createdAt: deps.now(),
    }
    await deps.traces.insert(trace)
    if (skipsQuestionLimit(c.req.header(EVAL_HEADER), deps.evalToken)) {
      const evalBody = {
        ...finished.body,
        usage: { inputTokens: finished.inputTokens, outputTokens: finished.outputTokens },
      }
      return c.json(evalBody)
    }
    return c.json(finished.body)
  })
}

const EVAL_HEADER = 'x-eval-token'
const SITE_QUESTION_BUCKET = 'questions-site'

async function allowQuestion(deps: ApiDeps, visitor: string) {
  const now = deps.now()
  const personal = await deps.limitQuestions.consume(visitor, now)
  if (!personal.allowed) return personal
  return deps.limitQuestions.consume(SITE_QUESTION_BUCKET, now, QUESTION_GLOBAL_HOURLY_LIMIT)
}

function skipsQuestionLimit(header: string | undefined, token: string): boolean {
  const presented = header?.trim() ?? ''
  const expected = token.trim()
  return expected !== '' && presented === expected
}

function visitorOf(c: { req: { header(name: string): string | undefined } }): string {
  return c.req.header('cf-connecting-ip') ?? 'unknown'
}

async function readJson(c: { req: { json(): Promise<unknown> } }): Promise<unknown> {
  try {
    return await c.req.json()
  } catch {
    throw new RequestError(400, ERROR_CODE.validationFailed, 'The request is invalid.')
  }
}

function readQuestion(value: unknown): string {
  if (!isRecord(value) || typeof value.question !== 'string') {
    throw new RequestError(400, ERROR_CODE.validationFailed, 'The request is invalid.')
  }
  return value.question
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
