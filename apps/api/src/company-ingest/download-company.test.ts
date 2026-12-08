import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { isContainerBusy, isContainerFull } from './container-capacity.ts'

describe('container capacity', () => {
  it('when the container reports max instances, then the start waits for a free slot', () => {
    const detail = 'Failed to start container: Maximum number of running container instances exceeded. Try configuring a higher value for max_instances'
    assert.equal(isContainerFull(500, detail), true)
  })

  it('when the container returns another error, then the company can fail', () => {
    assert.equal(isContainerFull(500, 'The annual report PDF is missing.'), false)
  })

  it('when the container returns too many requests, then the start waits', () => {
    assert.equal(isContainerBusy(429, 'You are requesting too many containers per second'), true)
  })
})
