import { useCallback, useState } from 'react'

import { COMPANY_STATUS, type Company } from '../company/company'
import { asApiError, type ApiError } from '../services/api/http-client'
import { createCompany, listCompanies, retryCompany } from '../services/api/companies.service'

export type AdminCompaniesState = {
  companies: Company[]
  error: ApiError | null
  isLoading: boolean
  isSaving: boolean
  isStartingPending: boolean
  retryingId: string | null
  hasLoaded: boolean
}

const IDLE: AdminCompaniesState = {
  companies: [],
  error: null,
  isLoading: false,
  isSaving: false,
  isStartingPending: false,
  retryingId: null,
  hasLoaded: false,
}

/** Loads, adds, and retries companies with the token the person typed. */
export function useAdminCompanies() {
  const [state, setState] = useState<AdminCompaniesState>(IDLE)

  async function load(token: string) {
    setState((current) => ({ ...current, isLoading: true, error: null }))
    try {
      const companies = await listCompanies(token)
      setState((current) => ({ ...current, companies, isLoading: false, error: null, hasLoaded: true }))
    } catch (failure) {
      setState((current) => ({
        ...current,
        companies: [],
        isLoading: false,
        error: asApiError(failure),
        hasLoaded: false,
      }))
    }
  }

  async function add(token: string, legalName: string, commonName: string): Promise<boolean> {
    setState((current) => ({ ...current, isSaving: true, error: null }))
    try {
      const companyNames = { legalName, commonName }
      await createCompany(token, companyNames)
      const companies = await listCompanies(token)
      setState((current) => ({ ...current, companies, isSaving: false, error: null, hasLoaded: true }))
      return true
    } catch (failure) {
      setState((current) => ({ ...current, isSaving: false, error: asApiError(failure) }))
      return false
    }
  }

  const refresh = useCallback(async (token: string) => {
    try {
      const companies = await listCompanies(token)
      setState((current) => ({ ...current, companies, error: null, hasLoaded: true }))
    } catch (failure) {
      setState((current) => ({ ...current, error: asApiError(failure) }))
    }
  }, [])

  async function startRemaining(token: string) {
    const remaining = state.companies.filter(
      (company) => company.status === COMPANY_STATUS.PENDING || company.status === COMPANY_STATUS.FAILED,
    )
    if (remaining.length === 0) return
    setState((current) => ({ ...current, isStartingPending: true, error: null }))
    let failure: unknown = null
    for (const company of remaining) {
      try {
        await retryCompany(token, company.id)
      } catch (error) {
        failure = error
      }
    }
    try {
      const companies = await listCompanies(token)
      const nextError = failure === null ? null : asApiError(failure)
      setState((current) => ({
        ...current,
        companies,
        isStartingPending: false,
        error: nextError,
        hasLoaded: true,
      }))
    } catch (error) {
      setState((current) => ({ ...current, isStartingPending: false, error: asApiError(error) }))
    }
  }

  async function retry(token: string, companyId: string) {
    setState((current) => ({ ...current, retryingId: companyId, error: null }))
    try {
      await retryCompany(token, companyId)
      const companies = await listCompanies(token)
      setState((current) => ({ ...current, companies, retryingId: null, error: null }))
    } catch (failure) {
      setState((current) => ({ ...current, retryingId: null, error: asApiError(failure) }))
    }
  }

  return { state, load, add, retry, startRemaining, refresh }
}
