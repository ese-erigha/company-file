export type ParserResult = {
  companyId: string
  downloaded: boolean
}

export type ParserContract = {
  parseCompany(companyId: string): Promise<ParserResult>
}

/** The worker step calls this contract. This body does not download a filing. */
export const parserWithoutDownload: ParserContract = {
  async parseCompany(companyId: string) {
    return { companyId, downloaded: false }
  },
}
