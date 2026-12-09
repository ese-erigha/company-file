const API_BASE = '/api/v1'

export const EVAL_PATH = `${API_BASE}/evals`

export const COMPANY_PATH = {
  LIST: `${API_BASE}/companies`,
  byId: (companyId: string) => `${API_BASE}/companies/${encodeURIComponent(companyId)}`,
  questions: (companyId: string) => `${API_BASE}/companies/${encodeURIComponent(companyId)}/questions`,
} as const
