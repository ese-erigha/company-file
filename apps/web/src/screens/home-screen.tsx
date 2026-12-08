import { useNavigate } from 'react-router-dom'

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
  useDocumentTitle(SHELL_TEXT.TAGLINE)

  async function searchByName(name: string) {
    const companies = await search.submit(name)
    if (companies === null || !opensCompanyPage(companies.length)) return
    const company = companies[0]
    if (company) navigate(companyPath(company.id))
  }

  return (
    <div className="mx-auto max-w-3xl pb-24">
      <HomeHero />
      <CompanySearchForm
        isPending={search.isPending}
        error={search.error}
        onQuery={search.query}
        onSubmit={searchByName}
      />
      <SearchMatchList companies={search.matches} />
      <ReadyCompanyList companies={ready.companies} isLoading={ready.isLoading} hasFailed={ready.error !== null} />
    </div>
  )
}
