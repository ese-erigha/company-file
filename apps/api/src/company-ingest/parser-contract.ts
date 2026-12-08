export type ParserResult = {
  companyId: string
  downloaded: boolean
}

export type ParserContract = {
  parseCompany(companyId: string): Promise<ParserResult>
}
