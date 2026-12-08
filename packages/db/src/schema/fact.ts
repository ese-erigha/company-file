import { sqliteTable, text } from 'drizzle-orm/sqlite-core'

const columns = {
  id: text('id').primaryKey().notNull(),
  companyId: text('company_id').notNull(),
  tag: text('tag').notNull(),
  period: text('period').notNull(),
  kind: text('kind').notNull(),
  unit: text('unit').notNull(),
  value: text('value').notNull(),
  form: text('form').notNull(),
  filingDate: text('filing_date').notNull(),
  archiveUrl: text('archive_url').notNull(),
}

export const fact = sqliteTable('fact', columns)

export type FactRecord = typeof fact.$inferSelect
export type NewFactRecord = typeof fact.$inferInsert
