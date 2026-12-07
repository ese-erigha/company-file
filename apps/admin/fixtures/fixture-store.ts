import { COMPANY_STATUS, type Company } from '../src/company/company.ts'
import {
  COMPANY_MISSING_MESSAGE,
  ENTER_NAMES_MESSAGE,
  FIXTURE_ADMIN_TOKEN,
  RETRY_FAILED_ONLY_MESSAGE,
  seedCompanies,
  UNAUTHORIZED_MESSAGE,
} from './fixture-data.ts'

export class FixtureRequestError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.name = 'FixtureRequestError'
    this.status = status
    this.code = code
  }
}

/** The companies of the admin dev server. A new row is pending at once. No download runs here. */
export class FixtureStore {
  private readonly companies: Company[]
  private clock: number

  constructor() {
    this.companies = seedCompanies()
    this.clock = 1_000
  }

  list(): Company[] {
    return [...this.companies].sort((left, right) => right.updatedAt - left.updatedAt)
  }

  add(legalName: unknown, commonName: unknown): Company {
    const legal = typeof legalName === 'string' ? legalName.trim() : ''
    const common = typeof commonName === 'string' ? commonName.trim() : ''
    if (legal === '' || common === '') throw new FixtureRequestError(400, 'bad_request', ENTER_NAMES_MESSAGE)
    const company: Company = {
      id: `added-${this.companies.length + 1}`,
      legalName: legal,
      commonName: common,
      status: COMPANY_STATUS.PENDING,
      failureReason: null,
      updatedAt: this.tick(),
    }
    this.companies.push(company)
    return company
  }

  retry(companyId: string): Company {
    const company = this.companies.find((item) => item.id === companyId)
    if (!company) throw new FixtureRequestError(404, 'not_found', COMPANY_MISSING_MESSAGE)
    if (company.status !== COMPANY_STATUS.FAILED) {
      throw new FixtureRequestError(409, 'conflict', RETRY_FAILED_ONLY_MESSAGE)
    }
    company.status = COMPANY_STATUS.PENDING
    company.failureReason = null
    company.updatedAt = this.tick()
    return company
  }

  private tick(): number {
    this.clock += 1
    return this.clock
  }
}

export function requireAdmin(request: Request): void {
  const header = request.headers.get('authorization')
  if (header !== `Bearer ${FIXTURE_ADMIN_TOKEN}`) {
    throw new FixtureRequestError(401, 'unauthorized', UNAUTHORIZED_MESSAGE)
  }
}
