import { and, eq, inArray } from 'drizzle-orm'

import type { CompanyFileDatabase } from '../create-database.ts'
import { runSqliteTransaction } from '../run-sqlite-transaction.ts'
import { fact, type FactRecord, type NewFactRecord } from '../schema/fact.ts'

export class FactRepository {
  private readonly database: CompanyFileDatabase

  constructor(database: CompanyFileDatabase) {
    this.database = database
  }

  async listByTags(companyId: string, tags: readonly string[]): Promise<FactRecord[]> {
    if (tags.length === 0) return []
    return this.database
      .select()
      .from(fact)
      .where(and(eq(fact.companyId, companyId), inArray(fact.tag, [...tags])))
  }

  async replaceForCompany(companyId: string, rows: NewFactRecord[]): Promise<void> {
    const ran = runSqliteTransaction(this.database, () => {
      this.database.delete(fact).where(eq(fact.companyId, companyId)).run()
      if (rows.length === 0) return
      this.database.insert(fact).values(rows).run()
    })
    if (ran) return
    await this.database.transaction(async (tx) => {
      await tx.delete(fact).where(eq(fact.companyId, companyId))
      if (rows.length === 0) return
      await tx.insert(fact).values(rows)
    })
  }
}
