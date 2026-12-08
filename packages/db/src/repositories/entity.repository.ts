import { eq, getTableColumns, inArray } from 'drizzle-orm'

import type { CompanyFileDatabase } from '../create-database.ts'
import { runD1Batch, runSqliteTransaction } from '../run-sqlite-transaction.ts'
import { entity, entityMention, type EntityMentionRecord, type NewEntityRecord } from '../schema/entity.ts'

const D1_MAX_BOUND_PARAMETERS = 100
export const ENTITY_INSERT_BATCH = Math.floor(D1_MAX_BOUND_PARAMETERS / Object.keys(getTableColumns(entity)).length)
export const MENTION_INSERT_BATCH = Math.floor(
  D1_MAX_BOUND_PARAMETERS / Object.keys(getTableColumns(entityMention)).length,
)

export type EntityMentionInput = {
  chunkId: string
  name: string
  type: string
}

export type StoredMention = {
  chunkId: string
  name: string
  type: string
}

type BuiltRows = {
  entities: NewEntityRecord[]
  mentions: { id: string; entityId: string; chunkId: string }[]
}

export class EntityRepository {
  private readonly database: CompanyFileDatabase

  constructor(database: CompanyFileDatabase) {
    this.database = database
  }

  async listByCompany(companyId: string): Promise<StoredMention[]> {
    const entities = await this.database.select().from(entity).where(eq(entity.companyId, companyId))
    if (entities.length === 0) return []
    const mentions = await mentionsFor(this.database, entities.map((row) => row.id))
    return mentions.flatMap((mention) => {
      const owner = entities.find((row) => row.id === mention.entityId)
      if (owner === undefined) return []
      const stored = { chunkId: mention.chunkId, name: owner.name, type: owner.type }
      return [stored]
    })
  }

  async replaceForCompany(companyId: string, rows: EntityMentionInput[]): Promise<void> {
    const built = buildRows(companyId, rows)
    const existing = await this.database.select({ id: entity.id }).from(entity).where(eq(entity.companyId, companyId))
    const existingIds = existing.map((row) => row.id)
    const ran = runSqliteTransaction(this.database, () => {
      writeRows(this.database, companyId, existingIds, built)
    })
    if (ran) return
    await runD1Batch(this.database, replaceStatements(this.database, companyId, existingIds, built))
  }
}

async function mentionsFor(database: CompanyFileDatabase, ids: string[]): Promise<EntityMentionRecord[]> {
  const mentions: EntityMentionRecord[] = []
  for (const batch of idBatches(ids)) {
    const page = await database.select().from(entityMention).where(inArray(entityMention.entityId, batch))
    mentions.push(...page)
  }
  return mentions
}

function writeRows(database: CompanyFileDatabase, companyId: string, existingIds: string[], built: BuiltRows): void {
  for (const ids of idBatches(existingIds)) {
    database.delete(entityMention).where(inArray(entityMention.entityId, ids)).run()
  }
  database.delete(entity).where(eq(entity.companyId, companyId)).run()
  for (const batch of rowBatches(built.entities, ENTITY_INSERT_BATCH)) {
    database.insert(entity).values(batch).run()
  }
  for (const batch of rowBatches(built.mentions, MENTION_INSERT_BATCH)) {
    database.insert(entityMention).values(batch).run()
  }
}

function replaceStatements(database: CompanyFileDatabase, companyId: string, existingIds: string[], built: BuiltRows) {
  return [
    ...idBatches(existingIds).map((ids) => database.delete(entityMention).where(inArray(entityMention.entityId, ids))),
    database.delete(entity).where(eq(entity.companyId, companyId)),
    ...rowBatches(built.entities, ENTITY_INSERT_BATCH).map((batch) => database.insert(entity).values(batch)),
    ...rowBatches(built.mentions, MENTION_INSERT_BATCH).map((batch) => database.insert(entityMention).values(batch)),
  ]
}

function buildRows(companyId: string, rows: EntityMentionInput[]): BuiltRows {
  const entities: NewEntityRecord[] = []
  const mentions: BuiltRows['mentions'] = []
  const ids = new Map<string, string>()
  for (const row of rows) {
    const key = `${row.type}\n${row.name.toLowerCase()}`
    let entityId = ids.get(key)
    if (entityId === undefined) {
      entityId = `${companyId}:entity:${entities.length}`
      ids.set(key, entityId)
      entities.push({ id: entityId, companyId, name: row.name, type: row.type })
    }
    mentions.push({ id: `${companyId}:mention:${mentions.length}`, entityId, chunkId: row.chunkId })
  }
  return { entities, mentions }
}

function idBatches(ids: string[]): string[][] {
  return rowBatches(ids, D1_MAX_BOUND_PARAMETERS)
}

function rowBatches<T>(rows: T[], size: number): T[][] {
  const batches: T[][] = []
  for (let index = 0; index < rows.length; index += size) {
    batches.push(rows.slice(index, index + size))
  }
  return batches
}
