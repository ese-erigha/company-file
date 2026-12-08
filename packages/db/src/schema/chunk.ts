import { sqliteTable, text } from 'drizzle-orm/sqlite-core'

const columns = {
  id: text('id').primaryKey().notNull(),
  companyId: text('company_id').notNull(),
  fileType: text('file_type').notNull(),
  form: text('form').notNull(),
  filingDate: text('filing_date').notNull(),
  location: text('location').notNull(),
  text: text('text').notNull(),
  archiveUrl: text('archive_url').notNull(),
}

export const chunk = sqliteTable('chunk', columns)

export type ChunkRecord = typeof chunk.$inferSelect
export type NewChunkRecord = typeof chunk.$inferInsert
