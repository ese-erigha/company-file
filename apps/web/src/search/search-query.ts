export const SEARCH_MIN_CHARS = 3
export const SEARCH_WAIT_MS = 300

/** Returns the name to look up. Fewer than 3 characters waits for more typing. */
export function searchQuery(name: string): string | null {
  const trimmed = name.trim()
  if (trimmed.length < SEARCH_MIN_CHARS) return null
  return trimmed
}
