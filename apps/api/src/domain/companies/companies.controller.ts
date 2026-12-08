import { Hono } from 'hono'

import type { ApiDeps } from '../../api-deps.ts'
import { registerQuestions } from '../questions/questions.controller.ts'
import { findCompaniesByName, listReadyCompanies, readCompany } from './usecases/find-company.usecase.ts'

export function companiesController(deps: ApiDeps): Hono {
  const routes = new Hono()

  routes.get('/', async (c) => {
    const name = c.req.query('name')
    if (name === undefined) {
      const companies = await listReadyCompanies(deps.companies)
      const body = { companies }
      return c.json(body)
    }
    const companies = await findCompaniesByName(deps.companies, name)
    const body = { companies }
    return c.json(body)
  })

  routes.get('/:id', async (c) => {
    const company = await readCompany(deps.companies, c.req.param('id'))
    return c.json(company)
  })

  registerQuestions(routes, deps)
  return routes
}
