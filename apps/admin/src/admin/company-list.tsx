import type { Company } from '../company/company'
import { ADMIN_TEXT } from './admin.constants'
import { CompanyRow } from './company-row'

type CompanyListProps = {
  companies: Company[]
  retryingId: string | null
  onRetry(companyId: string): void
}

export function CompanyList({ companies, retryingId, onRetry }: CompanyListProps) {
  return (
    <section aria-labelledby="company-list-title" className="mt-10">
      <h2 id="company-list-title" className="px-1 text-[13px] font-semibold tracking-wide text-mute uppercase">
        {ADMIN_TEXT.LIST_TITLE}
      </h2>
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
