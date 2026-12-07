import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import type { Company } from '../company/company'
import { companyPath } from '../shell/navigation.constants'
import { SHELL_TEXT } from '../shell/shell.constants'
import { useDocumentTitle } from '../shell/use-document-title'
import { CompanySearchForm } from '../search/company-search-form'
import { HomeHero } from '../search/home-hero'
import { opensCompanyPage } from '../search/match-choice'
import { ReadyCompanyList } from '../search/ready-company-list'
import { SearchMatchList } from '../search/search-match-list'
import { useCompanySearch } from '../search/use-company-search'
import { useReadyCompanies } from '../search/use-ready-companies'

export function HomeScreen() {
  const navigate = useNavigate()
  const ready = useReadyCompanies()
  const search = useCompanySearch()
  const [matches, setMatches] = useState<Company[]>([])
  useDocumentTitle(SHELL_TEXT.TAGLINE)

  async function searchByName(name: string) {
    setMatches([])
    const companies = await search.submit(name)
    if (companies === null) return
    if (opensCompanyPage(companies.length)) {
      const company = companies[0]
      if (company) navigate(companyPath(company.id))
      return
    }
    setMatches(companies)
  }

  return (
    <div className="mx-auto max-w-3xl pb-24">
      <HomeHero />
      <CompanySearchForm isPending={search.isPending} error={search.error} onSubmit={searchByName} />
      <SearchMatchList companies={matches} />
      <ReadyCompanyList companies={ready.companies} isLoading={ready.isLoading} hasFailed={ready.error !== null} />
    </div>
  )
}
