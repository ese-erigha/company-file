import { useEffect, useRef, useState } from 'react'

import type { Company } from '../company/company'
import { asApiError, type ApiError } from '../services/api/http-client'
import { findCompaniesByName } from '../services/api/companies.service'
import { SEARCH_WAIT_MS, searchQuery } from './search-query.ts'

/** Searches by name. A 404 stays here as an error, and the screen does not navigate. */
export function useCompanySearch() {
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [matches, setMatches] = useState<Company[]>([])
  const requestId = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    return () => {
      if (timer.current !== undefined) clearTimeout(timer.current)
    }
  }, [])

  function query(name: string) {
    if (timer.current !== undefined) clearTimeout(timer.current)
    const lookup = searchQuery(name)
    const id = requestId.current + 1
    requestId.current = id
    if (lookup === null) {
      setMatches([])
      setError(null)
      setIsPending(false)
      return
    }
    setIsPending(true)
    timer.current = setTimeout(() => {
      void load(lookup, id)
    }, SEARCH_WAIT_MS)
  }

  async function submit(name: string): Promise<Company[] | null> {
    if (timer.current !== undefined) clearTimeout(timer.current)
    const lookup = searchQuery(name)
    const id = requestId.current + 1
    requestId.current = id
    if (lookup === null) {
      setMatches([])
      setError(null)
      setIsPending(false)
      return []
    }
    setIsPending(true)
    setError(null)
    return load(lookup, id)
  }

  async function load(name: string, id: number): Promise<Company[] | null> {
    try {
      const companies = await findCompaniesByName(name)
      if (id !== requestId.current) return null
      setMatches(companies)
      setError(null)
      return companies
    } catch (failure) {
      if (id !== requestId.current) return null
      setMatches([])
      setError(asApiError(failure))
      return null
    } finally {
      if (id === requestId.current) setIsPending(false)
    }
  }

  return { query, submit, matches, isPending, error }
}
