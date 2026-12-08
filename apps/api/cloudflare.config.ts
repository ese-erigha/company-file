import { bindings, defineConfig, defineContainer, exports } from 'cf/config'
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' }

const WEB_ORIGIN = 'https://company-file-staging-web.ese-erigha.workers.dev'
const ADMIN_ORIGIN = 'https://company-file-staging-admin.ese-erigha.workers.dev'

const ingestContainer = defineContainer({
  name: 'company-file-staging-ingest',
  image: { dockerfile: '../ingest/Dockerfile' },
  instanceType: 'standard-2',
  maxInstances: 2,
})

export default defineConfig({
  containers: [ingestContainer],
  worker: {
    name: 'company-file-staging-api',
    entrypoint,
    compatibilityDate: '2026-11-11',
    workersDev: true,
    observability: { enabled: true },
    exports: {
      CompanyIngest: exports.workflow({ name: 'company-file-staging-company-ingest' }),
      QuestionLimiter: exports.durableObject({ storage: 'sqlite' }),
      IngestContainer: exports.durableObject({ storage: 'sqlite', container: ingestContainer }),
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
      INGEST: bindings.durableObject({
        worker: 'company-file-staging-api',
        exportName: 'IngestContainer',
      }),
      CHUNK_VECTORS: bindings.vectorize({ name: 'company-file-staging-chunks' }),
      WEB_ORIGIN: bindings.text(WEB_ORIGIN),
      ADMIN_ORIGIN: bindings.text(ADMIN_ORIGIN),
    },
  },
})
