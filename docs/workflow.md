# Convra development workflow

| Phase | Agent | Jira status while working | Input | Output | Human gate |
|---|---|---|---|---|---|
| 1 Specify | spec-writer | Selected for Dev | Jira story | specs/KEY/spec.md | Approve spec |
| 2 Plan | architect | Selected for Dev | spec.md, code | specs/KEY/plan.md | Approve plan |
| 3 Implement | backend-dev, frontend-dev | En curso | plan.md | Code and unit tests | - |
| 4 Verify | tester | En curso | spec.md, branch | specs/KEY/test-report.md | - |
| 5 Review | reviewer | En revisión | PR diff | Findings on the PR | - |
| 6 Document (draft) | doc-writer | En revisión | spec, plan, diff | specs/KEY/docs.md | Merge the PR |
| 7 Publish | doc-writer | En revisión, then Finalizada | merged PR | Confluence pages | - |

## Agent limits

| Agent | Limits |
|---|---|
| spec-writer | Writes only under specs/. Lists open questions instead of guessing. |
| architect | Writes only under specs/. Starts only from an approved spec. |
| backend-dev | Changes only backend/ and deploy/. Stops and reports if the plan is wrong. |
| frontend-dev | Changes only frontend/. Stops and reports if the plan is wrong. |
| tester | May add tests. Doesn't change application code. |
| reviewer | Doesn't edit files or merge. In the Jira description, changes only the acceptance criteria checkboxes. |
| doc-writer | Doesn't edit source code or delete pages. After the merge, writes only to Confluence and Jira. |

No agent pushes to main or develop, or merges a PR.

## Ticket rules
- Each agent sets the status above when it starts (if not already set) and adds a Jira comment when it finishes: what it did, where the output is, what comes next.
- Failed tests or review findings move the ticket back to En curso. After two failed attempts, stop and ask the human.
- The reviewer ticks each acceptance criterion in the Jira story once the test report shows it passed and the review confirms the PR meets it. A criterion that isn't met stays unticked, with the reason in the review.
- Only doc-writer moves a ticket to Finalizada, after confirming the PR is merged into develop. Finalizada means integrated in develop, not released.

## Conventions
This is the only place these rules are defined; other files link here.

| Item | Rule | Example |
|---|---|---|
| Branch name | `feature/CVRA-<n>-short-name`, lowercase words joined by hyphens | `feature/CVRA-10-repository-structure` |
| Base branch | An up-to-date `develop` | `develop` -> `feature/CVRA-10-repository-structure` |
| Target branch | `develop`, one PR per story | `feature/CVRA-10-repository-structure` -> `develop` |
| Commit message | `CVRA-<n>: Summary`, starting with a verb in the imperative | `CVRA-10: Add editor and Git formatting rules` |
| PR title | `CVRA-<n>: Summary` of the whole story | `CVRA-10: Set up the repository structure and standards` |

Merge commits created by GitHub keep their default message.

## Testing
| Area | Tool | Location | Covers |
|---|---|---|---|
| Backend unit | xUnit | `backend/tests/Convra.Api.UnitTests` | Business rules and validation |
| Backend integration | xUnit | `backend/tests/Convra.Api.IntegrationTests` | Endpoints, and the database from CVRA-13 on |
| Frontend, from CVRA-12 | Vitest with React Testing Library | Next to the component, as `Name.test.tsx` | Components |
| Full flows | Playwright | `frontend/e2e/`, as `name.e2e.ts` | User flows from end to end |

The API is in `backend/src/`.

- Every acceptance criterion about application behavior that can be automated gets a test. The tester checks the rest and records the evidence in the test report.
- Every bug fix gets a test that would have caught the bug.
- Coverage is reported, with no minimum for now.

## Git
| Branch | Purpose | Created from | Merges into |
|---|---|---|---|
| main | Latest release | - | - |
| develop | Finished stories, integrated for the next release | main | main, through a release PR |
| Story branch | One story | See Conventions | See Conventions |

The story branch is created before the spec is written. Link the story's PR in a Jira comment.

To release, the human decides when, and merges a PR from develop into main. Use a merge commit for that PR, not squash or rebase, so the two branches keep a shared history.

Agents commit in the local folder. The local shell can't sign in to GitHub, so pushes, pull requests, PR comments and updates to the local main and develop go through a Claude Desktop chat that has the GitHub repository attached:
1. Copy the new commits from the local folder to the chat's clone, keeping the same commit ids.
2. Push the branch from the clone, and open the PR against develop if there isn't one.
3. After the human merges, bring the updated develop (or main, after a release) back to the local folder.

If the current session doesn't have the repository attached, stop and ask the human to attach it. Never ask for a token or password.

## State
specs/KEY/status.md records the current phase and approvals, so a story can be resumed. Its last value in the PR is "ready to publish"; completion after the merge is recorded only in Jira.
