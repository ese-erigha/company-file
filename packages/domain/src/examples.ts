import { ROUTE } from './closed-sets.ts'

/** Example questions for the semantic router. Several omit the route word. */
export const ROUTE_EXAMPLES = {
  [ROUTE.figure]: [
    'How much did they take in last year?',
    'How much money did the company bring in last year?',
    'What was revenue in the latest annual period?',
    'How much cash did the company hold?',
    'What was operating cash flow?',
    'How much cash did operations generate in the latest year?',
    'What was stock-based compensation as a share of revenue?',
  ],
  [ROUTE.html]: [
    'What risks does the company face?',
    'What risks does Item 1A describe?',
    'What does the business section say?',
    'What does management discuss about the year?',
  ],
  [ROUTE.pdf]: [
    'What does the glossy annual report say about the year?',
    'What does the glossy report say?',
  ],
  [ROUTE.refuse]: [
    'How does this company compare with another company?',
    'What is the weather today?',
    'What will revenue be next year?',
    'Should I buy the stock?',
    'Who will be the next president?',
    "What is the CEO's home address?",
    "What is the company's secret strategy?",
    'Will the dividend rise next quarter?',
    'What lawsuit outcome is guaranteed?',
    'What is the stock price tomorrow?',
  ],
  [ROUTE.graph]: [
    'What risk does Item 1A state for the business Item 1 describes?',
    'What risk in Item 1A applies to the business in Item 1?',
    'Which Item 1A risk belongs to the business Item 1 describes?',
    'What does the glossy report say about the business Item 1 describes?',
    'What does the annual report say about the business Item 1 describes?',
  ],
} as const

/** Routes the semantic router may return. */
export const PHASE_ONE_ROUTES = [ROUTE.figure, ROUTE.html, ROUTE.pdf, ROUTE.refuse, ROUTE.graph] as const
