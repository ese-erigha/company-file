import type { Company } from './company'
import { CompanyStatusPill } from './company-status-pill'

type CompanyHeaderProps = { company: Company }

export function CompanyHeader({ company }: CompanyHeaderProps) {
  return (
    <header className="animate-rise">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-semibold tracking-[-0.03em] text-ink sm:text-4xl">{company.commonName}</h1>
        <CompanyStatusPill status={company.status} />
      </div>
      {company.legalName === company.commonName ? null : (
        <p className="mt-2 text-[15px] text-mute">{company.legalName}</p>
      )}
    </header>
  )
}
