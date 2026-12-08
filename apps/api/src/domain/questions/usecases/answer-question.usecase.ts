import { FILE_TYPE, ROUTE, type FileType } from 'company-file-domain'
import type { CompanyRecord, Embedder, FactRepository } from 'db'

import type { AnswerBody } from '../answer-body.ts'
import { answerFigure, refuseAnswer } from '../figure-answer.ts'
import { citationFromChunk, type PassageSearch } from '../search-passages.ts'
import { routeQuestion } from './route-question.usecase.ts'

export async function answerQuestion(input: {
  company: CompanyRecord
  question: string
  facts: FactRepository
  search: PassageSearch
  embedder: Embedder
}): Promise<AnswerBody> {
  const route = await routeQuestion(input.question, input.embedder)
  if (route === ROUTE.figure) {
    const figureInput = { facts: input.facts, companyId: input.company.id, question: input.question }
    return answerFigure(figureInput)
  }
  if (route === ROUTE.html || route === ROUTE.pdf) {
    return answerFromPassages(input, route)
  }
  return refuseAnswer()
}

async function answerFromPassages(
  input: {
    company: CompanyRecord
    question: string
    search: PassageSearch
  },
  route: typeof ROUTE.html | typeof ROUTE.pdf,
): Promise<AnswerBody> {
  const fileType: FileType = route === ROUTE.pdf ? FILE_TYPE.pdf : FILE_TYPE.html
  const searchInput = {
    companyId: input.company.id,
    fileType,
    question: input.question,
  }
  const passages = await input.search.search(searchInput)
  const first = passages[0]
  if (first === undefined) return refuseAnswer()
  const citation = citationFromChunk(first)
  return {
    answer: citation.quote,
    route,
    citations: passages.map((row) => citationFromChunk(row)),
  }
}
