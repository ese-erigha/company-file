/** One ingest run at a time. A second start while this flag is set does not start another run. */
export class IngestLock {
  private active = false

  tryStart(): boolean {
    if (this.active) return false
    this.active = true
    return true
  }

  finish(): void {
    this.active = false
  }

  isActive(): boolean {
    return this.active
  }
}

export const ingestLock = new IngestLock()
