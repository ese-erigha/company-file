import { getContainer } from '@cloudflare/containers'
import type { CompanyRecord } from 'db'

import { ContainerBusyError, isContainerBusy } from './container-capacity.ts'
import { emptyParse, type ParseBody } from './parse-body.ts'

type ContainerClient = {
  fetch(request: Request): Promise<Response>
  destroy(): Promise<void>
}

export async function downloadCompany(input: {
  namespace: Parameters<typeof getContainer>[0]
  company: CompanyRecord
  email: string
}): Promise<ParseBody> {
  if (input.email.trim() === '') return emptyParse('SEC_CONTACT_EMAIL is required.')
  const container = containerFor(input.namespace, input.company.id)
  const payload = {
    companyId: input.company.id,
    legalName: input.company.legalName,
    commonName: input.company.commonName,
    cik: input.company.cik,
    email: input.email,
  }
  const body = JSON.stringify(payload)
  const init = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
  }
  try {
    const response = await container.fetch(new Request('http://ingest/parse', init))
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 200)
      const reason = detail === '' ? `The ingest container returned ${response.status}.` : `The ingest container returned ${response.status}. ${detail}`
      if (isContainerBusy(response.status, detail)) throw new ContainerBusyError(reason)
      return emptyParse(reason)
    }
    return (await response.json()) as ParseBody
  } finally {
    await container.destroy().catch(() => undefined)
  }
}

function containerFor(namespace: Parameters<typeof getContainer>[0], companyId: string): ContainerClient {
  return getContainer(namespace, companyId)
}
