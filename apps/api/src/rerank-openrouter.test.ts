import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { FILE_TYPE, FORM, RERANK_MODEL_ID } from 'company-file-domain'
import type { ChunkRecord } from 'db'

import { rerankWithOpenRouter, rerankerFromKey } from './rerank-openrouter.ts'

function chunk(id: string, text: string): ChunkRecord {
  return {
    id,
    companyId: 'exxon-mobil',
    fileType: FILE_TYPE.html,
    form: FORM.tenK,
    filingDate: '2026-02-18',
    location: id,
    text,
    archiveUrl: 'https://www.sec.gov/Archives/example',
  }
}

describe('openrouter rerank', () => {
  it('when passages are sent, then the call uses the rerank model and the relevance order', async () => {
    let model = ''
    let url = ''
    const fetchImpl: typeof fetch = async (input, init) => {
      url = String(input)
      const body = JSON.parse(String(init?.body)) as { model: string }
      model = body.model
      const rerankBody = {
        results: [
          { index: 1, relevance_score: 0.9 },
          { index: 0, relevance_score: 0.1 },
        ],
      }
      return Response.json(rerankBody)
    }
    const item1 = chunk('Item 1', 'The business sells fuel.')
    const item1a = chunk('Item 1A', 'Natural gas prices can fall.')

    const rerankInput = {
      question: 'What risk does the business face?',
      passages: [item1, item1a],
      apiKey: 'test-key',
      fetchImpl,
    }
    const ordered = await rerankWithOpenRouter(rerankInput)

    assert.equal(model, RERANK_MODEL_ID)
    assert.equal(url, 'https://openrouter.ai/api/v1/rerank')
    assert.equal(ordered[0]?.location, 'Item 1A')
    assert.equal(ordered[1]?.location, 'Item 1')
  })

  it('when the rerank key is missing, then the reranker throws', async () => {
    const fetchImpl: typeof fetch = async () => {
      throw new Error('fetch was called')
    }
    const rerank = rerankerFromKey('', fetchImpl)

    await assert.rejects(() => rerank('revenue', []), /OPENROUTER_API_KEY is required/)
  })
})
