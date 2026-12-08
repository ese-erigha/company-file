import { useEffect, useState } from 'react'

import { ADMIN_TEXT, COMPANY_POLL_MS } from '../admin/admin.constants'
import { COMPANY_STATUS } from '../company/company'
import { CompanyForm } from '../admin/company-form'
import { CompanyList } from '../admin/company-list'
import { TokenForm } from '../admin/token-form'
import { useAdminCompanies } from '../admin/use-admin-companies'
import { useDocumentTitle } from '../shell/use-document-title'
import { ErrorMessage } from '../ui/error-message'
import { readErrorText } from '../ui/error-text'

export function AdminScreen() {
  const admin = useAdminCompanies()
  const [token, setToken] = useState('')
  useDocumentTitle(ADMIN_TEXT.TITLE)

  const { refresh } = admin
  const isProcessing = admin.state.companies.some((company) => company.status === COMPANY_STATUS.PROCESSING)

  useEffect(() => {
    if (!admin.state.hasLoaded || !isProcessing || token === '') return
    const timer = window.setInterval(() => {
      void refresh(token)
    }, COMPANY_POLL_MS)
    return () => window.clearInterval(timer)
  }, [admin.state.hasLoaded, isProcessing, refresh, token])

  function submitToken(nextToken: string) {
    setToken(nextToken)
    void admin.load(nextToken)
  }

  return (
    <div className="mx-auto max-w-3xl pt-10 pb-24">
      <header className="pb-8">
        <h1 className="text-3xl font-semibold tracking-[-0.03em] text-ink">{ADMIN_TEXT.TITLE}</h1>
        <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-mute">{ADMIN_TEXT.INTRO}</p>
      </header>
      <TokenForm isPending={admin.state.isLoading} onSubmit={submitToken} />
      {admin.state.error ? <ErrorMessage message={readErrorText(admin.state.error)} className="mt-4 px-1" /> : null}
      {admin.state.hasLoaded ? (
        <>
          <CompanyForm
            isPending={admin.state.isSaving}
            onSubmit={(legalName, commonName) => admin.add(token, legalName, commonName)}
          />
          <CompanyList
            companies={admin.state.companies}
            retryingId={admin.state.retryingId}
            isStartingPending={admin.state.isStartingPending}
            onRetry={(companyId) => void admin.retry(token, companyId)}
            onStartPending={() => void admin.startRemaining(token)}
          />
        </>
      ) : null}
    </div>
  )
}
