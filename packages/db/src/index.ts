export { createDatabase, type CompanyFileDatabase } from './create-database.ts'
export type { Embedder } from './embed-chunks.ts'
export { ChunkRepository, type ChunkSearchInput } from './repositories/chunk.repository.ts'
export {
  CompanyRepository,
  type InsertPendingCompany,
  type SetCompanyStatusInput,
} from './repositories/company.repository.ts'
export { EntityRepository, type EntityMentionInput, type StoredMention } from './repositories/entity.repository.ts'
export { FactRepository } from './repositories/fact.repository.ts'
export { QuestionTraceRepository } from './repositories/question-trace.repository.ts'
export type { ChunkRecord, NewChunkRecord } from './schema/chunk.ts'
export type { CompanyRecord, NewCompanyRecord } from './schema/company.ts'
export type { FactRecord, NewFactRecord } from './schema/fact.ts'
export type { NewQuestionTraceRecord, QuestionTraceRecord } from './schema/question-trace.ts'
