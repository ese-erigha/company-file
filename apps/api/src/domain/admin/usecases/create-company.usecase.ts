import { COMPANY_STATUS } from 'company-file-domain'
import type { CompanyRepository } from 'db'

import type { IngestStarter } from '../../../api-deps.ts'
import { toCompanyJson, type CompanyJson } from '../../../company-json.ts'

export async function createCompany(input: {
  companies: CompanyRepository
  ingest: IngestStarter
  legalName: string
  commonName: string
  now: number
}): Promise<CompanyJson> {
  const id = await nextCompanyId(input.companies, input.commonName, input.now)
  const row = await input.companies.insertPending({
    id,
    legalName: input.legalName,
    commonName: input.commonName,
    updatedAt: input.now,
  })
  const started = await input.ingest.start(row.id)
  if (!started) return toCompanyJson(row)
  const processing = await input.companies.setStatus({
    id: row.id,
    status: COMPANY_STATUS.processing,
    failureReason: '',
    updatedAt: input.now,
  })
  return toCompanyJson(processing ?? row)
}

async function nextCompanyId(companies: CompanyRepository, commonName: string, now: number): Promise<string> {
  const base = companySlug(commonName)
  const existing = await companies.get(base)
  if (existing === undefined) return base
  return `${base}-${now}`
}

function companySlug(commonName: string): string {
  const slug = commonName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return slug === '' ? 'company' : slug
}
