import { and, eq, getTableColumns, inArray } from 'drizzle-orm'

import type { CompanyFileDatabase } from '../create-database.ts'
import { runD1Batch, runSqliteTransaction } from '../run-sqlite-transaction.ts'
import { fact, type FactRecord, type NewFactRecord } from '../schema/fact.ts'

const D1_MAX_BOUND_PARAMETERS = 100
export const FACT_INSERT_BATCH = Math.floor(D1_MAX_BOUND_PARAMETERS / Object.keys(getTableColumns(fact)).length)

export class FactRepository {
  private readonly database: CompanyFileDatabase

  constructor(database: CompanyFileDatabase) {
    this.database = database
  }

  async latestFilingDate(companyId: string, form: string): Promise<string | null> {
    const rows = await this.database
      .select({ filingDate: fact.filingDate })
      .from(fact)
      .where(and(eq(fact.companyId, companyId), eq(fact.form, form)))
    return newestDate(rows.map((row) => row.filingDate))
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
      insertFactBatches(rows, (batch) => {
        this.database.insert(fact).values(batch).run()
      })
    })
    if (ran) return
    const statements = [
      this.database.delete(fact).where(eq(fact.companyId, companyId)),
      ...factBatches(rows).map((batch) => this.database.insert(fact).values(batch)),
    ]
    await runD1Batch(this.database, statements)
  }
}

function insertFactBatches(rows: NewFactRecord[], insert: (batch: NewFactRecord[]) => void): void {
  for (const batch of factBatches(rows)) insert(batch)
}

function newestDate(dates: string[]): string | null {
  if (dates.length === 0) return null
  return dates.reduce((best, date) => (date > best ? date : best))
}

function factBatches(rows: NewFactRecord[]): NewFactRecord[][] {
  const batches: NewFactRecord[][] = []
  for (let index = 0; index < rows.length; index += FACT_INSERT_BATCH) {
    batches.push(rows.slice(index, index + FACT_INSERT_BATCH))
  }
  return batches
}
