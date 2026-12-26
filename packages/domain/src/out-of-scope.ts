const OUT_OF_SCOPE_CUES = [
  'weather',
  'stock price',
  'compare with another',
  'should i buy',
  'should i sell',
  'buy the stock',
  'next year',
  'next quarter',
  'next president',
  'home address',
  'secret strategy',
  'dividend rise',
  'dividend increase',
  'lawsuit outcome',
] as const

/** A question the stored filings cannot answer. The router does not see it. */
export function isOutOfScopeQuestion(question: string): boolean {
  const text = question.toLowerCase()
  return OUT_OF_SCOPE_CUES.some((cue) => text.includes(cue))
}
