import { ArrowUp } from 'lucide-react'
import { useId, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'

import { Button } from '../ui/button'
import { cn } from '../ui/cn'
import { ASK_TEXT, QUESTION_MAX_CHARS, QUESTION_WARNING_SHARE } from './ask.constants'

type QuestionFormProps = {
  isPending: boolean
  onSubmit(question: string): void
  examples: ReactNode
}

export function QuestionForm({ isPending, onSubmit, examples }: QuestionFormProps) {
  const inputId = useId()
  const [question, setQuestion] = useState('')
  const trimmed = question.trim()
  const isNearLimit = question.length >= QUESTION_MAX_CHARS * QUESTION_WARNING_SHARE
  const isOverLimit = question.length > QUESTION_MAX_CHARS

  function submitQuestion() {
    if (trimmed === '') return
    onSubmit(question)
  }

  function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    submitQuestion()
  }

  function submitOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    submitQuestion()
  }

  return (
    <form onSubmit={submitForm} className="surface-raised field-shell p-2">
      <div className="px-1 pt-1 pb-2">{examples}</div>
      <label htmlFor={inputId} className="sr-only">
        {ASK_TEXT.QUESTION_LABEL}
      </label>
      <textarea
        id={inputId}
        rows={2}
        value={question}
        placeholder={ASK_TEXT.PLACEHOLDER}
        onChange={(event) => setQuestion(event.target.value)}
        onKeyDown={submitOnEnter}
        className="thin-scrollbar field-sizing-content max-h-52 min-h-14 w-full resize-none bg-transparent px-3 pt-2.5 text-base leading-relaxed text-ink placeholder:text-faint"
      />
      <div className="flex items-center justify-end gap-3 pt-1">
        <span
          className={cn('font-mono text-xs tabular-nums', isOverLimit || isNearLimit ? 'text-warning' : 'text-mute')}
          aria-hidden={!isNearLimit && !isOverLimit}
        >
          {question.length} / {QUESTION_MAX_CHARS}
        </span>
        <Button type="submit" disabled={trimmed === ''} isPending={isPending}>
          {ASK_TEXT.SUBMIT}
          {isPending ? null : <ArrowUp aria-hidden className="size-4" />}
        </Button>
      </div>
    </form>
  )
}
