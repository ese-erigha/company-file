import { COMPANY_STATUS, type Company } from '../src/company/company.ts'

/**
 * Fixture token: company-file-admin
 * Type that value in the token field. The admin screen does not import this file.
 */
export const FIXTURE_ADMIN_TOKEN = 'company-file-admin'

export const UNAUTHORIZED_MESSAGE = 'The admin token is missing or wrong.'

export const ENTER_NAMES_MESSAGE = 'Enter a legal name and a common name.'

export const COMPANY_MISSING_MESSAGE = 'This company does not exist.'

export const RETRY_FAILED_ONLY_MESSAGE = 'Only a failed company can be retried.'

const SEED: readonly Company[] = [
  {
    id: 'apple',
    legalName: 'Apple Inc.',
    commonName: 'Apple',
    status: COMPANY_STATUS.READY,
    failureReason: null,
    updatedAt: 500,
  },
  {
    id: 'northern-trust',
    legalName: 'Northern Trust Corporation',
    commonName: 'Northern Trust',
    status: COMPANY_STATUS.READY,
    failureReason: null,
    updatedAt: 400,
  },
  {
    id: 'northrop',
    legalName: 'Northrop Grumman Corporation',
    commonName: 'Northrop Grumman',
    status: COMPANY_STATUS.READY,
    failureReason: null,
    updatedAt: 300,
  },
  {
    id: 'pending-holdings',
    legalName: 'Pending Holdings Inc.',
    commonName: 'Pending Holdings',
    status: COMPANY_STATUS.PENDING,
    failureReason: null,
    updatedAt: 200,
  },
  {
    id: 'missing-filing',
    legalName: 'Missing Filing Inc.',
    commonName: 'Missing Filing',
    status: COMPANY_STATUS.FAILED,
    failureReason: 'The glossy annual report is missing.',
    updatedAt: 100,
  },
]

export function seedCompanies(): Company[] {
  return SEED.map((company) => ({ ...company }))
}
