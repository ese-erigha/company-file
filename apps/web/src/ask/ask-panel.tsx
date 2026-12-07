import { CitationPanel } from '../citations/citation-panel'
import { SourcesLayout } from '../citations/sources-layout'
import { ASK_TEXT } from './ask.constants'
import { AnswerCard } from './answer-card'
import { ExampleButtons } from './example-buttons'
import { QuestionForm } from './question-form'
import { useAskQuestion } from './use-ask-question'

type AskPanelProps = { companyId: string }

/** The question box, the three examples, the answer, and the citations. */
export function AskPanel({ companyId }: AskPanelProps) {
  const { state, ask } = useAskQuestion(companyId)
  const showAnswer = state.question !== ''

  return (
    <SourcesLayout
      sources={
        state.isPending || state.answer ? (
          <CitationPanel citations={state.answer?.citations ?? []} isLoading={state.isPending} />
        ) : null
      }
    >
      <div className="space-y-8">
        <QuestionForm
          isPending={state.isPending}
          onSubmit={(question) => void ask(question)}
          examples={<ExampleButtons disabled={state.isPending} onAsk={(question) => void ask(question)} />}
        />
        {showAnswer ? (
          <AnswerCard question={state.question} answer={state.answer} isPending={state.isPending} error={state.error} />
        ) : null}
        <p className="px-1 text-[13px] text-mute">{ASK_TEXT.DISCLAIMER}</p>
      </div>
    </SourcesLayout>
  )
}
