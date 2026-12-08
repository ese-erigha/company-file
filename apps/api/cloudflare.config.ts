import { bindings, defineConfig, defineContainer, exports, triggers } from 'cf/config'
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' }

const WEB_ORIGIN = 'https://company-file-staging-web.ese-erigha.workers.dev'
const ADMIN_ORIGIN = 'https://company-file-staging-admin.ese-erigha.workers.dev'

const containerImage = { dockerfile: '../ingest/Dockerfile' }
const containerOptions = {
  name: 'company-file-staging-ingest',
  image: containerImage,
  instanceType: 'standard-2' as const,
  maxInstances: 2,
}
const ingestContainer = defineContainer(containerOptions)
// 11:00 UTC is the daily filing check.
const dailyCheck = triggers.scheduled({ schedule: '0 11 * * *' })

const companyIngestExport = { name: 'company-file-staging-company-ingest' }
const ingestQueueExport = { name: 'company-file-staging-ingest-queue' }
const questionLimiterExport = { storage: 'sqlite' as const }
const ingestContainerExport = { storage: 'sqlite' as const, container: ingestContainer }
const databaseBinding = {
  id: '8de5aff9-0c37-45f5-83dd-09eaadcdfe82',
  name: 'company-file-staging-db',
}
const ingestWorkflowBinding = {
  name: 'company-file-staging-company-ingest',
  worker: 'company-file-staging-api',
  exportName: 'CompanyIngest',
}
const ingestQueueBinding = {
  name: 'company-file-staging-ingest-queue',
  worker: 'company-file-staging-api',
  exportName: 'IngestQueue',
}
const questionLimiterBinding = {
  worker: 'company-file-staging-api',
  exportName: 'QuestionLimiter',
}
const ingestBinding = {
  worker: 'company-file-staging-api',
  exportName: 'IngestContainer',
}
const vectorBinding = { name: 'company-file-staging-chunks' }

const config = {
  containers: [ingestContainer],
  worker: {
    name: 'company-file-staging-api',
    entrypoint,
    compatibilityDate: '2026-11-11',
    workersDev: true,
    observability: { enabled: true },
    triggers: [dailyCheck],
    exports: {
      CompanyIngest: exports.workflow(companyIngestExport),
      IngestQueue: exports.workflow(ingestQueueExport),
      QuestionLimiter: exports.durableObject(questionLimiterExport),
      IngestContainer: exports.durableObject(ingestContainerExport),
    },
    env: {
      DB: bindings.d1(databaseBinding),
      COMPANY_INGEST: bindings.workflow(ingestWorkflowBinding),
      INGEST_QUEUE: bindings.workflow(ingestQueueBinding),
      QUESTION_LIMITER: bindings.durableObject(questionLimiterBinding),
      INGEST: bindings.durableObject(ingestBinding),
      CHUNK_VECTORS: bindings.vectorize(vectorBinding),
      WEB_ORIGIN: bindings.text(WEB_ORIGIN),
      ADMIN_ORIGIN: bindings.text(ADMIN_ORIGIN),
    },
  },
}

export default defineConfig(config)
