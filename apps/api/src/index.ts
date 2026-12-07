import type { ExecutionContext } from 'hono'

import { createApp } from './app.ts'
import { CompanyIngest } from './company-ingest/company-ingest.ts'
import { QuestionLimiter } from './rate-limiter.ts'
import { depsFromEnv, type ApiEnv } from './worker-env.ts'

export { CompanyIngest, QuestionLimiter }

export default {
  fetch(request: Request, env: ApiEnv, ctx: ExecutionContext): Promise<Response> {
    return Promise.resolve(createApp(depsFromEnv(env)).fetch(request, env, ctx))
  },
}
