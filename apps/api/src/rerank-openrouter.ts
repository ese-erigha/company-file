import { RERANK_MODEL_ID } from 'company-file-domain'
import type { ChunkRecord } from 'db'

import { applyRerankOrder, type Reranker } from './domain/questions/search-passages.ts'

type RerankResult = {
  index?: number
  relevance_score?: number
}

type RerankResponse = {
  results?: RerankResult[]
}

export async function rerankWithOpenRouter(input: {
  question: string
  passages: ChunkRecord[]
  apiKey: string
  fetchImpl: typeof fetch
}): Promise<ChunkRecord[]> {
  if (input.passages.length < 2) return input.passages
  const rerankRequest = {
    model: RERANK_MODEL_ID,
    query: input.question,
    documents: input.passages.map((row) => row.text),
    top_n: input.passages.length,
  }
  const payload = JSON.stringify(rerankRequest)
  const init = {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: payload,
  }
  const response = await input.fetchImpl('https://openrouter.ai/api/v1/rerank', init)
  if (!response.ok) throw new Error('The rerank request failed.')
  const body = (await response.json()) as RerankResponse
  const ranked = [...(body.results ?? [])].sort((left, right) => (right.relevance_score ?? 0) - (left.relevance_score ?? 0))
  const indexes = ranked.flatMap((row) => (typeof row.index === 'number' ? [row.index] : []))
  return applyRerankOrder(input.passages, indexes)
}

export function rerankerFromKey(apiKey: string | undefined, fetchImpl: typeof fetch): Reranker {
  return async (question, passages) => {
    if (apiKey === undefined || apiKey.trim() === '') throw new Error('OPENROUTER_API_KEY is required.')
    const rerankInput = { question, passages, apiKey, fetchImpl }
    return rerankWithOpenRouter(rerankInput)
  }
}
