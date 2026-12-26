import type { GoldenQuestion } from '../services/api/evals.service'
import { ExternalLink } from '../ui/external-link'
import { SCORES_TEXT } from './scores.constants'

type QuestionGroup = {
  kind: string
  items: GoldenQuestion[]
}

function groupQuestions(questions: GoldenQuestion[]): QuestionGroup[] {
  const kinds: string[] = []
  const groups = new Map<string, GoldenQuestion[]>()
  for (const question of questions) {
    const items = groups.get(question.kind)
    if (items === undefined) {
      kinds.push(question.kind)
      groups.set(question.kind, [question])
      continue
    }
    items.push(question)
  }
  return kinds.map((kind) => {
    const items = groups.get(kind) ?? []
    return { kind, items }
  })
}

export function QuestionList({ questions, note }: { questions: GoldenQuestion[]; note: string }) {
  const groups = groupQuestions(questions)
  return (
    <details className="mt-8">
      <summary className="cursor-pointer text-[13px] font-semibold tracking-wide text-mute uppercase">
        {SCORES_TEXT.QUESTIONS}
      </summary>
      <p className="mt-2 text-sm text-mute">{note}</p>
      <p className="mt-2 text-sm">
        <ExternalLink
          href={SCORES_TEXT.QUESTION_FILE_URL}
          className="font-medium text-ink underline underline-offset-2"
        >
          {SCORES_TEXT.QUESTION_FILE}
        </ExternalLink>
      </p>
      {groups.map((group) => (
        <section key={group.kind} className="mt-6">
          <h3 className="text-sm font-medium text-ink">{group.kind}</h3>
          <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm text-ink">
            {group.items.map((item) => (
              <li key={item.id}>{item.question}</li>
            ))}
          </ol>
        </section>
      ))}
    </details>
  )
}
