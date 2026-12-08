import { COMPANY_STATUS, type CompanyStatus } from '../company/company'
import { cn } from '../ui/cn'

const STATUS_LABEL: Record<CompanyStatus, string> = {
  [COMPANY_STATUS.PENDING]: 'Pending',
  [COMPANY_STATUS.PROCESSING]: 'Processing',
  [COMPANY_STATUS.READY]: 'Ready',
  [COMPANY_STATUS.FAILED]: 'Failed',
}

const STATUS_CLASS: Record<CompanyStatus, string> = {
  [COMPANY_STATUS.PENDING]: 'bg-warning-soft text-warning',
  [COMPANY_STATUS.PROCESSING]: 'bg-accent-soft text-accent-strong',
  [COMPANY_STATUS.READY]: 'bg-success-soft text-success',
  [COMPANY_STATUS.FAILED]: 'bg-danger-soft text-danger',
}

type CompanyStatusPillProps = { status: CompanyStatus }

export function CompanyStatusPill({ status }: CompanyStatusPillProps) {
  return (
    <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', STATUS_CLASS[status])}>
      {STATUS_LABEL[status]}
    </span>
  )
}
