import type { Company } from '../company/company'
import { CompanyStatusPill } from '../company/company-status-pill'
import { CompanyLinkRow } from './company-link-row'
import { SEARCH_TEXT } from './search.constants'

type SearchMatchListProps = { companies: Company[] }

/** The choice that stays on the home screen when a search matches more than one company. */
export function SearchMatchList({ companies }: SearchMatchListProps) {
  if (companies.length < 2) return null

  return (
    <section aria-labelledby="match-title" className="mt-8">
      <h2 id="match-title" className="px-1 text-[13px] font-semibold tracking-wide text-mute uppercase">
        {SEARCH_TEXT.MATCH_TITLE}
      </h2>
      <p className="mt-2 px-1 text-sm text-mute">{SEARCH_TEXT.MATCH_HINT}</p>
      <ul className="mt-3 grid gap-3">
        {companies.map((company) => (
          <li key={company.id}>
            <CompanyLinkRow company={company} detail={<CompanyStatusPill status={company.status} />} />
          </li>
        ))}
      </ul>
    </section>
  )
}
