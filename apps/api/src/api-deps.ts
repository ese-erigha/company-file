import type { Embedder } from 'db'
import type {
  ChunkRepository,
  CompanyRepository,
  EntityRepository,
  FactRepository,
  QuestionTraceRepository,
} from 'db'

import type { Reranker } from './domain/questions/search-passages.ts'
import type { AnswerWriter } from './domain/questions/usecases/answer-question.usecase.ts'
import type { RateLimitDecision } from './question-limit.ts'
import type { VectorIndex } from './vectors/vector-index.ts'

export type IngestStarter = {
  start(companyId: string): Promise<boolean>
}

export type IngestQueueStarter = {
  start(companyIds: string[]): Promise<boolean>
}

export type QuestionGate = {
  consume(visitor: string, now: number, limit?: number): Promise<RateLimitDecision>
}

export type ApiDeps = {
  companies: CompanyRepository
  facts: FactRepository
  chunks: ChunkRepository
  entities: EntityRepository
  traces: QuestionTraceRepository
  adminToken: string
  webOrigin: string
  adminOrigin: string
  now: () => number
  ingest: IngestStarter
  ingestQueue: IngestQueueStarter
  reranker: Reranker
  writer: AnswerWriter
  embedder: Embedder
  vectors: VectorIndex
  limitQuestions: QuestionGate
  evalToken: string
  mcpToken: string
  mcpPublicToken: string
}
