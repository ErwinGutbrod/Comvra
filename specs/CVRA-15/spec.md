# CVRA-15: Set up the CI pipeline

## User story
As a developer, I want every pull request checked automatically so that broken code is not merged.

## Scope / Out of scope
In scope:
- A GitHub Actions workflow with two checks, `frontend` and `backend`. Each runs lint, build and tests.
- A section in the root README with the commands to run the same checks locally.

Out of scope:
- Deployments, which the ticket excludes.
- Blocking the merge (see below), coverage reports and new lint rules.

### Approved change to Jira criterion 2
The ticket says "A failing check blocks the merge". On 2026-12-27 the human decided: **warn only**. The repository is private on GitHub's free plan, which doesn't offer branch protection there.

So a failing check is clearly visible on the pull request, but the merge button still works. Blocking can be added later, after a plan upgrade, by making the same two checks required. For this reason their names must not change.

## Acceptance criteria (Given / When / Then)
Jira criterion 1, checks on pull requests:
- **AC1** Given a pull request to `develop` or `main`, when it is opened or gets new commits, then the `frontend` and `backend` checks both run, whatever files changed.
- **AC2** Given the `frontend` check, when it runs, then it installs with `npm ci` and runs `npm run check`, `npm run build` and `npm test`. If any of them fails, the check fails.
- **AC3** Given the `backend` check, when it runs, then it runs `dotnet format backend/Convra.slnx --verify-no-changes`, `dotnet build backend` and `dotnet test backend`, including the database tests. If any of them fails, the check fails.
- **AC4** Given a check that is still running, when new commits are pushed to the same pull request, then the old run is cancelled and only the newest one continues.
- **AC5** Given the workflow, when it is reviewed, then it uses no secrets and has read-only access to the repository.

Jira criterion 2, as changed above:
- **AC6** Given a pull request with a failing check, when the human opens it, then the check is shown as failed, by name, and its details show which command failed. The other check still finishes and shows its own result. The merge is not blocked.

Jira criterion 3, documentation:
- **AC7** Given the root README, when a developer reads it, then it lists the commands of AC2 and AC3, the folder to run each one from, and links to the frontend and backend READMEs for the requirements. It says that a failing check warns but doesn't block.

## Edge cases
- **Only documentation changed:** both checks still run. If they were skipped by file path, they would stay pending and block the merge once they are required.
- **Monthly limit:** GitHub Free includes $12 of Actions usage per month for private repositories. That is about 2,000 minutes on the standard Linux runner, at $0.006 per minute. Without a payment method, GitHub stops running checks when it is used up, until the next billing cycle. The local commands still work.
- **Docker Hub or a package server is down:** the check fails although the code is correct. Run it again from the pull request.
- **No unit tests yet:** the empty backend unit test project doesn't make the check fail.

## Open questions
Answered with the recommendations below; approved by the human on 2026-12-27.

1. **Should the checks also run after a merge into `develop`?** Recommended: no. The ticket asks only for pull requests, and it would use more of the monthly limit.
   - Consequence: if two pull requests work separately but not together, the problem appears in the next pull request.
2. **Should a backend build warning fail the check?** Recommended: no, only errors, as in the local build today. Warnings stay visible in the log. The format check still fails on the code style rules it covers, and the frontend lint already fails on warnings.
   - Consequence: compiler warnings can build up. The alternative is stricter, but a new warning about a package could then fail a pull request that didn't cause it.
3. **How do we prove that a failing check shows red?** Recommended: open a temporary draft pull request with one deliberate error in each app, save the links to the failed runs in the test report, then close it without merging. Please approve this, because the workflow rules say one pull request per story.
   - Alternative: add the errors to this story's pull request and revert them. The broken commits then stay in its history.

**What the human checks before merging:** this story's pull request shows `frontend` and `backend` in green, and the closed temporary one shows them in red.

Limits and plan rules checked in GitHub's documentation on 2026-12-27: [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions), [protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches), [required checks](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks).
