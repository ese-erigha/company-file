import { EMBEDDING_MODEL_ID, type EmbeddingInputType } from 'company-file-domain'
import type { Embedder } from 'db'

type EmbeddingResponse = {
  data?: { embedding?: number[] }[]
}

export async function embedWithOpenRouter(input: {
  text: string
  inputType: EmbeddingInputType
  apiKey: string
  fetchImpl: typeof fetch
}): Promise<number[]> {
  const embeddingRequest = {
    model: EMBEDDING_MODEL_ID,
    input: input.text,
    input_type: input.inputType,
  }
  const payload = JSON.stringify(embeddingRequest)
  const init = {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: payload,
  }
  const response = await input.fetchImpl('https://openrouter.ai/api/v1/embeddings', init)
  if (!response.ok) throw new Error('The embedding request failed.')
  const body = (await response.json()) as EmbeddingResponse
  const vector = body.data?.[0]?.embedding
  if (vector === undefined) throw new Error('The embedding response has no vector.')
  return vector
}

export function embedderFromKey(apiKey: string | undefined, fetchImpl: typeof fetch): Embedder {
  return async (text, inputType) => {
    if (apiKey === undefined || apiKey.trim() === '') throw new Error('OPENROUTER_API_KEY is required.')
    const embeddingInput = { text, inputType, apiKey, fetchImpl }
    return embedWithOpenRouter(embeddingInput)
  }
}
