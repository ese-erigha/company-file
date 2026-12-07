import { COMPANY_STATUS, ERROR_CODE } from 'company-file-domain'
import type { CompanyRepository } from 'db'

import type { IngestStarter } from '../../../api-deps.ts'
import { toCompanyJson, type CompanyJson } from '../../../company-json.ts'
import { RequestError } from '../../../http-error.ts'

export async function retryCompany(input: {
  companies: CompanyRepository
  ingest: IngestStarter
  companyId: string
  now: number
}): Promise<CompanyJson> {
  const existing = await input.companies.get(input.companyId)
  if (existing === undefined) {
    throw new RequestError(404, ERROR_CODE.notFound, 'This company does not exist.')
  }
  const updated = await input.companies.setStatus({
    id: input.companyId,
    status: COMPANY_STATUS.pending,
    failureReason: '',
    updatedAt: input.now,
  })
  if (updated === undefined) {
    throw new RequestError(404, ERROR_CODE.notFound, 'This company does not exist.')
  }
  await input.ingest.start(updated.id)
  return toCompanyJson(updated)
}
