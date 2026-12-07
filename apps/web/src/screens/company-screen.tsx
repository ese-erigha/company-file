import { Compass } from 'lucide-react'
import { useParams } from 'react-router-dom'

import { AskPanel } from '../ask/ask-panel'
import { CompanyHeader } from '../company/company-header'
import { companyStopText } from '../company/company-stop-text'
import { CompanyStop } from '../company/company-stop'
import { COMPANY_TEXT } from '../company/company.constants'
import { useCompany } from '../company/use-company'
import { HomeLink } from '../shell/home-link'
import { useDocumentTitle } from '../shell/use-document-title'
import { EmptyState } from '../ui/empty-state'
import { ErrorMessage } from '../ui/error-message'
import { readErrorText } from '../ui/error-text'
import { Skeleton } from '../ui/skeleton'

export function CompanyScreen() {
  const { id } = useParams()
  return <CompanyPage key={id} companyId={id} />
}

function CompanyPage({ companyId }: { companyId: string | undefined }) {
  const state = useCompany(companyId)
  useDocumentTitle(state.company?.commonName ?? '')

  if (state.isLoading) return <Skeleton className="mt-10 h-72 rounded-2xl" />

  if (state.error || state.company === null) {
    return (
      <EmptyState
        className="pt-24 pb-20"
        icon={<Compass aria-hidden className="size-5" />}
        title={COMPANY_TEXT.NOT_FOUND_TITLE}
        description={COMPANY_TEXT.NOT_FOUND_DESCRIPTION}
      >
        {state.error ? <ErrorMessage message={readErrorText(state.error)} className="mb-4 justify-center" /> : null}
        <HomeLink label={COMPANY_TEXT.BACK} />
      </EmptyState>
    )
  }

  const stop = companyStopText(state.company)

  return (
    <div className="pt-10">
      <CompanyHeader company={state.company} />
      {stop === null ? (
        <AskPanel key={state.company.id} companyId={state.company.id} />
      ) : (
        <div className="mt-8">
          <CompanyStop message={stop} />
        </div>
      )}
    </div>
  )
}
