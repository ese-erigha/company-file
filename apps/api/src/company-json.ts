import type { CompanyRecord } from 'db'

export type CompanyJson = {
  id: string
  legalName: string
  commonName: string
  status: string
  failureReason: string | null
  updatedAt: number
}

export function toCompanyJson(row: CompanyRecord): CompanyJson {
  return {
    id: row.id,
    legalName: row.legalName,
    commonName: row.commonName,
    status: row.status,
    failureReason: row.failureReason === '' ? null : row.failureReason,
    updatedAt: row.updatedAt,
  }
}
