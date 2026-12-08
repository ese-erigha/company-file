import { COMPANY_STATUS, type CompanyStatus } from 'company-file-domain'
import { eq, or, sql } from 'drizzle-orm'

import type { CompanyFileDatabase } from '../create-database.ts'
import { company, type CompanyRecord } from '../schema/company.ts'

export type InsertPendingCompany = {
  id: string
  legalName: string
  commonName: string
  updatedAt: number
}

export type SetCompanyStatusInput = {
  id: string
  status: CompanyStatus
  failureReason: string
  updatedAt: number
}

export class CompanyRepository {
  private readonly database: CompanyFileDatabase

  constructor(database: CompanyFileDatabase) {
    this.database = database
  }

  async get(id: string): Promise<CompanyRecord | undefined> {
    const rows = await this.database.select().from(company).where(eq(company.id, id)).limit(1)
    return rows[0]
  }

  async findByName(name: string): Promise<CompanyRecord[]> {
    const pattern = namePattern(name)
    if (pattern === null) return []
    const legalName = sql`lower(${company.legalName}) LIKE ${pattern} ESCAPE '\\'`
    const commonName = sql`lower(${company.commonName}) LIKE ${pattern} ESCAPE '\\'`
    return this.database.select().from(company).where(or(legalName, commonName))
  }

  async listReady(): Promise<CompanyRecord[]> {
    return this.database.select().from(company).where(eq(company.status, COMPANY_STATUS.ready))
  }

  async listAll(): Promise<CompanyRecord[]> {
    return this.database.select().from(company)
  }

  async insertPending(input: InsertPendingCompany): Promise<CompanyRecord> {
    const row: CompanyRecord = {
      id: input.id,
      legalName: input.legalName,
      commonName: input.commonName,
      cik: '',
      status: COMPANY_STATUS.pending,
      failureReason: '',
      updatedAt: input.updatedAt,
    }
    await this.database.insert(company).values(row)
    return row
  }

  async setCik(id: string, cik: string, updatedAt: number): Promise<void> {
    const values = { cik, updatedAt }
    await this.database.update(company).set(values).where(eq(company.id, id))
  }

  async setStatus(input: SetCompanyStatusInput): Promise<CompanyRecord | undefined> {
    await this.database
      .update(company)
      .set(statusValues(input))
      .where(eq(company.id, input.id))
    return this.get(input.id)
  }
}

function namePattern(name: string): string | null {
  const needle = name.trim().toLowerCase()
  if (needle === '') return null
  const escaped = needle.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_')
  return `%${escaped}%`
}

function statusValues(input: SetCompanyStatusInput): {
  status: CompanyStatus
  failureReason: string
  updatedAt: number
} {
  return {
    status: input.status,
    failureReason: input.failureReason,
    updatedAt: input.updatedAt,
  }
}
