import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

const columns = {
  id: text('id').primaryKey().notNull(),
  legalName: text('legal_name').notNull(),
  commonName: text('common_name').notNull(),
  cik: text('cik').notNull(),
  status: text('status').notNull(),
  failureReason: text('failure_reason').notNull(),
  updatedAt: integer('updated_at').notNull(),
}

export const company = sqliteTable('company', columns)

export type CompanyRecord = typeof company.$inferSelect
export type NewCompanyRecord = typeof company.$inferInsert
