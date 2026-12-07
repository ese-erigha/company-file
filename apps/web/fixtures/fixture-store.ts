import { COMPANY_STATUS, type Company } from '../src/company/company.ts'
import { STOP_TEXT } from '../src/company/company.constants.ts'
import {
  answerForQuestion,
  COMPANY_MISSING_MESSAGE,
  ENTER_QUESTION_MESSAGE,
  isQuestionTooLong,
  QUESTION_TOO_LONG_MESSAGE,
  SEED_COMPANIES,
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

/** The companies of the dev server. They stay in memory until the server stops. */
export class FixtureStore {
  private readonly companies: Company[]

  constructor(companies: readonly Company[] = SEED_COMPANIES) {
    this.companies = companies.map((company) => ({ ...company }))
  }

  listReady(): Company[] {
    return this.companies
      .filter((company) => company.status === COMPANY_STATUS.READY)
      .sort(byCommonName)
  }

  findByName(name: string): Company[] {
    return this.companies.filter((company) => nameMatches(company, name)).sort(byCommonName)
  }

  findById(companyId: string): Company | undefined {
    return this.companies.find((company) => company.id === companyId)
  }

  requireCompany(companyId: string): Company {
    const company = this.findById(companyId)
    if (!company) throw new FixtureRequestError(404, 'not_found', COMPANY_MISSING_MESSAGE)
    return company
  }

  answerQuestion(companyId: string, question: unknown): ReturnType<typeof answerForQuestion> {
    if (typeof question !== 'string') throw new FixtureRequestError(400, 'bad_request', ENTER_QUESTION_MESSAGE)
    if (isQuestionTooLong(question)) throw new FixtureRequestError(400, 'bad_request', QUESTION_TOO_LONG_MESSAGE)
    if (question.trim() === '') throw new FixtureRequestError(400, 'bad_request', ENTER_QUESTION_MESSAGE)
    const company = this.requireCompany(companyId)
    if (company.status !== COMPANY_STATUS.READY) {
      throw new FixtureRequestError(409, 'conflict', STOP_TEXT.NOT_READY)
    }
    return answerForQuestion(question.trim())
  }
}

function byCommonName(left: Company, right: Company): number {
  return left.commonName.localeCompare(right.commonName)
}

function nameMatches(company: Company, name: string): boolean {
  const needle = name.trim().toLowerCase()
  if (needle === '') return false
  const legalName = company.legalName.toLowerCase()
  const commonName = company.commonName.toLowerCase()
  return legalName.includes(needle) || commonName.includes(needle)
}
