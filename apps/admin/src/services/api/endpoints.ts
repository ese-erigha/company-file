const API_BASE = '/api/v1/admin'

export const ADMIN_PATH = {
  LIST: `${API_BASE}/companies`,
  retries: (companyId: string) => `${API_BASE}/companies/${encodeURIComponent(companyId)}/retries`,
} as const
