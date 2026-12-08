import type { Company } from '../company/company'
import { Skeleton } from '../ui/skeleton'
import { CompanyLinkRow } from './company-link-row'
import { SEARCH_TEXT } from './search.constants'

const READY_SKELETON_COUNT = 3

type ReadyCompanyListProps = {
  companies: Company[]
  isLoading: boolean
  hasFailed: boolean
}

export function ReadyCompanyList({ companies, isLoading, hasFailed }: ReadyCompanyListProps) {
  return (
    <section aria-labelledby="ready-title" className="mt-14">
      <h2 id="ready-title" className="px-1 text-[13px] font-semibold tracking-wide text-mute uppercase">
        {SEARCH_TEXT.READY_TITLE}
      </h2>
      {isLoading ? (
        <div aria-hidden className="mt-3 grid gap-3 sm:grid-cols-2">
          {Array.from(readySkeletonSpec(), (_, position) => (
            <Skeleton key={position} className="h-[70px] rounded-2xl" />
          ))}
        </div>
      ) : null}
      {!isLoading && companies.length > 0 ? (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {companies.map((company) => (
            <li key={company.id}>
              <CompanyLinkRow company={company} />
            </li>
          ))}
        </ul>
      ) : null}
      {!isLoading && companies.length === 0 ? (
        <p className="mt-3 rounded-2xl border border-dashed border-line-strong px-4 py-8 text-center text-sm text-mute">
          {hasFailed ? SEARCH_TEXT.READY_FAILED : SEARCH_TEXT.READY_EMPTY}
        </p>
      ) : null}
    </section>
  )
}

function readySkeletonSpec(): { length: number } {
  return { length: READY_SKELETON_COUNT }
}
