import { COMPANY_STATUS, type Company } from '../company/company'
import { Button } from '../ui/button'
import { BUTTON_SIZE, BUTTON_VARIANT } from '../ui/button.constants'
import { ADMIN_TEXT } from './admin.constants'
import { CompanyRow } from './company-row'

type CompanyListProps = {
  companies: Company[]
  retryingId: string | null
  isStartingPending: boolean
  onRetry(companyId: string): void
  onStartPending(): void
}

export function CompanyList({ companies, retryingId, isStartingPending, onRetry, onStartPending }: CompanyListProps) {
  const remainingCount = companies.filter(
    (company) => company.status === COMPANY_STATUS.PENDING || company.status === COMPANY_STATUS.FAILED,
  ).length

  return (
    <section aria-labelledby="company-list-title" className="mt-10">
      <div className="flex items-center justify-between gap-3 px-1">
        <h2 id="company-list-title" className="text-[13px] font-semibold tracking-wide text-mute uppercase">
          {ADMIN_TEXT.LIST_TITLE}
        </h2>
        <Button
          variant={BUTTON_VARIANT.SECONDARY}
          size={BUTTON_SIZE.SM}
          isPending={isStartingPending}
          disabled={remainingCount === 0}
          onClick={onStartPending}
        >
          {ADMIN_TEXT.START_REMAINING}
        </Button>
      </div>
      {companies.length === 0 ? (
        <p className="mt-3 rounded-2xl border border-dashed border-line-strong px-4 py-8 text-center text-sm text-mute">
          {ADMIN_TEXT.EMPTY}
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {companies.map((company) => (
            <CompanyRow
              key={company.id}
              company={company}
              isRetrying={retryingId === company.id}
              onRetry={onRetry}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
