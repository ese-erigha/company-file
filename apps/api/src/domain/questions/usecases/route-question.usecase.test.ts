import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { ROUTE, type EmbeddingInputType } from 'company-file-domain'
import type { Embedder } from 'db'

import { signalEmbedder } from '../../../signal-embedder.ts'
import { routeQuestion } from './route-question.usecase.ts'

describe('route question', () => {
  it('when the same question is asked again, then the sample questions are not embedded again', async () => {
    let calls = 0
    const embed: Embedder = async (text: string, inputType: EmbeddingInputType) => {
      calls += 1
      return signalEmbedder(text, inputType)
    }
    const first = await routeQuestion('What risks does the company face?', embed)
    const afterFirst = calls
    const second = await routeQuestion('What risks does the company face?', embed)

    assert.equal(first, ROUTE.html)
    assert.equal(second, ROUTE.html)
    assert.equal(calls - afterFirst, 1)
  })

  it('when the question names a shareholder report, then the route is pdf', async () => {
    const route = await routeQuestion('What does the shareholder report say?', signalEmbedder)
    assert.equal(route, ROUTE.pdf)
  })
})
