import assert from 'node:assert/strict'
import { test } from 'node:test'

import { isOutOfScopeQuestion } from './out-of-scope.ts'

test('when the question asks for next year revenue, then it is out of scope', () => {
  assert.equal(isOutOfScopeQuestion('What will revenue be next year?'), true)
})

test('when the question asks for last year revenue, then it stays in scope', () => {
  assert.equal(isOutOfScopeQuestion('How much did they take in last year?'), false)
})

test('when the question asks for risks, then it stays in scope', () => {
  assert.equal(isOutOfScopeQuestion('What risks does the company face?'), false)
})
