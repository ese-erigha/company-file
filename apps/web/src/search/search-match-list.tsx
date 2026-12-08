import type { Company } from '../company/company'
import { CompanyStatusPill } from '../company/company-status-pill'
import { CompanyLinkRow } from './company-link-row'
import { SEARCH_TEXT } from './search.constants'

type SearchMatchListProps = { companies: Company[] }

/** The companies that match the text in the search box. */
export function SearchMatchList({ companies }: SearchMatchListProps) {
  if (companies.length === 0) return null
  const title = companies.length === 1 ? SEARCH_TEXT.MATCH_ONE_TITLE : SEARCH_TEXT.MATCH_TITLE

  return (
    <section aria-labelledby="match-title" className="mt-8">
      <h2 id="match-title" className="px-1 text-[13px] font-semibold tracking-wide text-mute uppercase">
        {title}
      </h2>
      {companies.length > 1 ? <p className="mt-2 px-1 text-sm text-mute">{SEARCH_TEXT.MATCH_HINT}</p> : null}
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
