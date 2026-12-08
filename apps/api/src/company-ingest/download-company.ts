import { getContainer } from '@cloudflare/containers'
import type { CompanyRecord } from 'db'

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
  try {
    const response = await container.fetch(
      new Request('http://ingest/parse', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          companyId: input.company.id,
          legalName: input.company.legalName,
          commonName: input.company.commonName,
          email: input.email,
        }),
      }),
    )
    if (!response.ok) return emptyParse('The ingest container returned an error.')
    return (await response.json()) as ParseBody
  } finally {
    await container.destroy().catch(() => undefined)
  }
}

function containerFor(namespace: Parameters<typeof getContainer>[0], companyId: string): ContainerClient {
  return getContainer(namespace, companyId)
}
