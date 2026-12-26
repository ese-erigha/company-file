import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { COMPANY_STATUS, FACT_KIND, FILE_TYPE, FORM, ROUTE, STOP_SENTENCE } from 'company-file-domain'
import { FactRepository, type ChunkRecord, type CompanyRecord, type NewFactRecord } from 'db'

import { openMemoryDatabase } from '../../../open-memory.ts'
import { signalEmbedder } from '../../../signal-embedder.ts'
import type { PassageQuery, PassageSearch } from '../search-passages.ts'
import { answerQuestion, finishAnswer, type AnswerWriter } from './answer-question.usecase.ts'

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

describe('answer question', () => {
  it('when the question asks for FY2016 COGS, then the stored cost of goods returns in millions', async () => {
    const facts = new FactRepository(openMemoryDatabase())
    const cogs: NewFactRecord = {
      ...revenue('2016-06-30', '32780000000'),
      id: 'cogs-2016',
      tag: 'us-gaap:CostOfRevenue',
    }
    await facts.replaceForCompany('apple', [cogs])
    const search = searchOf([])
    const questionInput = {
      company,
      question: 'What is the FY2016 COGS for Microsoft? Please state answer in USD millions.',
      facts,
      search,
      embedder: signalEmbedder,
    }
    const body = await answerQuestion(questionInput)

    assert.equal(body.route, ROUTE.figure)
    assert.equal(body.answer.includes('32780.00'), true)
  })

  it('when the question says the company brought money in, then the route is figure and the revenue value returns', async () => {
    const facts = new FactRepository(openMemoryDatabase())
    await facts.replaceForCompany('apple', [revenue('2024-09-28', '391035000000')])
    const search = searchOf([])
    const questionInput = {
      company,
      question: 'How much money did the company bring in last year?',
      facts,
      search,
      embedder: signalEmbedder,
    }
    const body = await answerQuestion(questionInput)

    assert.equal(body.route, ROUTE.figure)
    assert.equal(body.citations[0]?.value, '391035000000')
  })

  it('when the question asks how much cash operations generated, then the operating cash flow value returns', async () => {
    const facts = new FactRepository(openMemoryDatabase())
    const operatingCash: NewFactRecord = {
      ...revenue('2024-09-28', '118254000000'),
      id: 'operating-cash-2024',
      tag: 'us-gaap:NetCashProvidedByUsedInOperatingActivities',
    }
    await facts.replaceForCompany('apple', [operatingCash])
    const search = searchOf([])
    const questionInput = {
      company,
      question: 'How much cash did operations generate in the latest year?',
      facts,
      search,
      embedder: signalEmbedder,
    }
    const body = await answerQuestion(questionInput)

    assert.equal(body.route, ROUTE.figure)
    assert.equal(body.citations[0]?.value, '118254000000')
  })

  it('when the question asks how much they took in last year, then the route is figure and passage search is not called', async () => {
    const facts = new FactRepository(openMemoryDatabase())
    await facts.replaceForCompany('apple', [revenue('2023-09-30', '383285000000'), revenue('2024-09-28', '391035000000')])
    const search = searchOf([])

    const questionInput = {
      company,
      question: 'How much did they take in last year?',
      facts,
      search,
      embedder: signalEmbedder,
    }
    const body = await answerQuestion(questionInput)

    assert.equal(body.route, ROUTE.figure)
    assert.equal(search.calls.length, 0)
    assert.equal(body.citations[0]?.value, '391035000000')
    assert.equal(body.citations[0]?.form, FORM.tenK)
    assert.equal(body.citations[0]?.filingDate, '2024-11-01')
  })

  it('when a risk question does not contain Item 1A, then the search uses html and the citation has the form and filing date', async () => {
    const question = 'What risks does the company face?'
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

    const questionInput = {
      company,
      question,
      facts: new FactRepository(openMemoryDatabase()),
      search,
      embedder: signalEmbedder,
    }
    const body = await answerQuestion(questionInput)

    assert.equal(question.includes('Item 1A'), false)
    assert.equal(body.route, ROUTE.html)
    assert.equal(search.calls[0]?.fileType, FILE_TYPE.html)
    assert.equal(body.citations[0]?.form, FORM.tenK)
    assert.equal(body.citations[0]?.filingDate, '2024-11-01')
  })

  it('when the passage search is empty, then the answer is the refuse sentence and has no number', async () => {
    const search = searchOf([])
    const questionInput = {
      company,
      question: 'What risks does the company face?',
      facts: new FactRepository(openMemoryDatabase()),
      search,
      embedder: signalEmbedder,
    }
    const body = await answerQuestion(questionInput)

    assert.equal(body.route, ROUTE.refuse)
    assert.equal(body.answer, STOP_SENTENCE.refuse)
    assert.equal(body.citations.length, 0)
    assert.equal(/\d/.test(body.answer), false)
  })

  it('when the question asks for next year revenue, then the answer refuses', async () => {
    const facts = new FactRepository(openMemoryDatabase())
    await facts.replaceForCompany('apple', [revenue('2024-09-28', '391035000000')])
    const search = searchOf([])
    const questionInput = {
      company,
      question: 'What will revenue be next year?',
      facts,
      search,
      embedder: signalEmbedder,
    }
    const body = await answerQuestion(questionInput)

    assert.equal(search.calls.length, 0)
    assert.equal(body.route, ROUTE.refuse)
    assert.equal(body.answer, STOP_SENTENCE.refuse)
  })

  it('when the named year has no fact row, then the answer refuses', async () => {
    const facts = new FactRepository(openMemoryDatabase())
    await facts.replaceForCompany('apple', [revenue('2024-09-28', '391035000000')])
    const search = searchOf([])

    const questionInput = {
      company,
      question: 'What was revenue in 1999?',
      facts,
      search,
      embedder: signalEmbedder,
    }
    const body = await answerQuestion(questionInput)

    assert.equal(search.calls.length, 0)
    assert.equal(body.route, ROUTE.refuse)
    assert.equal(body.answer, STOP_SENTENCE.refuse)
  })

  it('when the writer returns a sentence, then the answer is that sentence and the citations stay', async () => {
    const facts = new FactRepository(openMemoryDatabase())
    await facts.replaceForCompany('apple', [revenue('2024-09-28', '391035000000')])
    const search = searchOf([])
    const writer: AnswerWriter = {
      async write() {
        return { sentence: 'Revenue for the latest year was 391035000000 USD.', inputTokens: 4, outputTokens: 6 }
      },
    }
    const questionInput = {
      company,
      question: 'How much did they take in last year?',
      facts,
      search,
      embedder: signalEmbedder,
    }
    const draft = await answerQuestion(questionInput)

    const finished = await finishAnswer(draft, questionInput.question, writer)

    assert.equal(finished.body.answer, 'Revenue for the latest year was 391035000000 USD.')
    assert.equal(finished.body.citations[0]?.value, draft.citations[0]?.value)
    assert.equal(finished.body.route, ROUTE.figure)
    assert.equal(finished.inputTokens, 4)
    assert.equal(finished.outputTokens, 6)
  })

  it('when the sentence drops the stored number, then the code sentence stays', async () => {
    const facts = new FactRepository(openMemoryDatabase())
    await facts.replaceForCompany('apple', [revenue('2024-09-28', '391035000000')])
    const search = searchOf([])
    const writer: AnswerWriter = {
      async write() {
        return { sentence: 'Revenue for the latest year was about 391 billion dollars.', inputTokens: 1, outputTokens: 1 }
      },
    }
    const questionInput = {
      company,
      question: 'How much did they take in last year?',
      facts,
      search,
      embedder: signalEmbedder,
    }
    const draft = await answerQuestion(questionInput)

    const finished = await finishAnswer(draft, questionInput.question, writer)

    assert.equal(finished.body.answer, draft.answer)
    assert.equal(finished.body.answer.includes('391035000000'), true)
    assert.equal(finished.body.citations[0]?.value, '391035000000')
  })

  it('when the glossy report and the stored revenue disagree, then both citations return', async () => {
    const facts = new FactRepository(openMemoryDatabase())
    await facts.replaceForCompany('apple', [revenue('2024-09-28', '391035000000')])
    const search = searchOf([])
    const page: ChunkRecord = {
      id: 'apple-ars',
      companyId: 'apple',
      fileType: FILE_TYPE.pdf,
      form: FORM.ars,
      filingDate: '2024-11-01',
      location: '3',
      text: 'Revenue for 2024 was $100 USD.',
      archiveUrl: 'https://www.sec.gov/Archives/example',
    }
    const questionInput = {
      company,
      question: 'How much did they take in last year?',
      facts,
      search,
      embedder: signalEmbedder,
      pdfChunks: async () => [page],
    }
    const body = await answerQuestion(questionInput)

    assert.equal(body.route, ROUTE.figure)
    assert.equal(body.citations[0]?.fileType, FILE_TYPE.json)
    assert.equal(body.citations[1]?.fileType, FILE_TYPE.pdf)
  })

  it('when the route is refuse, then the writer is not called', async () => {
    let calls = 0
    const writer: AnswerWriter = {
      async write() {
        calls += 1
        return { sentence: 'This sentence must not be used.', inputTokens: 0, outputTokens: 0 }
      },
    }
    const refusal = {
      answer: STOP_SENTENCE.refuse,
      route: ROUTE.refuse,
      citations: [],
    }

    const finished = await finishAnswer(refusal, 'What is the weather today?', writer)

    assert.equal(calls, 0)
    assert.equal(finished.body.answer, STOP_SENTENCE.refuse)
  })
})
