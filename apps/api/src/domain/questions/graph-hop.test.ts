import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { FILE_TYPE, FORM, ROUTE, STOP_SENTENCE } from 'company-file-domain'
import type { ChunkRecord } from 'db'
import type { StoredMention } from 'db'

import { signalEmbedder } from '../../signal-embedder.ts'
import { hopAnswer } from './graph-hop.ts'
import type { PassageQuery, PassageSearch } from './search-passages.ts'
import { routeQuestion } from './usecases/route-question.usecase.ts'

const itemOne: ChunkRecord = {
  id: 'apple:chunk:0',
  companyId: 'apple',
  fileType: FILE_TYPE.html,
  form: FORM.tenK,
  filingDate: '2024-11-01',
  location: 'Item 1',
  text: 'Apple sells devices.',
  archiveUrl: 'https://www.sec.gov/Archives/example',
}

const itemOneA: ChunkRecord = {
  ...itemOne,
  id: 'apple:chunk:1',
  location: 'Item 1A',
  text: 'Apple Inc. faces supply risk.',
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

describe('graph hop', () => {
  it('when Apple in one passage matches Apple Inc. in another section, then both citations return', async () => {
    const mentions: StoredMention[] = [
      { chunkId: itemOne.id, name: 'Apple', type: 'product' },
      { chunkId: itemOneA.id, name: 'Apple Inc.', type: 'product' },
    ]
    const search = searchOf([itemOne, itemOneA])
    const hopInput = {
      companyId: 'apple',
      question: 'What risk does Item 1A state for the business Item 1 describes?',
      search,
      mentions,
      chunks: [itemOne, itemOneA],
    }
    const body = await hopAnswer(hopInput)

    assert.equal(body.route, ROUTE.graph)
    assert.equal(body.citations[0]?.location, 'Item 1')
    assert.equal(body.citations[1]?.location, 'Item 1A')
  })

  it('when the matching name is in another company, then the hop refuses', async () => {
    const other: ChunkRecord = { ...itemOneA, id: 'meta:chunk:1', companyId: 'meta' }
    const mentions: StoredMention[] = [
      { chunkId: itemOne.id, name: 'Apple', type: 'product' },
      { chunkId: other.id, name: 'Apple Inc.', type: 'product' },
    ]
    const search = searchOf([itemOne])
    const hopInput = {
      companyId: 'apple',
      question: 'What risk does Item 1A state for the business Item 1 describes?',
      search,
      mentions,
      chunks: [itemOne, other],
    }
    const body = await hopAnswer(hopInput)

    assert.equal(body.route, ROUTE.refuse)
    assert.deepEqual(body.citations, [])
  })

  it('when the hop finds no second passage, then the answer refuses', async () => {
    const search = searchOf([itemOne])
    const hopInput = {
      companyId: 'apple',
      question: 'What risk does Item 1A state for the business Item 1 describes?',
      search,
      mentions: [{ chunkId: itemOne.id, name: 'Apple', type: 'product' }],
      chunks: [itemOne],
    }
    const body = await hopAnswer(hopInput)

    assert.equal(body.answer, STOP_SENTENCE.refuse)
    assert.equal(search.calls.length, 1)
  })

  it('when the question asks for risks directly, then the route stays html', async () => {
    const route = await routeQuestion('What risks does the company face?', signalEmbedder)
    assert.equal(route, ROUTE.html)
  })

  it('when the question asks what the glossy report says about Item 1, then the route is graph', async () => {
    const route = await routeQuestion(
      'What does the glossy report say about the business Item 1 describes?',
      signalEmbedder,
    )
    assert.equal(route, ROUTE.graph)
  })
})
