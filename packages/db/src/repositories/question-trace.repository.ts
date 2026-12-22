import type { CompanyFileDatabase } from '../create-database.ts'
import { questionTrace, type NewQuestionTraceRecord } from '../schema/question-trace.ts'

export class QuestionTraceRepository {
  private readonly database: CompanyFileDatabase

  constructor(database: CompanyFileDatabase) {
    this.database = database
  }

  async insert(row: NewQuestionTraceRecord): Promise<void> {
    await this.database.insert(questionTrace).values(row)
  }
}
