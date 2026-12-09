import type { ReactNode } from 'react'

const DIGITS = /^\d+$/

/** Darkens each digit in a gray sentence so a reader can see the counts. */
export function emphasizeNumbers(text: string): ReactNode[] {
  return text.split(/(\d+)/).map((part, index) => {
    if (!DIGITS.test(part)) return part
    return (
      <span key={`${part}-${index}`} className="font-semibold text-ink">
        {part}
      </span>
    )
  })
}
