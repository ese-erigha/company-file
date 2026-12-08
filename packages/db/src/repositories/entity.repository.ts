import { eq, inArray } from 'drizzle-orm'

import type { CompanyFileDatabase } from '../create-database.ts'
import { runD1Batch, runSqliteTransaction } from '../run-sqlite-transaction.ts'
import { entity, entityMention } from '../schema/entity.ts'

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

export class EntityRepository {
  private readonly database: CompanyFileDatabase

  constructor(database: CompanyFileDatabase) {
    this.database = database
  }

  async listByCompany(companyId: string): Promise<StoredMention[]> {
    const entities = await this.database.select().from(entity).where(eq(entity.companyId, companyId))
    if (entities.length === 0) return []
    const ids = entities.map((row) => row.id)
    const mentions = await this.database
      .select()
      .from(entityMention)
      .where(inArray(entityMention.entityId, ids))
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
      if (existingIds.length > 0) {
        this.database.delete(entityMention).where(inArray(entityMention.entityId, existingIds)).run()
      }
      this.database.delete(entity).where(eq(entity.companyId, companyId)).run()
      if (built.entities.length > 0) this.database.insert(entity).values(built.entities).run()
      if (built.mentions.length > 0) this.database.insert(entityMention).values(built.mentions).run()
    })
    if (ran) return
    const statements = [
      ...(existingIds.length > 0
        ? [this.database.delete(entityMention).where(inArray(entityMention.entityId, existingIds))]
        : []),
      this.database.delete(entity).where(eq(entity.companyId, companyId)),
      ...(built.entities.length > 0 ? [this.database.insert(entity).values(built.entities)] : []),
      ...(built.mentions.length > 0 ? [this.database.insert(entityMention).values(built.mentions)] : []),
    ]
    await runD1Batch(this.database, statements)
  }
}

function buildRows(companyId: string, rows: EntityMentionInput[]) {
  const entities: { id: string; companyId: string; name: string; type: string }[] = []
  const mentions: { id: string; entityId: string; chunkId: string }[] = []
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
