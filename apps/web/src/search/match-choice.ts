/** One match opens the company page. Any other count stays on the home screen. */
export function opensCompanyPage(matchCount: number): boolean {
  return matchCount === 1
}
