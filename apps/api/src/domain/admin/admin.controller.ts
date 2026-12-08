import { ERROR_CODE } from 'company-file-domain'
import { Hono } from 'hono'

import type { ApiDeps } from '../../api-deps.ts'
import { RequestError } from '../../http-error.ts'
import { createCompany } from './usecases/create-company.usecase.ts'
import { enqueueCompanies } from './usecases/enqueue-companies.usecase.ts'
import { listCompanies } from './usecases/list-companies.usecase.ts'
import { retryCompany } from './usecases/retry-company.usecase.ts'

export function adminController(deps: ApiDeps): Hono {
  const admin = new Hono()

  admin.use('*', async (c, next) => {
    const header = c.req.header('Authorization')
    if (header !== `Bearer ${deps.adminToken}`) {
      throw new RequestError(401, ERROR_CODE.unauthorized, 'The admin token is missing or wrong.')
    }
    await next()
  })

  admin.post('/companies', async (c) => {
    const names = readNames(await readJson(c))
    const createInput = {
      companies: deps.companies,
      ingest: deps.ingest,
      legalName: names.legalName,
      commonName: names.commonName,
      now: deps.now(),
    }
    const company = await createCompany(createInput)
    return c.json(company, 201)
  })

  admin.get('/companies', async (c) => {
    const companies = await listCompanies(deps.companies)
    const body = { companies }
    return c.json(body)
  })

  admin.post('/companies/queues', async (c) => {
    const queueInput = {
      companies: deps.companies,
      queue: deps.ingestQueue,
    }
    const companyIds = await enqueueCompanies(queueInput)
    const body = { companyIds }
    return c.json(body)
  })

  admin.post('/companies/:id/retries', async (c) => {
    const retryInput = {
      companies: deps.companies,
      ingest: deps.ingest,
      companyId: c.req.param('id'),
      now: deps.now(),
    }
    const company = await retryCompany(retryInput)
    return c.json(company)
  })

  return admin
}

async function readJson(c: { req: { json(): Promise<unknown> } }): Promise<unknown> {
  try {
    return await c.req.json()
  } catch {
    throw new RequestError(400, ERROR_CODE.validationFailed, 'The request is invalid.')
  }
}

function readNames(value: unknown): { legalName: string; commonName: string } {
  if (!isRecord(value)) throw new RequestError(400, ERROR_CODE.validationFailed, 'The request is invalid.')
  const legalName = value.legalName
  const commonName = value.commonName
  if (typeof legalName !== 'string' || legalName.trim() === '') {
    throw new RequestError(400, ERROR_CODE.validationFailed, 'Enter a legal name and a common name.')
  }
  if (typeof commonName !== 'string' || commonName.trim() === '') {
    throw new RequestError(400, ERROR_CODE.validationFailed, 'Enter a legal name and a common name.')
  }
  return { legalName: legalName.trim(), commonName: commonName.trim() }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
