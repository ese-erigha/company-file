import { useId, useState, type FormEvent } from 'react'

import { Button } from '../ui/button'
import { BUTTON_SIZE } from '../ui/button.constants'
import { ADMIN_TEXT } from './admin.constants'

type TokenFormProps = {
  isPending: boolean
  onSubmit(token: string): void
}

export function TokenForm({ isPending, onSubmit }: TokenFormProps) {
  const inputId = useId()
  const [token, setToken] = useState('')

  function submitToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit(token)
  }

  return (
    <form onSubmit={submitToken} className="surface-raised field-shell p-4">
      <label htmlFor={inputId} className="text-[13px] font-medium text-ink-soft">
        {ADMIN_TEXT.TOKEN_LABEL}
      </label>
      <div className="mt-1.5 flex flex-col gap-3 sm:flex-row">
        <input
          id={inputId}
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={token}
          onChange={(event) => setToken(event.target.value)}
          className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3.5 text-[15px] text-ink shadow-card focus:border-accent focus:shadow-focus focus:outline-none"
        />
        <Button type="submit" size={BUTTON_SIZE.LG} isPending={isPending}>
          {ADMIN_TEXT.TOKEN_SUBMIT}
        </Button>
      </div>
    </form>
  )
}
