import {
  ANSWER_ROUTE,
  COMPANY_STATUS,
  FACT_KIND,
  FILE_TYPE,
  FILING_FORM,
  type Answer,
  type Citation,
  type Company,
} from '../src/company/company.ts'
import { STOP_TEXT } from '../src/company/company.constants.ts'
import { EXAMPLE_QUESTION, QUESTION_MAX_CHARS } from '../src/ask/ask.constants.ts'

/**
 * Search strings for the dev server:
 * - "Apple" and "Apple Inc." each return one ready company.
 * - "north" returns two ready companies: Northern Trust and Northrop Grumman.
 * - "Stripe" matches nothing. The route returns 404 with the unknown-company sentence.
 * - "Pending Holdings" returns the pending company. It is absent from GET /companies.
 * - "Missing Filing" returns the failed company. It is absent from GET /companies.
 *
 * A name matches when the legal name or the common name contains the query, with no regard to case.
 *
 * Question strings:
 * - The three example questions return one citation each.
 * - "What is the chief executive favorite color?" returns 200, route refuse, and no citations.
 * - "What revenue does the annual report state for the latest year?" returns two citations, json and pdf.
 * - A question longer than 1000 characters returns 400.
 */
export const REFUSE_QUESTION = 'What is the chief executive favorite color?'

export const DISAGREE_QUESTION = 'What revenue does the annual report state for the latest year?'

export const QUESTION_TOO_LONG_MESSAGE = 'A question can be at most 1000 characters.'

export const ENTER_QUESTION_MESSAGE = 'Enter a question.'

export const COMPANY_MISSING_MESSAGE = 'This company does not exist.'

const UPDATED_AT = 1_735_689_600_000

const APPLE_FACTS_URL = 'https://www.sec.gov/Archives/edgar/data/320193/000032019325000079/aapl-20250927.htm'

const APPLE_ARS_URL = 'https://www.sec.gov/Archives/edgar/data/320193/000032019325000106/aapl-20250927xars.pdf'

const REVENUE_VALUE = '391035000000'

const GLOSSY_QUOTE = 'Net sales for the year were $416.2 billion.'

export const SEED_COMPANIES: readonly Company[] = [
  {
    id: 'apple',
    legalName: 'Apple Inc.',
    commonName: 'Apple',
    status: COMPANY_STATUS.READY,
    failureReason: null,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'northern-trust',
    legalName: 'Northern Trust Corporation',
    commonName: 'Northern Trust',
    status: COMPANY_STATUS.READY,
    failureReason: null,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'northrop',
    legalName: 'Northrop Grumman Corporation',
    commonName: 'Northrop Grumman',
    status: COMPANY_STATUS.READY,
    failureReason: null,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'pending-holdings',
    legalName: 'Pending Holdings Inc.',
    commonName: 'Pending Holdings',
    status: COMPANY_STATUS.PENDING,
    failureReason: null,
    updatedAt: UPDATED_AT,
  },
  {
    id: 'missing-filing',
    legalName: 'Missing Filing Inc.',
    commonName: 'Missing Filing',
    status: COMPANY_STATUS.FAILED,
    failureReason: 'The glossy annual report is missing.',
    updatedAt: UPDATED_AT,
  },
]

const revenueCitation: Citation = {
  fileType: FILE_TYPE.JSON,
  form: FILING_FORM.TEN_K,
  filingDate: '2025-11-01',
  location: 'revenue, 2025-09-27',
  quote: REVENUE_VALUE,
  archiveUrl: APPLE_FACTS_URL,
  tag: 'RevenueFromContractWithCustomerExcludingAssessedTax',
  period: '2025-09-27',
  kind: FACT_KIND.ANNUAL,
  unit: 'USD',
  value: REVENUE_VALUE,
}

const riskCitation: Citation = {
  fileType: FILE_TYPE.HTML,
  form: FILING_FORM.TEN_K,
  filingDate: '2025-11-01',
  location: 'Item 1A',
  quote:
    'Global and regional economic conditions, competition, and supply constraints can affect the business.',
  archiveUrl: APPLE_FACTS_URL,
}

const glossyCitation: Citation = {
  fileType: FILE_TYPE.PDF,
  form: FILING_FORM.ARS,
  filingDate: '2026-01-08',
  location: '4',
  quote: GLOSSY_QUOTE,
  archiveUrl: APPLE_ARS_URL,
}

const revenueAnswer: Answer = {
  answer: 'Revenue for the annual period ending 2025-09-27 was 391035000000 USD.',
  route: ANSWER_ROUTE.FIGURE,
  citations: [revenueCitation],
}

const riskAnswer: Answer = {
  answer: 'Item 1A describes risks from global and regional economic conditions, competition, and supply constraints.',
  route: ANSWER_ROUTE.HTML,
  citations: [riskCitation],
}

const glossyAnswer: Answer = {
  answer: 'The glossy annual report says net sales for the year were $416.2 billion.',
  route: ANSWER_ROUTE.PDF,
  citations: [glossyCitation],
}

const disagreeAnswer: Answer = {
  answer:
    'The companyfacts file states revenue of 391035000000 USD for the period ending 2025-09-27. The glossy annual report states net sales of $416.2 billion for the year.',
  route: ANSWER_ROUTE.FIGURE,
  citations: [revenueCitation, glossyCitation],
}

const refuseAnswer: Answer = {
  answer: STOP_TEXT.REFUSE,
  route: ANSWER_ROUTE.REFUSE,
  citations: [],
}

/** The canned answer for a ready company. Other questions take the refuse route. */
export function answerForQuestion(question: string): Answer {
  if (question === EXAMPLE_QUESTION.REVENUE) return revenueAnswer
  if (question === EXAMPLE_QUESTION.RISK) return riskAnswer
  if (question === EXAMPLE_QUESTION.GLOSSY) return glossyAnswer
  if (question === DISAGREE_QUESTION) return disagreeAnswer
  return refuseAnswer
}

export function isQuestionTooLong(question: string): boolean {
  return question.length > QUESTION_MAX_CHARS
}
