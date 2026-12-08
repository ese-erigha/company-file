import type { Company } from '../../company/company'
import { getHttpClient } from './client'
import { COMPANY_PATH } from './endpoints'

type CompaniesResponse = { companies: Company[] }

/** Lists the companies a person can open from the home screen. */
export async function listReadyCompanies(): Promise<Company[]> {
  const response = await getHttpClient().get<CompaniesResponse>(COMPANY_PATH.LIST)
  return response.companies
}

/** Finds companies whose legal name or common name matches the query. */
export async function findCompaniesByName(name: string): Promise<Company[]> {
  const queryInput = { name }
  const query = new URLSearchParams(queryInput)
  const response = await getHttpClient().get<CompaniesResponse>(`${COMPANY_PATH.LIST}?${query.toString()}`)
  return response.companies
}

/** Reads one company, including a pending or failed row. */
export async function readCompany(companyId: string): Promise<Company> {
  return getHttpClient().get<Company>(COMPANY_PATH.byId(companyId))
}
