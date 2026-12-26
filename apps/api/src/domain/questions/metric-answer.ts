import { FACT_KIND, FILE_TYPE, FORM, ROUTE, type Form } from 'company-file-domain'
import type { FactRecord, FactRepository } from 'db'

import type { AnswerBody, Citation } from './answer-body.ts'
import { refuseAnswer } from './figure-answer.ts'
import { fourDigitYear } from './select-period.ts'

const TAGS = {
  revenue: [
    'us-gaap:Revenues',
    'us-gaap:RevenueFromContractWithCustomerExcludingAssessedTax',
    'us-gaap:SalesRevenueNet',
  ],
  cogs: ['us-gaap:CostOfRevenue', 'us-gaap:CostOfGoodsAndServicesSold', 'us-gaap:CostOfGoodsSold'],
  inventory: ['us-gaap:InventoryNet'],
  payables: ['us-gaap:AccountsPayableCurrent', 'us-gaap:AccountsPayable'],
  netIncome: ['us-gaap:NetIncomeLoss', 'us-gaap:NetIncomeLossAvailableToCommonStockholdersBasic'],
  assets: ['us-gaap:Assets'],
  capex: ['us-gaap:PaymentsToAcquirePropertyPlantAndEquipment', 'us-gaap:PaymentsToAcquireProductiveAssets'],
  depreciation: [
    'us-gaap:DepreciationDepletionAndAmortization',
    'us-gaap:DepreciationAndAmortization',
    'us-gaap:Depreciation',
  ],
  operatingIncome: ['us-gaap:OperatingIncomeLoss'],
  debt: ['us-gaap:LongTermDebt', 'us-gaap:LongTermDebtNoncurrent', 'us-gaap:DebtCurrent'],
  dividends: ['us-gaap:PaymentsOfDividends', 'us-gaap:PaymentsOfDividendsCommonStock'],
} as const

export async function answerMetric(input: {
  facts: FactRepository
  companyId: string
  question: string
}): Promise<AnswerBody> {
  const text = input.question.toLowerCase()
  if (text.includes('cogs') && text.includes('margin')) return ratioAnswer(input, 'cogsMargin')
  if (text.includes('days payable') || text.includes('(dpo)')) return ratioAnswer(input, 'dpo')
  if (text.includes('return on assets') || text.includes('(roa)')) return ratioAnswer(input, 'roa')
  if (text.includes('dividend payout')) return ratioAnswer(input, 'payout')
  if (text.includes('inventory') && (text.includes('sold') || text.includes('turnover'))) return ratioAnswer(input, 'turnover')
  if (text.includes('ebitda') && text.includes('margin')) return ratioAnswer(input, 'ebitdaMargin')
  if (text.includes('ebitda') && text.includes('capex')) return ratioAnswer(input, 'ebitdaCapex')
  if (text.includes('operating income') && text.includes('margin')) return ratioAnswer(input, 'operatingMargin')
  if (text.includes('year-over-year change in revenue')) return ratioAnswer(input, 'revenueChange')
  if (text.includes('cogs')) return factAnswer(input, 'cogs', 'COGS')
  if (text.includes('net income')) return factAnswer(input, 'netIncome', 'Net income')
  if (text.includes('capital expenditure') || text.includes('capex')) return factAnswer(input, 'capex', 'Capital expenditure')
  if (text.includes('debt') && (text.includes('fy2023') || text.includes('fy2022') || text.includes('increased'))) {
    return debtChange(input)
  }
  return refuseAnswer()
}

async function factAnswer(
  input: { facts: FactRepository; companyId: string; question: string },
  key: keyof typeof TAGS,
  label: string,
): Promise<AnswerBody> {
  const fact = await loadFact(input, key)
  if (fact === null) return refuseAnswer()
  return figureBody(`${label} for ${fact.period} was ${scaled(fact.value, input.question)} ${fact.unit}.`, [factCitation(label, fact)])
}

async function ratioAnswer(
  input: { facts: FactRepository; companyId: string; question: string },
  kind: string,
): Promise<AnswerBody> {
  const year = fourDigitYear(input.question)
  if (year === null) return refuseAnswer()
  if (kind === 'cogsMargin') return marginAnswer(input, 'cogs', 'revenue', 'COGS margin')
  if (kind === 'operatingMargin') return changeMargin(input, 'operatingIncome', 'revenue', 'Operating income margin')
  if (kind === 'ebitdaMargin') return ebitdaMargin(input)
  if (kind === 'ebitdaCapex') return ebitdaCapex(input)
  if (kind === 'payout') return payout(input)
  if (kind === 'turnover') return turnover(input)
  if (kind === 'roa') return roa(input)
  if (kind === 'dpo') return dpo(input)
  if (kind === 'revenueChange') return revenueChange(input)
  return refuseAnswer()
}

async function marginAnswer(
  input: { facts: FactRepository; companyId: string; question: string },
  top: keyof typeof TAGS,
  bottom: keyof typeof TAGS,
  label: string,
): Promise<AnswerBody> {
  const first = await loadFact(input, top)
  const second = await loadFact(input, bottom)
  if (first === null || second === null || Number(second.value) === 0) return refuseAnswer()
  const margin = (Number(first.value) / Number(second.value)) * 100
  return figureBody(`${label} for ${first.period} was ${margin.toFixed(1)} percent.`, [factCitation(label, first), factCitation('Revenue', second)])
}

async function changeMargin(
  input: { facts: FactRepository; companyId: string; question: string },
  top: keyof typeof TAGS,
  bottom: keyof typeof TAGS,
  label: string,
): Promise<AnswerBody> {
  const years = yearsIn(input.question)
  if (years.length < 2) return refuseAnswer()
  const start = await loadFact({ ...input, question: years[0] ?? '' }, top)
  const startBase = await loadFact({ ...input, question: years[0] ?? '' }, bottom)
  const end = await loadFact({ ...input, question: years[1] ?? '' }, top)
  const endBase = await loadFact({ ...input, question: years[1] ?? '' }, bottom)
  if (start === null || startBase === null || end === null || endBase === null) return refuseAnswer()
  if (Number(startBase.value) === 0 || Number(endBase.value) === 0) return refuseAnswer()
  const change = (Number(end.value) / Number(endBase.value) - Number(start.value) / Number(startBase.value)) * 100
  return figureBody(`${label} changed by ${change.toFixed(1)} percent.`, [factCitation(label, end)])
}

async function ebitdaMargin(input: { facts: FactRepository; companyId: string; question: string }): Promise<AnswerBody> {
  const years = yearsIn(input.question)
  if (years.length >= 3) return averageEbitdaMargin(input, years)
  const operating = await loadFact(input, 'operatingIncome')
  const depreciation = await loadFact(input, 'depreciation')
  const revenue = await loadFact(input, 'revenue')
  if (operating === null || depreciation === null || revenue === null || Number(revenue.value) === 0) return refuseAnswer()
  const margin = ((Number(operating.value) + Number(depreciation.value)) / Number(revenue.value)) * 100
  return figureBody(`Unadjusted EBITDA margin for ${operating.period} was ${margin.toFixed(1)} percent.`, [
    factCitation('Operating income', operating),
    factCitation('Depreciation', depreciation),
  ])
}

async function averageEbitdaMargin(
  input: { facts: FactRepository; companyId: string; question: string },
  years: string[],
): Promise<AnswerBody> {
  const margins: number[] = []
  const citations: Citation[] = []
  for (const year of years) {
    const scoped = { ...input, question: year }
    const operating = await loadFact(scoped, 'operatingIncome')
    const depreciation = await loadFact(scoped, 'depreciation')
    const revenue = await loadFact(scoped, 'revenue')
    if (operating === null || depreciation === null || revenue === null || Number(revenue.value) === 0) return refuseAnswer()
    margins.push(((Number(operating.value) + Number(depreciation.value)) / Number(revenue.value)) * 100)
    citations.push(factCitation('Operating income', operating))
  }
  const average = margins.reduce((sum, value) => sum + value, 0) / margins.length
  return figureBody(`The average unadjusted EBITDA margin was ${average.toFixed(1)} percent.`, citations)
}

async function ebitdaCapex(input: { facts: FactRepository; companyId: string; question: string }): Promise<AnswerBody> {
  const operating = await loadFact(input, 'operatingIncome')
  const depreciation = await loadFact(input, 'depreciation')
  const capex = await loadFact(input, 'capex')
  if (operating === null || depreciation === null || capex === null) return refuseAnswer()
  const value = Number(operating.value) + Number(depreciation.value) - Math.abs(Number(capex.value))
  return figureBody(`Unadjusted EBITDA less capex for ${operating.period} was ${scaled(String(value), input.question)} USD.`, [
    factCitation('Operating income', operating),
    factCitation('Capital expenditure', capex),
  ])
}

async function payout(input: { facts: FactRepository; companyId: string; question: string }): Promise<AnswerBody> {
  const dividends = await loadFact(input, 'dividends')
  const income = await loadFact(input, 'netIncome')
  if (dividends === null || income === null || Number(income.value) === 0) return refuseAnswer()
  const ratio = Math.abs(Number(dividends.value)) / Number(income.value)
  return figureBody(`The dividend payout ratio for ${income.period} was ${ratio.toFixed(2)}.`, [
    factCitation('Dividends', dividends),
    factCitation('Net income', income),
  ])
}

async function turnover(input: { facts: FactRepository; companyId: string; question: string }): Promise<AnswerBody> {
  const cogs = await loadFact(input, 'cogs')
  const inventory = await loadFact(input, 'inventory')
  if (cogs === null || inventory === null || Number(inventory.value) === 0) return refuseAnswer()
  const ratio = Number(cogs.value) / Number(inventory.value)
  return figureBody(`Inventory turnover for ${cogs.period} was ${ratio.toFixed(1)} times.`, [
    factCitation('COGS', cogs),
    factCitation('Inventory', inventory),
  ])
}

async function roa(input: { facts: FactRepository; companyId: string; question: string }): Promise<AnswerBody> {
  const year = fourDigitYear(input.question)
  if (year === null) return refuseAnswer()
  const income = await loadFact(input, 'netIncome')
  const assets = await loadFact(input, 'assets')
  const prior = await loadFact({ ...input, question: String(Number(year) - 1) }, 'assets')
  if (income === null || assets === null || prior === null) return refuseAnswer()
  const average = (Number(assets.value) + Number(prior.value)) / 2
  if (average === 0) return refuseAnswer()
  const ratio = Number(income.value) / average
  return figureBody(`Return on assets for ${income.period} was ${ratio.toFixed(2)}.`, [
    factCitation('Net income', income),
    factCitation('Assets', assets),
  ])
}

async function dpo(input: { facts: FactRepository; companyId: string; question: string }): Promise<AnswerBody> {
  const year = fourDigitYear(input.question)
  if (year === null) return refuseAnswer()
  const payables = await loadFact(input, 'payables')
  const priorPayables = await loadFact({ ...input, question: String(Number(year) - 1) }, 'payables')
  const cogs = await loadFact(input, 'cogs')
  const inventory = await loadFact(input, 'inventory')
  const priorInventory = await loadFact({ ...input, question: String(Number(year) - 1) }, 'inventory')
  if (payables === null || priorPayables === null || cogs === null || inventory === null || priorInventory === null) {
    return refuseAnswer()
  }
  const denom = Number(cogs.value) + (Number(inventory.value) - Number(priorInventory.value))
  if (denom === 0) return refuseAnswer()
  const value = (365 * ((Number(payables.value) + Number(priorPayables.value)) / 2)) / denom
  return figureBody(`Days payable outstanding for ${payables.period} was ${value.toFixed(2)}.`, [
    factCitation('Payables', payables),
    factCitation('COGS', cogs),
  ])
}

async function revenueChange(input: { facts: FactRepository; companyId: string; question: string }): Promise<AnswerBody> {
  const years = yearsIn(input.question)
  if (years.length < 2) return refuseAnswer()
  const start = await loadFact({ ...input, question: years[0] ?? '' }, 'revenue')
  const end = await loadFact({ ...input, question: years[1] ?? '' }, 'revenue')
  if (start === null || end === null || Number(start.value) === 0) return refuseAnswer()
  const change = ((Number(end.value) - Number(start.value)) / Number(start.value)) * 100
  return figureBody(`Revenue changed by ${change.toFixed(1)} percent.`, [factCitation('Revenue', start), factCitation('Revenue', end)])
}

async function debtChange(input: { facts: FactRepository; companyId: string; question: string }): Promise<AnswerBody> {
  const years = yearsIn(input.question)
  if (years.length < 2) return refuseAnswer()
  const start = await loadFact({ ...input, question: years[0] ?? '' }, 'debt')
  const end = await loadFact({ ...input, question: years[1] ?? '' }, 'debt')
  if (start === null || end === null) return refuseAnswer()
  const change = Number(end.value) - Number(start.value)
  const verb = change > 0 ? 'increased' : 'decreased'
  return figureBody(`Debt ${verb} by ${Math.abs(change)} USD.`, [factCitation('Debt', start), factCitation('Debt', end)])
}

async function loadFact(
  input: { facts: FactRepository; companyId: string; question: string },
  key: keyof typeof TAGS,
): Promise<FactRecord | null> {
  const rows = await input.facts.listByTags(input.companyId, TAGS[key])
  const year = fourDigitYear(input.question)
  const annual = rows.filter((row) => row.kind === FACT_KIND.annual)
  if (year === null) return newest(annual)
  return annual.find((row) => row.period.startsWith(year)) ?? null
}

function yearsIn(question: string): string[] {
  return [...question.matchAll(/(?:19|20)\d{2}/g)].map((match) => match[0])
}

function newest(facts: readonly FactRecord[]): FactRecord | null {
  let selected: FactRecord | null = null
  for (const fact of facts) {
    if (selected === null || fact.period > selected.period) selected = fact
  }
  return selected
}

function scaled(value: string, question: string): string {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return value
  const text = question.toLowerCase()
  if (text.includes('million')) return (amount / 1_000_000).toFixed(2)
  if (text.includes('billion')) return (amount / 1_000_000_000).toFixed(2)
  return value
}

function figureBody(answer: string, citations: Citation[]): AnswerBody {
  return { answer, route: ROUTE.figure, citations }
}

function factCitation(label: string, fact: FactRecord): Citation {
  return {
    fileType: FILE_TYPE.json,
    form: asForm(fact.form),
    filingDate: fact.filingDate,
    location: `${label}, ${fact.period}`,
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
