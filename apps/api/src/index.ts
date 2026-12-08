import type { ExecutionContext } from 'hono'

import { createApp } from './app.ts'
import { CompanyIngest } from './company-ingest/company-ingest.ts'
import { IngestQueue } from './company-ingest/ingest-queue.ts'
import { IngestContainer } from './company-ingest/ingest-container.ts'
import { QuestionLimiter } from './rate-limiter.ts'
import { runDailyCheck } from './company-ingest/daily-check.ts'
import { depsFromEnv, type ApiEnv } from './worker-env.ts'

export { CompanyIngest, IngestContainer, IngestQueue, QuestionLimiter }

type WaitContext = {
  waitUntil(promise: Promise<unknown>): void
}

export default {
  fetch(request: Request, env: ApiEnv, ctx: ExecutionContext): Promise<Response> {
    return Promise.resolve(createApp(depsFromEnv(env)).fetch(request, env, ctx))
  },
  scheduled(_controller: unknown, env: ApiEnv, ctx: WaitContext): void {
    ctx.waitUntil(runDailyCheck(env))
  },
}
