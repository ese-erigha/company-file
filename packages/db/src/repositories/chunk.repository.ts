import { PASSAGE_LIMIT } from 'company-file-domain'
import type { SQL } from 'drizzle-orm'
import { and, eq } from 'drizzle-orm'
import { sql } from 'drizzle-orm'

import type { CompanyFileDatabase } from '../create-database.ts'
import { runD1Batch, runSqliteTransaction } from '../run-sqlite-transaction.ts'
import { chunk, type ChunkRecord, type NewChunkRecord } from '../schema/chunk.ts'

export type ChunkSearchInput = {
  companyId: string
  fileType: string
  query: string
  limit?: number
}

type DatabaseWithAll = CompanyFileDatabase & {
  all<T>(query: SQL): T[] | Promise<T[]>
}

const CHUNK_INSERT_BATCH = 2

export class ChunkRepository {
  private readonly database: CompanyFileDatabase

  constructor(database: CompanyFileDatabase) {
    this.database = database
  }

  async latestFilingDate(companyId: string, form: string): Promise<string | null> {
    const rows = await this.database
      .select({ filingDate: chunk.filingDate })
      .from(chunk)
      .where(and(eq(chunk.companyId, companyId), eq(chunk.form, form)))
    return newestDate(rows.map((row) => row.filingDate))
  }

  async listByCompany(companyId: string): Promise<ChunkRecord[]> {
    return this.database.select().from(chunk).where(eq(chunk.companyId, companyId))
  }

  async listByCompanyAndFileType(companyId: string, fileType: string): Promise<ChunkRecord[]> {
    return this.database
      .select()
      .from(chunk)
      .where(and(eq(chunk.companyId, companyId), eq(chunk.fileType, fileType)))
  }

  async replaceForCompany(companyId: string, rows: NewChunkRecord[]): Promise<void> {
    const ran = runSqliteTransaction(this.database, () => {
      this.database.delete(chunk).where(eq(chunk.companyId, companyId)).run()
      for (const batch of chunkBatches(rows)) {
        this.database.insert(chunk).values(batch).run()
      }
    })
    if (ran) return
    const statements = [
      this.database.delete(chunk).where(eq(chunk.companyId, companyId)),
      ...chunkBatches(rows).map((batch) => this.database.insert(chunk).values(batch)),
    ]
    await runD1Batch(this.database, statements)
  }

  async searchKeywords(input: ChunkSearchInput): Promise<ChunkRecord[]> {
    const match = ftsQuery(input.query)
    if (match === '') return []
    const limit = input.limit ?? PASSAGE_LIMIT
    const query = sql`
      SELECT
        chunk.id AS id,
        chunk.company_id AS companyId,
        chunk.file_type AS fileType,
        chunk.form AS form,
        chunk.filing_date AS filingDate,
        chunk.location AS location,
        chunk.text AS text,
        chunk.archive_url AS archiveUrl
      FROM chunk_fts
      JOIN chunk ON chunk.id = chunk_fts.chunk_id
      WHERE chunk_fts MATCH ${match}
        AND chunk.company_id = ${input.companyId}
        AND chunk.file_type = ${input.fileType}
      ORDER BY chunk_fts.rank
      LIMIT ${limit}
    `
    const rows = await (this.database as DatabaseWithAll).all<ChunkRecord>(query)
    return rows
  }
}

function newestDate(dates: string[]): string | null {
  if (dates.length === 0) return null
  return dates.reduce((best, date) => (date > best ? date : best))
}

function chunkBatches(rows: NewChunkRecord[]): NewChunkRecord[][] {
  const batches: NewChunkRecord[][] = []
  for (let index = 0; index < rows.length; index += CHUNK_INSERT_BATCH) {
    batches.push(rows.slice(index, index + CHUNK_INSERT_BATCH))
  }
  return batches
}

function ftsQuery(text: string): string {
  const tokens = text.match(/[A-Za-z0-9]+/g) ?? []
  if (tokens.length === 0) return ''
  return tokens.map((token) => `"${token.replaceAll('"', '')}"`).join(' OR ')
}
