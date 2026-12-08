import { Play, RefreshCw } from 'lucide-react'

import { COMPANY_STATUS, type Company, type CompanyStatus } from '../company/company'
import { Button } from '../ui/button'
import { BUTTON_SIZE, BUTTON_VARIANT } from '../ui/button.constants'
import { ADMIN_TEXT } from './admin.constants'
import { CompanyStatusPill } from './company-status-pill'

function rowAction(status: CompanyStatus): string | null {
  if (status === COMPANY_STATUS.PENDING) return ADMIN_TEXT.START
  if (status === COMPANY_STATUS.FAILED) return ADMIN_TEXT.RETRY
  return null
}

function RowActionIcon({ status }: { status: CompanyStatus }) {
  const className = 'size-3.5'
  if (status === COMPANY_STATUS.PENDING) return <Play aria-hidden className={className} />
  return <RefreshCw aria-hidden className={className} />
}

type CompanyRowProps = {
  company: Company
  isRetrying: boolean
  onRetry(companyId: string): void
}

export function CompanyRow({ company, isRetrying, onRetry }: CompanyRowProps) {
  const action = rowAction(company.status)
  return (
    <li className="surface-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-ink">{company.legalName}</p>
        <p className="mt-1 truncate text-[13px] text-mute">{company.commonName}</p>
        {company.failureReason ? (
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">
            <span className="font-medium text-ink">{ADMIN_TEXT.REASON}: </span>
            {company.failureReason}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <CompanyStatusPill status={company.status} />
        {action === null ? null : (
          <Button
            variant={BUTTON_VARIANT.SECONDARY}
            size={BUTTON_SIZE.SM}
            isPending={isRetrying}
            onClick={() => onRetry(company.id)}
          >
            {isRetrying ? null : <RowActionIcon status={company.status} />}
            {action}
          </Button>
        )}
      </div>
    </li>
  )
}
