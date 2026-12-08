const CONTAINER_FULL_STATUS = 500
const CONTAINER_FULL_TEXT = 'max_instances'
const CONTAINER_RATE_STATUS = 429

export class ContainerBusyError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ContainerBusyError'
  }
}

export function isContainerFull(status: number, detail: string): boolean {
  return status === CONTAINER_FULL_STATUS && detail.includes(CONTAINER_FULL_TEXT)
}

export function isContainerBusy(status: number, detail: string): boolean {
  return status === CONTAINER_RATE_STATUS || isContainerFull(status, detail)
}
