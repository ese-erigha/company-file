import type { Answer } from '../../company/company'
import { getHttpClient } from './client'
import { COMPANY_PATH } from './endpoints'

/** Asks one question about one company. */
export async function askCompanyQuestion(companyId: string, question: string): Promise<Answer> {
  const body = { question }
  return getHttpClient().post<Answer>(COMPANY_PATH.questions(companyId), body)
}
