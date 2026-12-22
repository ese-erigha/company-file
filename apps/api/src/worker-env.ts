import type { getContainer } from '@cloudflare/containers'
import {
  ChunkRepository,
  CompanyRepository,
  createDatabase,
  EntityRepository,
  FactRepository,
  QuestionTraceRepository,
} from 'db'

import type { ApiDeps } from './api-deps.ts'
import { writerFromKey } from './answer-openrouter.ts'
import { embedderFromKey } from './embed-openrouter.ts'
import { rerankerFromKey } from './rerank-openrouter.ts'
import type { RateLimitDecision } from './question-limit.ts'
import { vectorIndexFromBinding, type VectorIndex } from './vectors/vector-index.ts'

export type ApiEnv = {
  DB: Parameters<typeof createDatabase>[0]
  COMPANY_INGEST: {
    create(options: { params: { companyId: string } }): Promise<unknown>
  }
  INGEST_QUEUE: {
    create(options: { params: { companyIds: string[] } }): Promise<unknown>
  }
  QUESTION_LIMITER: {
    idFromName(name: string): unknown
    get(id: unknown): { consume(now: number, limit?: number): Promise<RateLimitDecision> }
  }
  INGEST: Parameters<typeof getContainer>[0]
  CHUNK_VECTORS: VectorIndex
  WEB_ORIGIN: string
  ADMIN_ORIGIN: string
  ADMIN_TOKEN: string
  OPENROUTER_API_KEY?: string
  SEC_CONTACT_EMAIL?: string
  EVAL_TOKEN?: string
  MCP_TOKEN?: string
  MCP_PUBLIC_TOKEN?: string
}

export function depsFromEnv(env: ApiEnv): ApiDeps {
  const database = createDatabase(env.DB)
  return {
    companies: new CompanyRepository(database),
    facts: new FactRepository(database),
    chunks: new ChunkRepository(database),
    entities: new EntityRepository(database),
    traces: new QuestionTraceRepository(database),
    adminToken: env.ADMIN_TOKEN,
    webOrigin: env.WEB_ORIGIN,
    adminOrigin: env.ADMIN_ORIGIN,
    now: () => Date.now(),
    ingest: {
      async start(companyId: string) {
        const workflowInput = { params: { companyId } }
        await env.COMPANY_INGEST.create(workflowInput)
        return true
      },
    },
    ingestQueue: {
      async start(companyIds: string[]) {
        const workflowInput = { params: { companyIds } }
        await env.INGEST_QUEUE.create(workflowInput)
        return true
      },
    },
    // A direct call keeps the Workers fetch receiver. Passing fetch itself throws.
    embedder: embedderFromKey(env.OPENROUTER_API_KEY, (input, init) => fetch(input, init)),
    reranker: rerankerFromKey(env.OPENROUTER_API_KEY, (input, init) => fetch(input, init)),
    writer: writerFromKey(env.OPENROUTER_API_KEY, (input, init) => fetch(input, init)),
    vectors: vectorIndexFromBinding(env.CHUNK_VECTORS),
    evalToken: env.EVAL_TOKEN ?? '',
    mcpToken: env.MCP_TOKEN ?? '',
    mcpPublicToken: env.MCP_PUBLIC_TOKEN ?? '',
    limitQuestions: {
      async consume(visitor, now, limit) {
        const id = env.QUESTION_LIMITER.idFromName(visitor)
        return env.QUESTION_LIMITER.get(id).consume(now, limit)
      },
    },
  }
}
