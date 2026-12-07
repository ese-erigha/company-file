import type { Answer } from '../company/company'
import { ErrorMessage } from '../ui/error-message'
import { readErrorText, type ErrorDetail } from '../ui/error-text'
import { Skeleton } from '../ui/skeleton'
import { SurfaceCard } from '../ui/surface-card'
import { ROUTE_LABEL } from './ask.constants'

const ANSWER_SKELETON_WIDTHS = ['w-11/12', 'w-full', 'w-4/5'] as const

type AnswerCardProps = {
  question: string
  answer: Answer | null
  isPending: boolean
  error: ErrorDetail | null
}

/** The question and its sentence. Citations sit in the sources column. */
export function AnswerCard({ question, answer, isPending, error }: AnswerCardProps) {
  return (
    <section className="animate-rise">
      <h2 className="px-1 text-2xl leading-snug font-semibold tracking-[-0.02em] text-balance text-ink">{question}</h2>
      <SurfaceCard className="mt-5 p-5 sm:p-7">
        <div aria-live="polite" aria-busy={isPending}>
          {isPending ? (
            <div aria-hidden className="space-y-3 py-1">
              {ANSWER_SKELETON_WIDTHS.map((width) => (
                <Skeleton key={width} className={`h-4 ${width}`} />
              ))}
            </div>
          ) : null}
          {answer ? (
            <div>
              <p className="text-[13px] font-medium tracking-wide text-mute uppercase">{ROUTE_LABEL[answer.route]}</p>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-soft">{answer.answer}</p>
            </div>
          ) : null}
        </div>
        {error ? <ErrorMessage message={readErrorText(error)} className="mt-5" /> : null}
      </SurfaceCard>
    </section>
  )
}
