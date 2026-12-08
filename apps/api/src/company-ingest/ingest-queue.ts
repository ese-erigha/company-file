import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers'
import { COMPANY_STATUS } from 'company-file-domain'

import { depsFromEnv, type ApiEnv } from '../worker-env.ts'
import { companiesForNextSlot, queueIsDone } from './ingest-slots.ts'

const SLOT_WAIT = '30 seconds'
const QUEUE_CHECK_LIMIT = 800

export type IngestQueueParams = {
  companyIds: string[]
}

export class IngestQueue extends WorkflowEntrypoint<ApiEnv, IngestQueueParams> {
  async run(event: WorkflowEvent<IngestQueueParams>, step: WorkflowStep): Promise<void> {
    const companyIds = event.payload.companyIds
    const startedIds: string[] = []
    let check = 0
    while (check < QUEUE_CHECK_LIMIT) {
      const snapshot = await step.do(`read ${check}`, () => readStatuses(this.env, companyIds))
      const started = new Set(startedIds)
      const statusById = new Map(snapshot)
      if (queueIsDone(companyIds, statusById, started)) return
      const next = companiesForNextSlot(companyIds, statusById, started)
      if (next.length === 0) {
        await step.sleep(`wait ${check}`, SLOT_WAIT)
      } else {
        await step.do(`start ${check}`, () => startCompanies(this.env, next))
        startedIds.push(...next)
      }
      check += 1
    }
  }
}

async function readStatuses(env: ApiEnv, companyIds: string[]): Promise<[string, string][]> {
  const companies = depsFromEnv(env).companies
  const pairs: [string, string][] = []
  for (const id of companyIds) {
    const row = await companies.get(id)
    const status = row === undefined ? COMPANY_STATUS.failed : row.status
    pairs.push([id, status])
  }
  return pairs
}

async function startCompanies(env: ApiEnv, companyIds: string[]): Promise<void> {
  const companies = depsFromEnv(env).companies
  for (const companyId of companyIds) {
    const workflowInput = { params: { companyId } }
    await env.COMPANY_INGEST.create(workflowInput)
    const processingStatus = {
      id: companyId,
      status: COMPANY_STATUS.processing,
      failureReason: '',
      updatedAt: Date.now(),
    }
    await companies.setStatus(processingStatus)
  }
}
