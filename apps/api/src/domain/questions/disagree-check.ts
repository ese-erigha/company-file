import { FACT_KIND, FIGURE, FIGURE_TAGS, FILE_TYPE, FORM, ROUTE, type Figure, type Form } from 'company-file-domain'
import type { ChunkRecord, FactRecord, FactRepository } from 'db'

import type { AnswerBody, Citation } from './answer-body.ts'
import { figureForQuestion } from './figure-answer.ts'
import { citationFromChunk } from './search-passages.ts'
import { fourDigitYear, selectAnnualFact } from './select-period.ts'

export async function applyDisagree(input: {
  body: AnswerBody
  question: string
  companyId: string
  facts: FactRepository
  pdfChunks: ChunkRecord[]
}): Promise<AnswerBody> {
  if (input.body.route === ROUTE.figure) return disagreeOnFigure(input)
  if (input.body.route === ROUTE.pdf) return disagreeOnPdf(input)
  return input.body
}

async function disagreeOnFigure(input: {
  body: AnswerBody
  question: string
  pdfChunks: ChunkRecord[]
}): Promise<AnswerBody> {
  const fact = input.body.citations[0]
  if (fact === undefined || fact.value === undefined || fact.unit === undefined || fact.period === undefined) {
    return input.body
  }
  const figure = figureForQuestion(input.question)
  const page = input.pdfChunks.find((chunk) => pageDisagrees(chunk.text, fact.value ?? '', fact.unit ?? '', fact.period ?? '', figure))
  if (page === undefined) return input.body
  return { answer: input.body.answer, route: input.body.route, citations: [...input.body.citations, citationFromChunk(page)] }
}

async function disagreeOnPdf(input: {
  body: AnswerBody
  question: string
  companyId: string
  facts: FactRepository
}): Promise<AnswerBody> {
  const figure = figureForQuestion(input.question)
  if (figure === null || figure === 'ratio') return input.body
  const rows = await input.facts.listByTags(input.companyId, FIGURE_TAGS[figure])
  const selected = selectAnnualFact(rows, input.question)
  const page = input.body.citations[0]
  if (selected === null || page === undefined) return input.body
  if (!pageDisagrees(page.quote, selected.value, selected.unit, selected.period, figure)) return input.body
  return {
    answer: input.body.answer,
    route: input.body.route,
    citations: [...input.body.citations, factCitation(figure, selected)],
  }
}

function pageDisagrees(
  text: string,
  factValue: string,
  unit: string,
  period: string,
  figure: Figure | 'ratio' | null,
): boolean {
  if (!statesFigure(text, figure)) return false
  const year = fourDigitYear(period)
  if (year !== null && !text.includes(year)) return false
  const clear = clearValue(text)
  if (clear === undefined) return false
  if (clear.unit !== unit) return true
  return clear.value !== digits(factValue)
}

function statesFigure(text: string, figure: Figure | 'ratio' | null): boolean {
  const lower = text.toLowerCase()
  if (figure === FIGURE.revenue || figure === null || figure === 'ratio') {
    return lower.includes('revenue') || lower.includes('net sales') || lower.includes('sales')
  }
  if (figure === FIGURE.cash) return lower.includes('cash')
  if (figure === FIGURE.operatingCashFlow) return lower.includes('operating') && lower.includes('cash')
  return lower.includes('compensation')
}

function clearValue(text: string): { value: string; unit: string } | undefined {
  const values = numbersIn(text)
  if (values.length !== 1) return undefined
  const unit = text.includes('$') || text.toLowerCase().includes('usd') || text.toLowerCase().includes('billion') ? 'USD' : ''
  if (unit === '') return undefined
  return { value: values[0] ?? '', unit }
}

function numbersIn(text: string): string[] {
  const matches = text.replaceAll(',', '').match(/\d+(?:\.\d+)?/g) ?? []
  return [...new Set(matches.map((value) => digits(value)).filter((value) => value.length >= 2 && !isYear(value)))]
}

function isYear(value: string): boolean {
  return /^(?:19|20)\d{2}$/.test(value)
}

function digits(value: string): string {
  return value.replaceAll(',', '').replace(/\.0+$/, '')
}

function factCitation(figure: Figure, fact: FactRecord): Citation {
  return {
    fileType: FILE_TYPE.json,
    form: asForm(fact.form),
    filingDate: fact.filingDate,
    location: `${figure}, ${fact.period}`,
    quote: fact.value,
    archiveUrl: fact.archiveUrl,
    tag: fact.tag,
    period: fact.period,
    kind: fact.kind === FACT_KIND.quarterly ? FACT_KIND.quarterly : FACT_KIND.annual,
    unit: fact.unit,
    value: fact.value,
  }
}

function asForm(value: string): Form {
  if (value === FORM.tenQ) return FORM.tenQ
  if (value === FORM.ars) return FORM.ars
  return FORM.tenK
}
