import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

const columns = {
  id: text('id').primaryKey().notNull(),
  companyId: text('company_id').notNull(),
  question: text('question').notNull(),
  route: text('route').notNull(),
  locations: text('locations').notNull(),
  answer: text('answer').notNull(),
  latencyMs: integer('latency_ms').notNull(),
  inputTokens: integer('input_tokens').notNull(),
  outputTokens: integer('output_tokens').notNull(),
  createdAt: integer('created_at').notNull(),
}

export const questionTrace = sqliteTable('question_trace', columns)

export type QuestionTraceRecord = typeof questionTrace.$inferSelect
export type NewQuestionTraceRecord = typeof questionTrace.$inferInsert
