import { PASSAGE_LIMIT } from 'company-file-domain'
import type { SQL } from 'drizzle-orm'
import { and, eq } from 'drizzle-orm'
import { sql } from 'drizzle-orm'

import type { CompanyFileDatabase } from '../create-database.ts'
import { runSqliteTransaction } from '../run-sqlite-transaction.ts'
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

export class ChunkRepository {
  private readonly database: CompanyFileDatabase

  constructor(database: CompanyFileDatabase) {
    this.database = database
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
      if (rows.length === 0) return
      this.database.insert(chunk).values(rows).run()
    })
    if (ran) return
    await this.database.transaction(async (tx) => {
      await tx.delete(chunk).where(eq(chunk.companyId, companyId))
      if (rows.length === 0) return
      await tx.insert(chunk).values(rows)
    })
  }

  async setEmbeddings(rows: { id: string; embedding: string }[]): Promise<void> {
    if (rows.length === 0) return
    const ran = runSqliteTransaction(this.database, () => {
      for (const row of rows) {
        this.database.update(chunk).set({ embedding: row.embedding }).where(eq(chunk.id, row.id)).run()
      }
    })
    if (ran) return
    await this.database.transaction(async (tx) => {
      for (const row of rows) {
        await tx.update(chunk).set({ embedding: row.embedding }).where(eq(chunk.id, row.id))
      }
    })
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
        chunk.archive_url AS archiveUrl,
        chunk.embedding AS embedding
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

function ftsQuery(text: string): string {
  const tokens = text.match(/[A-Za-z0-9]+/g) ?? []
  if (tokens.length === 0) return ''
  return tokens.map((token) => `"${token.replaceAll('"', '')}"`).join(' OR ')
}
