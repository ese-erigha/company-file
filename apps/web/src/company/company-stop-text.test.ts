import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { COMPANY_STATUS, type Company } from './company'
import { companyStopText } from './company-stop-text'
import { STOP_TEXT } from './company.constants'

const UPDATED_AT = 1_700_000_000_000

function company(status: Company['status'], failureReason: string | null): Company {
  return {
    id: 'example',
    legalName: 'Example Inc.',
    commonName: 'Example',
    status,
    failureReason,
    updatedAt: UPDATED_AT,
  }
}

describe('companyStopText', () => {
  it('when the company is ready, then there is no stop', () => {
    assert.equal(companyStopText(company(COMPANY_STATUS.READY, null)), null)
  })

  it('when the company is pending, then the stop is the not-ready sentence', () => {
    assert.equal(companyStopText(company(COMPANY_STATUS.PENDING, null)), STOP_TEXT.NOT_READY)
  })

  it('when the company is processing, then the stop says the download is still running', () => {
    assert.equal(companyStopText(company(COMPANY_STATUS.PROCESSING, null)), STOP_TEXT.PROCESSING)
  })

  it('when the company failed with a reason, then the stop is that reason', () => {
    assert.equal(companyStopText(company(COMPANY_STATUS.FAILED, 'The glossy annual report is missing.')), 'The glossy annual report is missing.')
  })

  it('when the company failed with no reason, then the stop is the not-ready sentence', () => {
    assert.equal(companyStopText(company(COMPANY_STATUS.FAILED, '')), STOP_TEXT.NOT_READY)
  })
})
