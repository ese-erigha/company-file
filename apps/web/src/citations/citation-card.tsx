import { ArrowUpRight } from 'lucide-react'

import { FILE_TYPE, type Citation } from '../company/company'
import { ExternalLink } from '../ui/external-link'
import { CITATION_TEXT, FACT_KIND_LABEL, FILE_TYPE_LABEL } from './citations.constants'

type CitationCardProps = { citation: Citation }

export function CitationCard({ citation }: CitationCardProps) {
  const location = citation.fileType === FILE_TYPE.PDF ? `Page ${citation.location}` : citation.location

  return (
    <li className="surface-card p-3.5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold text-ink">
            {FILE_TYPE_LABEL[citation.fileType]}
            <span className="mx-1.5 font-normal text-line-strong">·</span>
            {citation.form}
          </p>
          <p className="mt-1 text-xs text-mute">
            {CITATION_TEXT.FILED} {citation.filingDate}
            <span className="mx-1.5 text-line-strong">·</span>
            {CITATION_TEXT.LOCATION} {location}
          </p>
        </div>
        {citation.archiveUrl ? (
          <ExternalLink
            href={citation.archiveUrl}
            aria-label={CITATION_TEXT.OPEN_FILING}
            title={CITATION_TEXT.OPEN_FILING}
            className="-mt-0.5 -mr-1 grid size-7 shrink-0 place-items-center rounded-lg text-faint transition-colors hover:bg-sunken hover:text-ink"
          >
            <ArrowUpRight aria-hidden className="size-4" />
          </ExternalLink>
        ) : null}
      </div>
      <blockquote className="mt-3 border-l-2 border-accent-line pl-3 text-sm leading-relaxed text-ink-soft">
        {citation.quote}
      </blockquote>
      {citation.kind ? <FigureFields citation={citation} /> : null}
    </li>
  )
}

function FigureFields({ citation }: CitationCardProps) {
  return (
    <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
      <FigureField label={CITATION_TEXT.VALUE} value={figureValue(citation)} />
      <FigureField label={CITATION_TEXT.PERIOD} value={citation.period} />
      <FigureField label={CITATION_TEXT.TAG} value={citation.tag} />
      <FigureField label={CITATION_TEXT.KIND} value={citation.kind ? FACT_KIND_LABEL[citation.kind] : undefined} />
    </dl>
  )
}

function figureValue(citation: Citation): string | undefined {
  if (citation.value === undefined) return undefined
  if (citation.unit === undefined) return citation.value
  return `${citation.value} ${citation.unit}`
}

function FigureField({ label, value }: { label: string; value: string | undefined }) {
  if (value === undefined) return null
  return (
    <div className="min-w-0">
      <dt className="text-mute">{label}</dt>
      <dd className="mt-0.5 font-medium break-all text-ink">{value}</dd>
    </div>
  )
}
