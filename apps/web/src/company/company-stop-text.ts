import { COMPANY_STATUS, type Company } from './company'
import { STOP_TEXT } from './company.constants'

/** The stop for a company that is not ready. A ready company has no stop. */
export function companyStopText(company: Company): string | null {
  if (company.status === COMPANY_STATUS.READY) return null
  if (company.status === COMPANY_STATUS.PROCESSING) return STOP_TEXT.PROCESSING
  if (company.status === COMPANY_STATUS.FAILED && company.failureReason) return company.failureReason
  return STOP_TEXT.NOT_READY
}
