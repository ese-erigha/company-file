import { ERROR_CODE, STOP_SENTENCE } from 'company-file-domain'
import type { CompanyRepository } from 'db'

import { toCompanyJson, type CompanyJson } from '../../../company-json.ts'
import { RequestError } from '../../../http-error.ts'

export async function listReadyCompanies(companies: CompanyRepository): Promise<CompanyJson[]> {
  const rows = await companies.listReady()
  return rows.map((row) => toCompanyJson(row))
}

export async function findCompaniesByName(companies: CompanyRepository, name: string): Promise<CompanyJson[]> {
  const rows = await companies.findByName(name)
  if (rows.length === 0) {
    throw new RequestError(404, ERROR_CODE.notFound, STOP_SENTENCE.unknownCompany)
  }
  return rows.map((row) => toCompanyJson(row))
}

export async function readCompany(companies: CompanyRepository, companyId: string): Promise<CompanyJson> {
  const row = await companies.get(companyId)
  if (row === undefined) {
    throw new RequestError(404, ERROR_CODE.notFound, 'This company does not exist.')
  }
  return toCompanyJson(row)
}
