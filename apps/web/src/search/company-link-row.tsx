import { ArrowRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import type { Company } from '../company/company'
import { companyPath } from '../shell/navigation.constants'

type CompanyLinkRowProps = {
  company: Company
  detail?: ReactNode
}

export function CompanyLinkRow({ company, detail }: CompanyLinkRowProps) {
  return (
    <Link
      to={companyPath(company.id)}
      className="surface-card group flex items-center gap-3.5 p-3.5 transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-px hover:border-line-strong hover:shadow-raised"
    >
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-semibold text-ink">{company.commonName}</p>
        <p className="mt-1 truncate text-[13px] text-mute">{company.legalName}</p>
        {detail ? <div className="mt-2">{detail}</div> : null}
      </div>
      <ArrowRight
        aria-hidden
        className="mr-1 size-4 shrink-0 text-faint transition-[color,transform] duration-200 group-hover:translate-x-0.5 group-hover:text-ink"
      />
    </Link>
  )
}
