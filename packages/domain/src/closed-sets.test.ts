import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  COMPANY_STATUS,
  ERROR_CODE,
  FACT_KIND,
  FIGURE,
  FILE_TYPE,
  FORM,
  isCompanyStatus,
  isErrorCode,
  isFactKind,
  isFigure,
  isFileType,
  isForm,
  isRoute,
  ROUTE,
} from './closed-sets.ts'

test('when a value is a member of a closed set, then the guard accepts it', () => {
  assert.equal(isFileType(FILE_TYPE.html), true)
  assert.equal(isForm(FORM.tenK), true)
  assert.equal(isCompanyStatus(COMPANY_STATUS.pending), true)
  assert.equal(isRoute(ROUTE.figure), true)
  assert.equal(isRoute(ROUTE.graph), true)
  assert.equal(isFactKind(FACT_KIND.annual), true)
  assert.equal(isFigure(FIGURE.operatingCashFlow), true)
  assert.equal(isErrorCode(ERROR_CODE.notFound), true)
})

test('when a raw string is not a member of a closed set, then the guard rejects it', () => {
  assert.equal(isFileType('docx'), false)
  assert.equal(isForm('8-K'), false)
  assert.equal(isCompanyStatus('queued'), false)
  assert.equal(isRoute('search'), false)
  assert.equal(isFactKind('monthly'), false)
  assert.equal(isFigure('profit'), false)
  assert.equal(isErrorCode('nope'), false)
})
