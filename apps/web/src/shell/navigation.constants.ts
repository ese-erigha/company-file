export const HOME_PATH = '/'
export const SCORES_PATH = '/scores'
export const COMPANY_ROUTE = '/companies/:id'
export const NOT_FOUND_ROUTE = '*'

export function companyPath(companyId: string): string {
  return `/companies/${encodeURIComponent(companyId)}`
}
