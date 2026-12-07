import { TriangleAlert } from 'lucide-react'

import { HomeLink } from '../shell/home-link'
import { SurfaceCard } from '../ui/surface-card'
import { SURFACE_ELEVATION } from '../ui/surface-card.constants'
import { COMPANY_TEXT } from './company.constants'

type CompanyStopProps = { message: string }

/** The stop for a company that is not ready. The question box stays off this card. */
export function CompanyStop({ message }: CompanyStopProps) {
  return (
    <SurfaceCard elevation={SURFACE_ELEVATION.RAISED} className="animate-rise p-6 sm:p-8">
      <div className="grid size-11 place-items-center rounded-xl bg-danger-soft text-danger">
        <TriangleAlert aria-hidden className="size-5" />
      </div>
      <p className="mt-5 text-[15px] leading-relaxed text-ink-soft">{message}</p>
      <div className="mt-6">
        <HomeLink label={COMPANY_TEXT.BACK} />
      </div>
    </SurfaceCard>
  )
}
