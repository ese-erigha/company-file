import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { EMBEDDING_INPUT_TYPE, EMBEDDING_MODEL_ID } from 'company-file-domain'

import { embedderFromKey, embedWithOpenRouter } from './embed-openrouter.ts'

describe('openrouter embeddings', () => {
  it('when an embeddings key is present, then the call uses the embedding model id', async () => {
    let model = ''
    let url = ''
    const fetchImpl: typeof fetch = async (input, init) => {
      url = String(input)
      const body = JSON.parse(String(init?.body)) as { model: string }
      model = body.model
      const embeddingBody = { data: [{ embedding: [0.25, 0.5, 0.75] }] }
      return Response.json(embeddingBody)
    }

    const embeddingInput = {
      text: 'revenue',
      inputType: EMBEDDING_INPUT_TYPE.document,
      apiKey: 'test-key',
      fetchImpl,
    }
    const vector = await embedWithOpenRouter(embeddingInput)

    assert.equal(model, EMBEDDING_MODEL_ID)
    assert.equal(url, 'https://openrouter.ai/api/v1/embeddings')
    assert.deepEqual(vector, [0.25, 0.5, 0.75])
  })

  it('when the embeddings key is missing, then the embedder throws', async () => {
    const fetchImpl: typeof fetch = async () => {
      throw new Error('fetch was called')
    }
    const embed = embedderFromKey('', fetchImpl)

    await assert.rejects(() => embed('revenue', EMBEDDING_INPUT_TYPE.query), /OPENROUTER_API_KEY is required/)
  })
})
