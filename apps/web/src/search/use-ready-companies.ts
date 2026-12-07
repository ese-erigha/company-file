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
        if (isCurrent) setState({ companies, isLoading: false, error: null })
      } catch (failure) {
        if (isCurrent) setState({ companies: [], isLoading: false, error: asApiError(failure) })
      }
    }

    void load()
    return () => {
      isCurrent = false
    }
  }, [])

  return state
}
