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
