import { bindings, defineConfig, exports } from 'cf/config'
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' }

// Replace the database id with the id from `cf d1 create --name company-file-staging-db`.
// Replace example with the workers.dev subdomain of this account.
const WEB_ORIGIN = 'https://company-file-staging-web.example.workers.dev'
const ADMIN_ORIGIN = 'https://company-file-staging-admin.example.workers.dev'

export default defineConfig({
  worker: {
    name: 'company-file-staging-api',
    entrypoint,
    compatibilityDate: '2026-11-11',
    workersDev: true,
    observability: { enabled: true },
    exports: {
      CompanyIngest: exports.workflow({ name: 'company-file-staging-company-ingest' }),
      QuestionLimiter: exports.durableObject({ storage: 'sqlite' }),
    },
    env: {
      DB: bindings.d1({
        id: '8de5aff9-0c37-45f5-83dd-09eaadcdfe82',
        name: 'company-file-staging-db',
      }),
      COMPANY_INGEST: bindings.workflow({
        name: 'company-file-staging-company-ingest',
        worker: 'company-file-staging-api',
        exportName: 'CompanyIngest',
      }),
      QUESTION_LIMITER: bindings.durableObject({
        worker: 'company-file-staging-api',
        exportName: 'QuestionLimiter',
      }),
      WEB_ORIGIN: bindings.text(WEB_ORIGIN),
      ADMIN_ORIGIN: bindings.text(ADMIN_ORIGIN),
    },
  },
})
