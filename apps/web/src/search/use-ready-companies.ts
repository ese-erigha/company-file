import { useEffect, useState } from 'react'

import type { Company } from '../company/company'
import { asApiError, type ApiError } from '../services/api/http-client'
import { listReadyCompanies } from '../services/api/companies.service'

export type ReadyCompaniesState = {
  companies: Company[]
  isLoading: boolean
  error: ApiError | null
}

const LOADING: ReadyCompaniesState = { companies: [], isLoading: true, error: null }

/** Loads the ready companies one time, when the home screen opens. */
export function useReadyCompanies(): ReadyCompaniesState {
  const [state, setState] = useState<ReadyCompaniesState>(LOADING)

  useEffect(() => {
    let isCurrent = true

    async function load() {
      try {
        const companies = await listReadyCompanies()
        const loadedState = { companies, isLoading: false, error: null }
        if (isCurrent) setState(loadedState)
      } catch (failure) {
        const failedState = { companies: [], isLoading: false, error: asApiError(failure) }
        if (isCurrent) setState(failedState)
      }
    }

    void load()
    return () => {
      isCurrent = false
    }
  }, [])

  return state
}
