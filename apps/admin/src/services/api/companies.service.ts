import type { Company } from '../../company/company'
import { getHttpClient } from './client'
import { ADMIN_PATH } from './endpoints'

type CompaniesResponse = { companies: Company[] }

export type CreateCompanyBody = {
  legalName: string
  commonName: string
}

/** Lists every company, including pending and failed rows. */
export async function listCompanies(token: string): Promise<Company[]> {
  const response = await getHttpClient().get<CompaniesResponse>(ADMIN_PATH.LIST, token)
  return response.companies
}

/** Adds a company. The row comes back pending. The download is not part of this call. */
export async function createCompany(token: string, body: CreateCompanyBody): Promise<Company> {
  return getHttpClient().post<Company>(ADMIN_PATH.LIST, body, token)
}

/** Sets a failed company back to pending. */
export async function retryCompany(token: string, companyId: string): Promise<Company> {
  const body = {}
  return getHttpClient().post<Company>(ADMIN_PATH.retries(companyId), body, token)
}
