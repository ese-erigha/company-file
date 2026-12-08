import { COMPANY_STATUS } from 'company-file-domain'
import type { CompanyRepository } from 'db'

import type { IngestQueueStarter } from '../../../api-deps.ts'

export async function enqueueCompanies(input: {
  companies: CompanyRepository
  queue: IngestQueueStarter
}): Promise<string[]> {
  const rows = await input.companies.listAll()
  const companyIds = rows.filter((row) => row.status !== COMPANY_STATUS.ready).map((row) => row.id)
  if (companyIds.length === 0) return []
  await input.queue.start(companyIds)
  return companyIds
}
