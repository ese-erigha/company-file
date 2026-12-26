import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  ANSWER_ROUTE,
  COMPANY_STATUS,
  FACT_KIND,
  FILE_TYPE,
  FILING_FORM,
  type Answer,
  type Company,
} from '../src/company/company.ts'
import { STOP_TEXT } from '../src/company/company.constants.ts'
import { QUESTION_MAX_CHARS } from '../src/ask/ask.constants.ts'
import {
  DISAGREE_QUESTION,
  QUESTION_TOO_LONG_MESSAGE,
  REFUSE_QUESTION,
} from './fixture-data.ts'
import { answerRequest } from './fixture-routes.ts'
import { FixtureStore } from './fixture-store.ts'

type CompaniesBody = { companies: Company[] }
type ErrorBody = { error: { code: string; message: string } }

function store(): FixtureStore {
  return new FixtureStore()
}

function get(path: string): Promise<Response> {
  return answerRequest(store(), new Request(`http://fixture${path}`))
}

function ask(companyId: string, question: string): Promise<Response> {
  const payload = { question }
  const body = JSON.stringify(payload)
  const init = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
  }
  const request = new Request(`http://fixture/companies/${companyId}/questions`, init)
  return answerRequest(store(), request)
}

describe('fixture routes', () => {
  it('when the scores are requested, then the counts and the golden questions are returned', async () => {
    const response = await get('/evals')
    const body = (await response.json()) as {
      paths: { id: string; headline: string }[]
      misses: { question: string }[]
      questions: { question: string }[]
      financebench: { hits: number; total: number }
    }

    assert.equal(response.status, 200)
    assert.equal(body.paths.find((path) => path.id === 'figure')?.headline, '11 of 13')
    assert.equal(body.misses.length, 3)
    assert.equal(body.financebench.hits, 4)
    assert.equal(body.financebench.total, 36)
    assert.equal(body.questions.length, 55)
    assert.equal(body.questions[0]?.question, 'How much did they take in last year?')
  })

  it('when the home list is requested, then only ready companies are returned', async () => {
    const response = await get('/companies')

    const body = (await response.json()) as CompaniesBody
    assert.equal(response.status, 200)
    assert.deepEqual(
      body.companies.map((company) => company.commonName),
      ['Apple', 'Northern Trust', 'Northrop Grumman'],
    )
    assert.equal(
      body.companies.every((company) => company.status === COMPANY_STATUS.READY),
      true,
    )
  })

  it('when the common name is Apple, then one ready company is returned', async () => {
    const response = await get('/companies?name=Apple')

    const body = (await response.json()) as CompaniesBody
    assert.equal(response.status, 200)
    assert.equal(body.companies.length, 1)
    assert.equal(body.companies[0]?.id, 'apple')
    assert.equal(body.companies[0]?.legalName, 'Apple Inc.')
  })

  it('when the legal name is Apple Inc., then the same company is returned', async () => {
    const response = await get(`/companies?name=${encodeURIComponent('Apple Inc.')}`)

    const body = (await response.json()) as CompaniesBody
    assert.equal(body.companies.length, 1)
    assert.equal(body.companies[0]?.id, 'apple')
  })

  it('when the query is north, then two ready companies are returned', async () => {
    const response = await get('/companies?name=north')

    const body = (await response.json()) as CompaniesBody
    assert.equal(response.status, 200)
    assert.deepEqual(
      body.companies.map((company) => company.id),
      ['northern-trust', 'northrop'],
    )
  })

  it('when the name is Stripe, then the response is the unknown-company sentence', async () => {
    const response = await get('/companies?name=Stripe')

    const body = (await response.json()) as ErrorBody
    assert.equal(response.status, 404)
    assert.equal(body.error.message, STOP_TEXT.UNKNOWN)
  })

  it('when the name is a pending company, then the row is pending and absent from the home list', async () => {
    const byName = await get(`/companies?name=${encodeURIComponent('Pending Holdings')}`)
    const home = await get('/companies')

    const match = (await byName.json()) as CompaniesBody
    const ready = (await home.json()) as CompaniesBody
    assert.equal(match.companies[0]?.status, COMPANY_STATUS.PENDING)
    assert.equal(match.companies[0]?.id, 'pending-holdings')
    assert.equal(
      ready.companies.some((company) => company.id === 'pending-holdings'),
      false,
    )
  })

  it('when the name is a failed company, then the row includes the failure reason', async () => {
    const response = await get(`/companies?name=${encodeURIComponent('Missing Filing')}`)

    const body = (await response.json()) as CompaniesBody
    assert.equal(body.companies[0]?.status, COMPANY_STATUS.FAILED)
    assert.equal(body.companies[0]?.failureReason, 'The glossy annual report is missing.')
  })

  it('when the revenue example is asked, then the citation is an annual figure', async () => {
    const response = await ask('apple', 'What was revenue in the latest annual period?')

    const body = (await response.json()) as Answer
    const citation = body.citations[0]
    assert.equal(response.status, 200)
    assert.equal(body.route, ANSWER_ROUTE.FIGURE)
    assert.equal(citation?.fileType, FILE_TYPE.JSON)
    assert.equal(citation?.kind, FACT_KIND.ANNUAL)
    assert.equal(citation?.form, FILING_FORM.TEN_K)
    assert.equal(citation?.value, '391035000000')
    assert.equal(citation?.period, '2025-09-27')
    assert.equal(typeof citation?.tag, 'string')
    assert.equal(typeof citation?.filingDate, 'string')
    assert.equal(typeof citation?.archiveUrl, 'string')
  })

  it('when the risk example is asked, then the citation is Item 1A of the 10-K', async () => {
    const response = await ask('apple', 'What risks does Item 1A describe?')

    const body = (await response.json()) as Answer
    const citation = body.citations[0]
    assert.equal(body.route, ANSWER_ROUTE.HTML)
    assert.equal(citation?.fileType, FILE_TYPE.HTML)
    assert.equal(citation?.form, FILING_FORM.TEN_K)
    assert.equal(citation?.location, 'Item 1A')
    assert.equal(typeof citation?.quote, 'string')
    assert.equal(typeof citation?.archiveUrl, 'string')
  })

  it('when the glossy example is asked, then the citation is an ARS page', async () => {
    const response = await ask('apple', 'What does the glossy annual report say about the year?')

    const body = (await response.json()) as Answer
    const citation = body.citations[0]
    assert.equal(body.route, ANSWER_ROUTE.PDF)
    assert.equal(citation?.fileType, FILE_TYPE.PDF)
    assert.equal(citation?.form, FILING_FORM.ARS)
    assert.equal(citation?.location, '4')
    assert.equal(typeof citation?.quote, 'string')
    assert.equal(typeof citation?.filingDate, 'string')
  })

  it('when the question has no passage, then the response refuses with no citations', async () => {
    const response = await ask('apple', REFUSE_QUESTION)

    const body = (await response.json()) as Answer
    assert.equal(response.status, 200)
    assert.equal(body.route, ANSWER_ROUTE.REFUSE)
    assert.deepEqual(body.citations, [])
    assert.equal(body.answer, STOP_TEXT.REFUSE)
  })

  it('when the disagree question is asked, then the response cites json and pdf', async () => {
    const response = await ask('apple', DISAGREE_QUESTION)

    const body = (await response.json()) as Answer
    assert.equal(response.status, 200)
    assert.equal(body.route, ANSWER_ROUTE.FIGURE)
    assert.equal(body.citations.length, 2)
    assert.equal(body.citations[0]?.fileType, FILE_TYPE.JSON)
    assert.equal(body.citations[1]?.fileType, FILE_TYPE.PDF)
    assert.match(body.answer, /391035000000/)
    assert.match(body.answer, /416\.2 billion/)
  })

  it('when the question is 1000 characters, then the response is an answer', async () => {
    const response = await ask('apple', 'a'.repeat(QUESTION_MAX_CHARS))

    const body = (await response.json()) as Answer
    assert.equal(response.status, 200)
    assert.equal(body.route, ANSWER_ROUTE.REFUSE)
  })

  it('when the question is longer than 1000 characters, then the response is the bad request message', async () => {
    const response = await ask('apple', 'a'.repeat(QUESTION_MAX_CHARS + 1))

    const body = (await response.json()) as ErrorBody
    assert.equal(response.status, 400)
    assert.equal(body.error.code, 'bad_request')
    assert.equal(body.error.message, QUESTION_TOO_LONG_MESSAGE)
    assert.equal('answer' in body, false)
  })

  it('when a question is sent to a pending company, then the response is a conflict', async () => {
    const response = await ask('pending-holdings', 'What was revenue in the latest annual period?')

    const body = (await response.json()) as ErrorBody
    assert.equal(response.status, 409)
    assert.equal(body.error.message, STOP_TEXT.NOT_READY)
  })
})
