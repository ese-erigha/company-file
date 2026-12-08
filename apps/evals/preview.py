"""Name the pull request API Worker and keep ingest off that Worker."""

import argparse
from pathlib import Path

SUBDOMAIN = "ese-erigha"
STAGING_WORKER = "company-file-staging-api"


def preview_worker(pull_request: str) -> str:
    return f"company-file-pr-{pull_request}-api"


def preview_origin(pull_request: str) -> str:
    return f"https://{preview_worker(pull_request)}.{SUBDOMAIN}.workers.dev"


def preview_config(text: str, worker: str) -> str:
    staging_name = f"    name: '{STAGING_WORKER}',"
    preview_name = f"    name: '{worker}',"
    if staging_name not in text:
        raise SystemExit("The worker name line was not found.")
    text = text.replace(staging_name, preview_name, 1)
    old_limit = "  worker: 'company-file-staging-api',\n  exportName: 'QuestionLimiter',"
    new_limit = f"  worker: '{worker}',\n  exportName: 'QuestionLimiter',"
    if old_limit not in text:
        raise SystemExit("The limiter binding was not found.")
    text = text.replace(old_limit, new_limit, 1)
    for line in _preview_removals():
        if line not in text:
            raise SystemExit("A preview line was not found.")
        text = text.replace(line, "", 1)
    return text


def _preview_removals() -> tuple[str, ...]:
    return (
        "const ingestContainer = defineContainer(containerOptions)\n",
        "const ingestContainerExport = { storage: 'sqlite' as const, container: ingestContainer }\n",
        "  containers: [ingestContainer],\n",
        "    triggers: [dailyCheck],\n",
        "      CompanyIngest: exports.workflow(companyIngestExport),\n",
        "      IngestQueue: exports.workflow(ingestQueueExport),\n",
        "      INGEST_QUEUE: bindings.workflow(ingestQueueBinding),\n",
        "      IngestContainer: exports.durableObject(ingestContainerExport),\n",
        "      COMPANY_INGEST: bindings.workflow(ingestWorkflowBinding),\n",
        "      INGEST: bindings.durableObject(ingestBinding),\n",
    )


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["origin", "worker", "prepare"])
    parser.add_argument("pull_request")
    parser.add_argument("config_path", nargs="?")
    args = parser.parse_args(argv)
    if args.command == "origin":
        print(preview_origin(args.pull_request))
        return
    if args.command == "worker":
        print(preview_worker(args.pull_request))
        return
    if args.config_path is None:
        raise SystemExit("Pass the config path.")
    path = Path(args.config_path)
    prepared = preview_config(path.read_text(encoding="utf-8"), preview_worker(args.pull_request))
    path.write_text(prepared, encoding="utf-8")


if __name__ == "__main__":
    main()
