import type { Citation } from '../company/company'
import { Skeleton } from '../ui/skeleton'
import { CitationCard } from './citation-card'
import { CITATION_TEXT } from './citations.constants'

const CITATION_SKELETON_COUNT = 2

type CitationPanelProps = {
  citations: Citation[]
  isLoading: boolean
}

/** The citations of one answer. At the `lg` width the panel stays in view while the answer scrolls. */
export function CitationPanel({ citations, isLoading }: CitationPanelProps) {
  const hasCitations = citations.length > 0

  return (
    <aside
      aria-labelledby="citations-title"
      className="thin-scrollbar min-w-0 lg:sticky lg:top-[4.5rem] lg:-mr-2 lg:max-h-[calc(100dvh-5.5rem)] lg:overflow-y-auto lg:pr-2 lg:pb-4"
    >
      <h2
        id="citations-title"
        className="flex items-center gap-2 px-1 pb-3 text-[13px] font-semibold tracking-wide text-mute uppercase lg:sticky lg:top-0 lg:z-10 lg:bg-canvas/85 lg:backdrop-blur-sm"
      >
        {CITATION_TEXT.TITLE}
        {hasCitations ? (
          <span className="rounded-full bg-ink/6 px-1.5 py-px font-mono text-[11px] text-ink-soft">{citations.length}</span>
        ) : null}
      </h2>
      {isLoading ? (
        <div aria-hidden className="space-y-3">
          {Array.from(citationSkeletonSpec(), (_, position) => (
            <Skeleton key={position} className="h-32 rounded-2xl" />
          ))}
        </div>
      ) : null}
      {!isLoading && hasCitations ? (
        <ol className="animate-rise space-y-3">
          {citations.map((citation, index) => (
            <CitationCard key={`${citation.fileType}-${citation.location}-${index}`} citation={citation} />
          ))}
        </ol>
      ) : null}
      {!isLoading && !hasCitations ? (
        <p className="rounded-2xl border border-dashed border-line-strong px-4 py-8 text-center text-sm text-mute">
          {CITATION_TEXT.EMPTY}
        </p>
      ) : null}
    </aside>
  )
}

function citationSkeletonSpec(): { length: number } {
  return { length: CITATION_SKELETON_COUNT }
}
