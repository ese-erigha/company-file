import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { COMPANY_STATUS, type Company } from '../src/company/company.ts'
import { FIXTURE_ADMIN_TOKEN, UNAUTHORIZED_MESSAGE } from './fixture-data.ts'
import { answerRequest } from './fixture-routes.ts'
import { FixtureStore } from './fixture-store.ts'

type CompaniesBody = { companies: Company[] }
type ErrorBody = { error: { code: string; message: string } }

function request(path: string, token: string | null, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers)
  if (token !== null) headers.set('authorization', `Bearer ${token}`)
  const requestInit = { ...init, headers }
  const fixtureRequest = new Request(`http://fixture${path}`, requestInit)
  return answerRequest(new FixtureStore(), fixtureRequest)
}

describe('admin fixture routes', () => {
  it('when the token is missing, then the response is unauthorized', async () => {
    const response = await request('/admin/companies', null)

    const body = (await response.json()) as ErrorBody
    assert.equal(response.status, 401)
    assert.equal(body.error.message, UNAUTHORIZED_MESSAGE)
    assert.equal('companies' in body, false)
  })

  it('when the token is wrong, then the response is unauthorized', async () => {
    const response = await request('/admin/companies', 'wrong-token')

    const body = (await response.json()) as ErrorBody
    assert.equal(response.status, 401)
    assert.equal(body.error.code, 'unauthorized')
  })

  it('when the token is valid, then the list includes pending and failed companies', async () => {
    const response = await request('/admin/companies', FIXTURE_ADMIN_TOKEN)

    const body = (await response.json()) as CompaniesBody
    assert.equal(response.status, 200)
    const pending = body.companies.find((company) => company.id === 'pending-holdings')
    const failed = body.companies.find((company) => company.id === 'missing-filing')
    assert.equal(pending?.status, COMPANY_STATUS.PENDING)
    assert.equal(failed?.status, COMPANY_STATUS.FAILED)
    assert.equal(failed?.failureReason, 'The glossy annual report is missing.')
  })

  it('when a company is added, then the response is 201 and the row is pending', async () => {
    const store = new FixtureStore()
    const companyNames = { legalName: 'New Filing Inc.', commonName: 'New Filing' }
    const payload = JSON.stringify(companyNames)
    const init = {
      method: 'POST',
      headers: { authorization: `Bearer ${FIXTURE_ADMIN_TOKEN}`, 'content-type': 'application/json' },
      body: payload,
    }
    const createRequest = new Request('http://fixture/admin/companies', init)
    const response = await answerRequest(store, createRequest)

    const created = (await response.json()) as Company
    assert.equal(response.status, 201)
    assert.equal(created.status, COMPANY_STATUS.PENDING)
    assert.equal(created.failureReason, null)
    const listInit = { headers: { authorization: `Bearer ${FIXTURE_ADMIN_TOKEN}` } }
    const listRequest = new Request('http://fixture/admin/companies', listInit)
    const listed = await answerRequest(store, listRequest)
    const body = (await listed.json()) as CompaniesBody
    assert.equal(body.companies[0]?.id, created.id)
  })

  it('when a pending company is started, then the row is processing', async () => {
    const store = new FixtureStore()
    const init = {
      method: 'POST',
      headers: { authorization: `Bearer ${FIXTURE_ADMIN_TOKEN}` },
    }
    const startRequest = new Request('http://fixture/admin/companies/pending-holdings/retries', init)
    const response = await answerRequest(store, startRequest)

    const company = (await response.json()) as Company
    assert.equal(response.status, 200)
    assert.equal(company.status, COMPANY_STATUS.PROCESSING)
    assert.equal(company.failureReason, null)
  })

  it('when a failed company is retried, then the row is processing', async () => {
    const store = new FixtureStore()
    const init = {
      method: 'POST',
      headers: { authorization: `Bearer ${FIXTURE_ADMIN_TOKEN}` },
    }
    const retryRequest = new Request('http://fixture/admin/companies/missing-filing/retries', init)
    const response = await answerRequest(store, retryRequest)

    const company = (await response.json()) as Company
    assert.equal(response.status, 200)
    assert.equal(company.status, COMPANY_STATUS.PROCESSING)
    assert.equal(company.failureReason, null)
  })
})
