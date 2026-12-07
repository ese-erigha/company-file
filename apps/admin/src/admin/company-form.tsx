import { useState, type FormEvent } from 'react'

import { Button } from '../ui/button'
import { TextInput } from '../ui/text-input'
import { ADMIN_TEXT } from './admin.constants'

type CompanyFormProps = {
  isPending: boolean
  onSubmit(legalName: string, commonName: string): Promise<boolean>
}

export function CompanyForm({ isPending, onSubmit }: CompanyFormProps) {
  const [legalName, setLegalName] = useState('')
  const [commonName, setCommonName] = useState('')
  const canSubmit = legalName.trim() !== '' && commonName.trim() !== ''

  async function submitCompany(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSubmit) return
    const saved = await onSubmit(legalName.trim(), commonName.trim())
    if (!saved) return
    setLegalName('')
    setCommonName('')
  }

  return (
    <form onSubmit={(event) => void submitCompany(event)} className="surface-raised mt-8 space-y-4 p-5">
      <h2 className="text-lg font-semibold tracking-tight text-ink">{ADMIN_TEXT.ADD_TITLE}</h2>
      <TextInput
        label={ADMIN_TEXT.LEGAL_NAME}
        value={legalName}
        autoComplete="off"
        onChange={(event) => setLegalName(event.target.value)}
      />
      <TextInput
        label={ADMIN_TEXT.COMMON_NAME}
        value={commonName}
        autoComplete="off"
        onChange={(event) => setCommonName(event.target.value)}
      />
      <Button type="submit" disabled={!canSubmit} isPending={isPending}>
        {ADMIN_TEXT.ADD}
      </Button>
    </form>
  )
}
