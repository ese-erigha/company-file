import { useEffect, useState } from 'react'

import { asApiError, type ApiError } from '../services/api/http-client'
import { readCompany } from '../services/api/companies.service'
import type { Company } from './company'

export type CompanyState = {
  company: Company | null
  isLoading: boolean
  error: ApiError | null
}

const LOADING: CompanyState = { company: null, isLoading: true, error: null }

/** Loads one company when the company screen opens. */
export function useCompany(companyId: string | undefined): CompanyState {
  const [state, setState] = useState<CompanyState>(LOADING)

  useEffect(() => {
    if (companyId === undefined) return
    const id = companyId
    let isCurrent = true

    async function load() {
      try {
        const company = await readCompany(id)
        const loadedState = { company, isLoading: false, error: null }
        if (isCurrent) setState(loadedState)
      } catch (failure) {
        const failedState = { company: null, isLoading: false, error: asApiError(failure) }
        if (isCurrent) setState(failedState)
      }
    }

    void load()
    return () => {
      isCurrent = false
    }
  }, [companyId])

  return state
}
