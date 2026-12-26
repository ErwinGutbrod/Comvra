# Convra

Inventory CRUD app: React + Vite + TypeScript (frontend/), .NET 10 API (backend/), PostgreSQL, Kubernetes (deploy/). Local first; AWS is the final stage.

- Jira: erwingutbrod.atlassian.net, project CVRA
- Confluence: space "Convra"
- Workflow: docs/workflow.md. Run it with `/deliver-story CVRA-<n>`
- Branches: `main` is the latest release; `develop` is where finished stories are integrated. Create `feature/CVRA-<n>-short-name` from `develop` and target its PR at `develop`. Commits and PR titles start with `CVRA-<n>:`
- Never commit secrets. Never push to main or develop, or merge a PR; the human merges.

## Definition of done
Acceptance criteria verified, tests passing, review clean, PR merged into develop by the human, and Confluence updated (or marked "not needed" with a reason).
