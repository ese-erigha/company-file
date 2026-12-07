import type { CompanyRepository } from 'db'

import { toCompanyJson, type CompanyJson } from '../../../company-json.ts'

export async function listCompanies(companies: CompanyRepository): Promise<CompanyJson[]> {
  const rows = await companies.listAll()
  return rows.map((row) => toCompanyJson(row))
}
