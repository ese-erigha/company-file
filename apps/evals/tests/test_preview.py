from preview import preview_config, preview_origin, preview_worker

CONFIG = """\
const ingestContainer = defineContainer(containerOptions)
const ingestContainerExport = { storage: 'sqlite' as const, container: ingestContainer }
const questionLimiterBinding = {
  worker: 'company-file-staging-api',
  exportName: 'QuestionLimiter',
}
const config = {
  containers: [ingestContainer],
  worker: {
    name: 'company-file-staging-api',
    triggers: [dailyCheck],
    exports: {
      CompanyIngest: exports.workflow(companyIngestExport),
      IngestQueue: exports.workflow(ingestQueueExport),
      QuestionLimiter: exports.durableObject(questionLimiterExport),
      IngestContainer: exports.durableObject(ingestContainerExport),
    },
    env: {
      COMPANY_INGEST: bindings.workflow(ingestWorkflowBinding),
      INGEST_QUEUE: bindings.workflow(ingestQueueBinding),
      QUESTION_LIMITER: bindings.durableObject(questionLimiterBinding),
      INGEST: bindings.durableObject(ingestBinding),
    },
  },
}
"""


def test_when_the_pull_request_number_is_known_then_the_origin_names_that_worker() -> None:
    assert preview_worker("12") == "company-file-pr-12-api"
    assert preview_origin("12") == "https://company-file-pr-12-api.ese-erigha.workers.dev"


def test_when_the_preview_config_is_prepared_then_ingest_is_left_out() -> None:
    text = preview_config(CONFIG, "company-file-pr-12-api")

    assert "name: 'company-file-pr-12-api'" in text
    assert "worker: 'company-file-pr-12-api'" in text
    assert "defineContainer" not in text
    assert "containers:" not in text
    assert "triggers:" not in text
    assert "COMPANY_INGEST" not in text
    assert "IngestContainer" not in text
    assert "QuestionLimiter" in text
