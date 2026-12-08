export function namesMatch(left: string, right: string): boolean {
  const first = left.trim()
  const second = right.trim()
  if (first === '' || second === '') return false
  if (first.toLowerCase() === second.toLowerCase()) return true
  const shorter = first.length <= second.length ? first : second
  const longer = first.length <= second.length ? second : first
  const pattern = new RegExp(`\\b${escapeRegExp(shorter)}\\b`, 'i')
  return pattern.test(longer)
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
