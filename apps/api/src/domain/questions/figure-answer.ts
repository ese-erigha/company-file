import {
  FACT_KIND,
  FIGURE,
  FIGURE_TAGS,
  FILE_TYPE,
  FORM,
  ROUTE,
  STOP_SENTENCE,
  isOutOfScopeQuestion,
  type Figure,
  type Form,
} from 'company-file-domain'
import type { FactRecord, FactRepository } from 'db'

import { selectAnnualFact } from './select-period.ts'
import type { AnswerBody, Citation } from './answer-body.ts'

const LABEL: Record<Figure, string> = {
  [FIGURE.revenue]: 'Revenue',
  [FIGURE.cash]: 'Cash',
  [FIGURE.operatingCashFlow]: 'Operating cash flow',
  [FIGURE.stockBasedCompensation]: 'Stock-based compensation',
}

export function figureForQuestion(question: string): Figure | 'ratio' | null {
  const text = question.toLowerCase()
  if (text.includes('share of revenue') || (text.includes('stock') && text.includes('share'))) return 'ratio'
  if (isOperatingCashQuestion(text)) return FIGURE.operatingCashFlow
  if (text.includes('stock-based') || text.includes('stock based') || text.includes('compensation')) {
    return FIGURE.stockBasedCompensation
  }
  if (text.includes('cash')) return FIGURE.cash
  if (isRevenueQuestion(text)) return FIGURE.revenue
  return null
}

function isOperatingCashQuestion(text: string): boolean {
  if (text.includes('operating cash')) return true
  return text.includes('cash') && (text.includes('operation') || text.includes('generate'))
}

function isRevenueQuestion(text: string): boolean {
  return (
    text.includes('revenue') ||
    text.includes('take in') ||
    text.includes('bring in') ||
    text.includes('brought in') ||
    text.includes('sales')
  )
}

export async function answerFigure(input: {
  facts: FactRepository
  companyId: string
  question: string
}): Promise<AnswerBody> {
  if (isOutOfScopeQuestion(input.question)) return refuseAnswer()
  const figure = figureForQuestion(input.question)
  if (figure === null) return refuseAnswer()
  if (figure === 'ratio') return answerRatio(input.facts, input.companyId, input.question)
  const rows = await input.facts.listByTags(input.companyId, FIGURE_TAGS[figure])
  const selected = selectAnnualFact(rows, input.question)
  if (selected === null) return refuseAnswer()
  return {
    answer: `${LABEL[figure]} for ${selected.period} was ${selected.value} ${selected.unit}.`,
    route: ROUTE.figure,
    citations: [factCitation(figure, selected)],
  }
}

async function answerRatio(facts: FactRepository, companyId: string, question: string): Promise<AnswerBody> {
  const compensationRows = await facts.listByTags(companyId, FIGURE_TAGS.stockBasedCompensation)
  const revenueRows = await facts.listByTags(companyId, FIGURE_TAGS.revenue)
  const compensation = selectAnnualFact(compensationRows, question)
  const revenue = selectAnnualFact(revenueRows, question)
  if (compensation === null || revenue === null) return refuseAnswer()
  const compensationValue = Number(compensation.value)
  const revenueValue = Number(revenue.value)
  if (!Number.isFinite(compensationValue) || !Number.isFinite(revenueValue) || revenueValue === 0) return refuseAnswer()
  const share = compensationValue / revenueValue
  return {
    answer: `Stock-based compensation was ${share} of revenue. Compensation was ${compensation.value} ${compensation.unit}. Revenue was ${revenue.value} ${revenue.unit}.`,
    route: ROUTE.figure,
    citations: [
      factCitation(FIGURE.stockBasedCompensation, compensation),
      factCitation(FIGURE.revenue, revenue),
    ],
  }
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

export function refuseAnswer(): AnswerBody {
  return { answer: STOP_SENTENCE.refuse, route: ROUTE.refuse, citations: [] }
}
