import type { Embedder } from 'db'
import type { ChunkRepository, CompanyRepository, FactRepository } from 'db'

import type { RateLimitDecision } from './question-limit.ts'
import type { VectorIndex } from './vectors/vector-index.ts'

export type IngestStarter = {
  start(companyId: string): Promise<boolean>
}

export type QuestionGate = {
  consume(visitor: string, now: number): Promise<RateLimitDecision>
}

export type ApiDeps = {
  companies: CompanyRepository
  facts: FactRepository
  chunks: ChunkRepository
  adminToken: string
  webOrigin: string
  adminOrigin: string
  now: () => number
  ingest: IngestStarter
  embedder: Embedder
  vectors: VectorIndex
  limitQuestions: QuestionGate
  evalToken: string
  mcpToken: string
}
