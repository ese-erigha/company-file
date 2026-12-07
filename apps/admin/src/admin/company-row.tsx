import { RefreshCw } from 'lucide-react'

import { COMPANY_STATUS, type Company } from '../company/company'
import { Button } from '../ui/button'
import { BUTTON_SIZE, BUTTON_VARIANT } from '../ui/button.constants'
import { ADMIN_TEXT } from './admin.constants'
import { CompanyStatusPill } from './company-status-pill'

type CompanyRowProps = {
  company: Company
  isRetrying: boolean
  onRetry(companyId: string): void
}

export function CompanyRow({ company, isRetrying, onRetry }: CompanyRowProps) {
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
        {company.status === COMPANY_STATUS.FAILED ? (
          <Button
            variant={BUTTON_VARIANT.SECONDARY}
            size={BUTTON_SIZE.SM}
            isPending={isRetrying}
            onClick={() => onRetry(company.id)}
          >
            {isRetrying ? null : <RefreshCw aria-hidden className="size-3.5" />}
            {ADMIN_TEXT.RETRY}
          </Button>
        ) : null}
      </div>
    </li>
  )
}
