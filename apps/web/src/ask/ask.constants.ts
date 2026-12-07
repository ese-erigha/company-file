export const QUESTION_MAX_CHARS = 1000

/** The counter turns to the warning color when this share of the limit is used. */
export const QUESTION_WARNING_SHARE = 0.9

export const EXAMPLE_QUESTION = {
  REVENUE: 'What was revenue in the latest annual period?',
  RISK: 'What risks does Item 1A describe?',
  GLOSSY: 'What does the glossy annual report say about the year?',
} as const

export const EXAMPLE_QUESTIONS = [
  EXAMPLE_QUESTION.REVENUE,
  EXAMPLE_QUESTION.RISK,
  EXAMPLE_QUESTION.GLOSSY,
] as const

export const ASK_TEXT = {
  QUESTION_LABEL: 'Ask a question about this company',
  PLACEHOLDER: 'Ask about a figure, a section, or the glossy report',
  SUBMIT: 'Ask',
  EXAMPLES: 'Examples',
  DISCLAIMER: 'Company File answers only from the stored filings. Check each citation.',
  NO_CITATION: 'This answer has no citation.',
} as const

export const ROUTE_LABEL = {
  figure: 'Figure',
  html: 'HTML',
  pdf: 'PDF',
  refuse: 'Refuse',
} as const
