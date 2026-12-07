import { useState } from 'react'

import type { Company } from '../company/company'
import { asApiError, type ApiError } from '../services/api/http-client'
import { findCompaniesByName } from '../services/api/companies.service'

/** Searches by name. A 404 stays here as an error, and the screen does not navigate. */
export function useCompanySearch() {
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)

  async function submit(name: string): Promise<Company[] | null> {
    setIsPending(true)
    setError(null)
    try {
      return await findCompaniesByName(name)
    } catch (failure) {
      setError(asApiError(failure))
      return null
    } finally {
      setIsPending(false)
    }
  }

  return { submit, isPending, error }
}
