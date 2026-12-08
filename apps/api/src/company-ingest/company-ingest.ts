import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers'
import { COMPANY_STATUS } from 'company-file-domain'

import { depsFromEnv, type ApiEnv } from '../worker-env.ts'
import { upsertCompanyVectors } from '../vectors/upsert-company-vectors.ts'
import { waitForVectors } from '../vectors/wait-for-vectors.ts'
import { applyParseResult } from './apply-parse-result.ts'
import { downloadCompany } from './download-company.ts'
import { INGEST_STEP } from './ingest-steps.ts'

const DOWNLOAD_ATTEMPTS = 120
const DOWNLOAD_RETRY_DELAY = '30 seconds'
const DOWNLOAD_TIMEOUT = '15 minutes'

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
      const downloadStep = {
        retries: { limit: DOWNLOAD_ATTEMPTS, delay: DOWNLOAD_RETRY_DELAY, backoff: 'constant' as const },
        timeout: DOWNLOAD_TIMEOUT,
      }
      const stored = await step.do(INGEST_STEP.downloadAndStore, downloadStep, () => storeCompany(this.env, companyId))
      if (stored.status !== STORE_STATUS.stored) return
      const upsertedAt = await step.do(INGEST_STEP.upsertVectors, () => {
        const deps = depsFromEnv(this.env)
        const vectorInput = {
          chunks: deps.chunks,
          embed: deps.embedder,
          vectors: deps.vectors,
          companyId,
          previousIds: stored.previousIds,
        }
        return upsertCompanyVectors(vectorInput)
      })
      if (upsertedAt !== null) {
        await step.do(INGEST_STEP.waitForVectors, () => waitForVectors(depsFromEnv(this.env).vectors, upsertedAt))
      }
      await step.do(INGEST_STEP.markReady, async () => {
        const readyStatus = {
          id: companyId,
          status: COMPANY_STATUS.ready,
          failureReason: '',
          updatedAt: Date.now(),
        }
        await depsFromEnv(this.env).companies.setStatus(readyStatus)
        return COMPANY_STATUS.ready
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'The download failed.'
      const failedStatus = {
        id: companyId,
        status: COMPANY_STATUS.failed,
        failureReason: message.slice(0, 500),
        updatedAt: Date.now(),
      }
      await depsFromEnv(this.env).companies.setStatus(failedStatus)
    }
  }
}

async function storeCompany(env: ApiEnv, companyId: string): Promise<StoredCompany> {
  const deps = depsFromEnv(env)
  const row = await deps.companies.get(companyId)
  if (row === undefined) return { status: STORE_STATUS.missing, previousIds: [] }
  const previousIds = (await deps.chunks.listByCompany(companyId)).map((chunk) => chunk.id)
  const downloadInput = {
    namespace: env.INGEST,
    company: row,
    email: env.SEC_CONTACT_EMAIL ?? '',
  }
  const parsed = await downloadCompany(downloadInput)
  const parseInput = {
    companies: deps.companies,
    facts: deps.facts,
    chunks: deps.chunks,
    entities: deps.entities,
    companyId,
    parsed,
    now: Date.now(),
    markReady: false,
  }
  const outcome = await applyParseResult(parseInput)
  if (outcome === COMPANY_STATUS.failed) return { status: STORE_STATUS.failed, previousIds: [] }
  return { status: STORE_STATUS.stored, previousIds }
}
