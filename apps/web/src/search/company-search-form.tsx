import { ArrowRight, Search } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'

import { Button } from '../ui/button'
import { BUTTON_SIZE } from '../ui/button.constants'
import { ErrorMessage } from '../ui/error-message'
import { readErrorText, type ErrorDetail } from '../ui/error-text'
import { SEARCH_MIN_CHARS } from './search-query'
import { SEARCH_TEXT } from './search.constants'

type CompanySearchFormProps = {
  isPending: boolean
  error: ErrorDetail | null
  onQuery(name: string): void
  onSubmit(name: string): void
}

export function CompanySearchForm({ isPending, error, onQuery, onSubmit }: CompanySearchFormProps) {
  const inputId = useId()
  const [name, setName] = useState('')
  const trimmed = name.trim()

  function changeName(next: string) {
    setName(next)
    onQuery(next)
  }

  function submitName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (trimmed !== '') onSubmit(trimmed)
  }

  return (
    <form onSubmit={submitName} className="animate-rise text-left [animation-delay:80ms]">
      <label htmlFor={inputId} className="mb-2 block px-1 text-[13px] font-medium text-ink-soft">
        {SEARCH_TEXT.LABEL}
      </label>
      <div className="surface-raised field-shell flex h-[60px] items-center gap-3 pr-2 pl-4">
        <Search aria-hidden className="size-5 shrink-0 text-ink-soft" />
        <input
          id={inputId}
          type="text"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={name}
          placeholder={SEARCH_TEXT.PLACEHOLDER}
          aria-invalid={error !== null}
          onChange={(event) => changeName(event.target.value)}
          className="h-full min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-faint"
        />
        <Button type="submit" size={BUTTON_SIZE.LG} isPending={isPending} disabled={trimmed.length < SEARCH_MIN_CHARS} className="max-sm:px-3.5">
          <span className="max-sm:sr-only">{SEARCH_TEXT.SUBMIT}</span>
          {isPending ? null : <ArrowRight aria-hidden className="size-4" />}
        </Button>
      </div>
      {error ? <ErrorMessage message={readErrorText(error)} className="mt-3 px-1" /> : null}
    </form>
  )
}
