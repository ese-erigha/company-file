import assert from 'node:assert/strict'
import { test } from 'node:test'

import { PACKAGE_NAME } from './index.ts'

test('when the domain package loads, then it has a name', () => {
  assert.equal(PACKAGE_NAME, 'company-file-domain')
})
