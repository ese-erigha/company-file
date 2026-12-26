import { FILE_TYPE, ROUTE, isOutOfScopeQuestion, type FileType } from 'company-file-domain'
import type { CompanyRecord, Embedder, FactRepository } from 'db'

import type { ChunkRecord, StoredMention } from 'db'

import type { AnswerBody } from '../answer-body.ts'
import { applyDisagree } from '../disagree-check.ts'
import { answerFigure, refuseAnswer } from '../figure-answer.ts'
import { answerMetric } from '../metric-answer.ts'
import { hopAnswer } from '../graph-hop.ts'
import { citationFromChunk, type PassageSearch } from '../search-passages.ts'
import { routeQuestion } from './route-question.usecase.ts'

export type AnswerRequest = {
  question: string
  draft: string
  passages: string[]
}

export type WrittenAnswer = {
  sentence: string
  inputTokens: number
  outputTokens: number
}

export type AnswerWriter = {
  write(request: AnswerRequest): Promise<WrittenAnswer>
}

export type FinishedAnswer = {
  body: AnswerBody
  inputTokens: number
  outputTokens: number
}

export async function finishAnswer(body: AnswerBody, question: string, writer?: AnswerWriter): Promise<FinishedAnswer> {
  const empty = { body, inputTokens: 0, outputTokens: 0 }
  if (writer === undefined || body.route === ROUTE.refuse) return empty
  const request = {
    question,
    draft: body.answer,
    passages: body.citations.map((citation) => citation.quote),
  }
  const written = await writer.write(request)
  const sentence = written.sentence.trim()
  const usage = { inputTokens: written.inputTokens, outputTokens: written.outputTokens }
  if (sentence === '' || !keepsStoredValues(body, sentence)) return { body, ...usage }
  return { body: { answer: sentence, route: body.route, citations: body.citations }, ...usage }
}

function keepsStoredValues(body: AnswerBody, sentence: string): boolean {
  if (body.route !== ROUTE.figure) return true
  const values = body.citations.flatMap((citation) => {
    const value = citation.value
    return value === undefined || value === '' ? [] : [value]
  })
  return values.every((value) => sentence.includes(value))
}

export async function answerQuestion(input: {
  company: CompanyRecord
  question: string
  facts: FactRepository
  search: PassageSearch
  embedder: Embedder
  graph?: () => Promise<{ mentions: StoredMention[]; chunks: ChunkRecord[] }>
  pdfChunks?: () => Promise<ChunkRecord[]>
}): Promise<AnswerBody> {
  if (isOutOfScopeQuestion(input.question)) return refuseAnswer()
  const metric = await answerMetric({
    facts: input.facts,
    companyId: input.company.id,
    question: input.question,
  })
  if (metric.route !== ROUTE.refuse) {
    const pdfChunks = input.pdfChunks === undefined ? [] : await input.pdfChunks()
    return applyDisagree({
      body: metric,
      question: input.question,
      companyId: input.company.id,
      facts: input.facts,
      pdfChunks,
    })
  }
  const route = await routeQuestion(input.question, input.embedder)
  const draft = await draftAnswer(input, route)
  if (input.pdfChunks === undefined) return draft
  const pdfChunks = await input.pdfChunks()
  const disagreeInput = {
    body: draft,
    question: input.question,
    companyId: input.company.id,
    facts: input.facts,
    pdfChunks,
  }
  return applyDisagree(disagreeInput)
}

async function draftAnswer(
  input: {
    company: CompanyRecord
    question: string
    facts: FactRepository
    search: PassageSearch
    embedder: Embedder
    graph?: () => Promise<{ mentions: StoredMention[]; chunks: ChunkRecord[] }>
  },
  route: string,
): Promise<AnswerBody> {
  if (route === ROUTE.graph) {
    const loaded = input.graph === undefined ? { mentions: [], chunks: [] } : await input.graph()
    const hopInput = {
      companyId: input.company.id,
      question: input.question,
      search: input.search,
      mentions: loaded.mentions,
      chunks: loaded.chunks,
    }
    return hopAnswer(hopInput)
  }
  if (route === ROUTE.figure) {
    const figureInput = { facts: input.facts, companyId: input.company.id, question: input.question }
    return answerFigure(figureInput)
  }
  if (route === ROUTE.html || route === ROUTE.pdf) {
    const fileType: FileType = route === ROUTE.pdf ? FILE_TYPE.pdf : FILE_TYPE.html
    const searchInput = {
      company: input.company,
      question: input.question,
      fileType,
      search: input.search,
    }
    return searchAnswer(searchInput)
  }
  return refuseAnswer()
}

export async function searchAnswer(input: {
  company: CompanyRecord
  question: string
  fileType: FileType
  search: PassageSearch
}): Promise<AnswerBody> {
  const route = input.fileType === FILE_TYPE.pdf ? ROUTE.pdf : ROUTE.html
  const searchInput = {
    companyId: input.company.id,
    fileType: input.fileType,
    question: input.question,
  }
  let passages = await input.search.search(searchInput)
  if (passages.length === 0 && input.fileType === FILE_TYPE.pdf) {
    const htmlInput = { companyId: input.company.id, fileType: FILE_TYPE.html, question: input.question }
    passages = await input.search.search(htmlInput)
  }
  const first = passages[0]
  if (first === undefined) return refuseAnswer()
  const citation = citationFromChunk(first)
  const citations = passages.map((row) => citationFromChunk(row))
  return { answer: citation.quote, route, citations }
}
