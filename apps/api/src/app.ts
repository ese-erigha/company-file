import { ERROR_CODE } from 'company-file-domain'
import { Hono } from 'hono'

import type { ApiDeps } from './api-deps.ts'
import { adminController } from './domain/admin/admin.controller.ts'
import { companiesController } from './domain/companies/companies.controller.ts'
import { evalsController } from './domain/evals/evals.controller.ts'
import { handleErrors, RequestError } from './http-error.ts'
import { registerMcp } from './mcp/mcp-server.ts'

export function createApp(deps: ApiDeps): Hono {
  const app = new Hono()

  app.use('*', async (c, next) => {
    const origin = c.req.header('Origin')
    if (origin === deps.webOrigin || origin === deps.adminOrigin) {
      c.header('Access-Control-Allow-Origin', origin)
      c.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
      c.header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
      c.header('Vary', 'Origin')
    }
    if (c.req.method === 'OPTIONS') return c.body(null, 204)
    await next()
  })

  app.onError((error, c) => handleErrors(c, error))
  app.get('/health', (c) => {
    const body = { ok: true }
    return c.json(body)
  })
  registerMcp(app, deps)
  app.route('/api/v1/admin', adminController(deps))
  app.route('/api/v1/companies', companiesController(deps))
  app.route('/api/v1/evals', evalsController())
  app.all('/api/v1/*', () => {
    throw new RequestError(404, ERROR_CODE.notFound, 'The resource was not found.')
  })

  return app
}
