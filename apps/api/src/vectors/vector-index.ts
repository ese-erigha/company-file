export type VectorMatch = { id: string }

export type VectorUpsert = {
  id: string
  values: number[]
  namespace: string
  metadata: { fileType: string; form: string }
}

export type VectorQuery = {
  topK: number
  namespace: string
  filter: { fileType: string }
  returnValues: false
  returnMetadata: 'none'
}

export type VectorIndex = {
  upsert(vectors: VectorUpsert[]): Promise<unknown>
  deleteByIds(ids: string[]): Promise<unknown>
  describe(): Promise<{ processedUpToDatetime?: string | number | null }>
  query(vector: number[], options: VectorQuery): Promise<{ matches?: VectorMatch[] }>
}

// Each arrow calls the binding method. A detached binding method throws in the Worker.
export function vectorIndexFromBinding(binding: VectorIndex): VectorIndex {
  return {
    upsert: (vectors) => binding.upsert(vectors),
    deleteByIds: (ids) => binding.deleteByIds(ids),
    describe: () => binding.describe(),
    query: (vector, options) => binding.query(vector, options),
  }
}

export const idleVectorIndex: VectorIndex = {
  async upsert() {
    return undefined
  },
  async deleteByIds() {
    return undefined
  },
  async describe() {
    return { processedUpToDatetime: new Date().toISOString() }
  },
  async query() {
    return { matches: [] }
  },
}
