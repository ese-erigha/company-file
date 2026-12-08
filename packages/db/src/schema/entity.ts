import { sqliteTable, text } from 'drizzle-orm/sqlite-core'

const entityColumns = {
  id: text('id').primaryKey().notNull(),
  companyId: text('company_id').notNull(),
  name: text('name').notNull(),
  type: text('type').notNull(),
}

export const entity = sqliteTable('entity', entityColumns)

export type EntityRecord = typeof entity.$inferSelect
export type NewEntityRecord = typeof entity.$inferInsert

const mentionColumns = {
  id: text('id').primaryKey().notNull(),
  entityId: text('entity_id').notNull(),
  chunkId: text('chunk_id').notNull(),
}

export const entityMention = sqliteTable('entity_mention', mentionColumns)

export type EntityMentionRecord = typeof entityMention.$inferSelect
export type NewEntityMentionRecord = typeof entityMention.$inferInsert
