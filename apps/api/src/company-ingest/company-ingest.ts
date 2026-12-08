import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers'
import { COMPANY_STATUS } from 'company-file-domain'

import { ingestLock } from '../ingest-lock.ts'
import { depsFromEnv, type ApiEnv } from '../worker-env.ts'
import { upsertCompanyVectors } from '../vectors/upsert-company-vectors.ts'
import { waitForVectors } from '../vectors/wait-for-vectors.ts'
import { applyParseResult } from './apply-parse-result.ts'
import { downloadCompany } from './download-company.ts'
import { INGEST_STEP } from './ingest-steps.ts'

const STORE_STATUS = {
  missing: 'missing',
  failed: 'failed',
  stored: 'stored',
} as const

type StoreStatus = (typeof STORE_STATUS)[keyof typeof STORE_STATUS]

export type CompanyIngestParams = {
  companyId: string
}

type StoredCompany = { status: StoreStatus; previousIds: string[] }

export class CompanyIngest extends WorkflowEntrypoint<ApiEnv, CompanyIngestParams> {
  async run(event: WorkflowEvent<CompanyIngestParams>, step: WorkflowStep): Promise<void> {
    const companyId = event.payload.companyId
    try {
      const stored = await step.do(INGEST_STEP.downloadAndStore, () => storeCompany(this.env, companyId))
      if (stored.status !== STORE_STATUS.stored) return
      const upsertedAt = await step.do(INGEST_STEP.upsertVectors, () =>
        upsertCompanyVectors({
          chunks: depsFromEnv(this.env).chunks,
          embed: depsFromEnv(this.env).embedder,
          vectors: this.env.CHUNK_VECTORS,
          companyId,
          previousIds: stored.previousIds,
        }),
      )
      if (upsertedAt !== null) {
        await step.do(INGEST_STEP.waitForVectors, () => waitForVectors(this.env.CHUNK_VECTORS, upsertedAt))
      }
      await step.do(INGEST_STEP.markReady, async () => {
        await depsFromEnv(this.env).companies.setStatus({
          id: companyId,
          status: COMPANY_STATUS.ready,
          failureReason: '',
          updatedAt: Date.now(),
        })
        return COMPANY_STATUS.ready
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The download failed.'
      await depsFromEnv(this.env).companies.setStatus({
        id: companyId,
        status: COMPANY_STATUS.failed,
        failureReason: message.slice(0, 500),
        updatedAt: Date.now(),
      })
    } finally {
      ingestLock.finish()
    }
  }
}

async function storeCompany(env: ApiEnv, companyId: string): Promise<StoredCompany> {
  const deps = depsFromEnv(env)
  const row = await deps.companies.get(companyId)
  if (row === undefined) return { status: STORE_STATUS.missing, previousIds: [] }
  const previousIds = (await deps.chunks.listByCompany(companyId)).map((chunk) => chunk.id)
  const parsed = await downloadCompany({
    namespace: env.INGEST,
    company: row,
    email: env.SEC_CONTACT_EMAIL ?? '',
  })
  const outcome = await applyParseResult({
    companies: deps.companies,
    facts: deps.facts,
    chunks: deps.chunks,
    companyId,
    parsed,
    now: Date.now(),
    markReady: false,
  })
  if (outcome === COMPANY_STATUS.failed) return { status: STORE_STATUS.failed, previousIds: [] }
  return { status: STORE_STATUS.stored, previousIds }
}
