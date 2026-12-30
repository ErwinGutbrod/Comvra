# COMVRA

Inventory CRUD app: React + Vite + TypeScript (frontend/), .NET 10 API (backend/), PostgreSQL, Kubernetes (deploy/). Local first; AWS is the final stage.

- Jira: erwingutbrod.atlassian.net, project CVRA
- Confluence: space "COMVRA", key "Convra"
- Workflow: docs/workflow.md. Run it with `/deliver-story CVRA-<n>`
- Branches: `main` is the latest release; `develop` is where finished stories are integrated. Before creating a branch, commit or PR, read the rules in [Conventions](docs/workflow.md#conventions).
- Never commit secrets. Never push to main or develop, or merge a PR; the human merges.

## Definition of done
Acceptance criteria verified, tests passing, review clean, PR merged into develop by the human, and Confluence updated (or marked "not needed" with a reason).
