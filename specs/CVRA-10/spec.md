# CVRA-10: Set up the repository structure and standards

## User story
As a developer, I want a standard repository layout so that code and configuration have a clear place.

## Scope / Out of scope
In scope:
- Top-level `frontend/`, `backend/` and `deploy/` folders, present in a fresh clone.
- Root `README.md`, `.gitignore` and `.editorconfig`.
- Repository-wide formatting rules, including encoding and line endings, and C# and TypeScript style rules that need no application project.
- One authoritative place for branch and commit conventions.

Out of scope:
- Application code, projects and dependencies: CVRA-11 (API), CVRA-12 (frontend).
- Installing and running language linters: CVRA-11 and CVRA-12, because there is no code to lint yet (see Q1).
- Running checks on pull requests, and README instructions for running them locally: CVRA-15.
- Kubernetes manifests; changes to the branching model.

## Acceptance criteria (Given / When / Then)
Jira criterion 1, folders:
- **AC1** Given a fresh clone of the branch, when the root is listed, then `frontend/`, `backend/` and `deploy/` exist, and each has at least one tracked file stating what belongs there.

Jira criterion 2, root files:
- **AC2** Given the root `README.md`, when a new developer reads it, then it says what Convra is, what each top-level folder is for, and links to the workflow and conventions. It gives no run commands that don't work yet.
- **AC3** Given sample build output, dependency folders, logs, and editor and OS files for .NET, Node, Visual Studio, VS Code and Windows, when Git checks them, then all are ignored.
- **AC4** Given sample `.env`, `.env.local`, private key and certificate files at the root and inside each top-level folder, when Git checks them, then all are ignored, while `.env.example` is not.
- **AC5** Given the finished branch, when tracked files are checked against the ignore rules and searched for credentials, then no tracked file is ignored and no secret is found.

Jira criterion 3, linting and formatting. For this story, "configured" means the rules exist and apply to the right file types, not that a linter runs:
- **AC6** Given the root `.editorconfig`, when the effective settings for a C#, TypeScript, JSON, YAML and Markdown file are resolved, then each has a defined encoding, line ending, indentation, final newline and trailing-whitespace rule, and C# and TypeScript also have style rules.
- **AC7** Given a Windows clone with any `core.autocrlf` setting, when a text file is saved with CRLF and staged, then Git stores it with LF.
- **AC8** Given all tracked text files, when their encoding and line endings are inspected, then all are UTF-8 without BOM, use LF, and follow the `.editorconfig` rules.

Jira criterion 4, conventions:
- **AC9** Given the repository documentation, when someone looks for the rules on branch names, base and target branches, commit messages and PR titles, then one document defines them all with an example of each, and other files link to it instead of restating them.

## Edge cases
- Git doesn't track empty folders, so AC1 needs a real file in each one.
- CVRA-11 and CVRA-12 will scaffold into folders that already contain a file; that file must be safe to replace or keep.
- A UTF-16 file, like the earlier README, can be treated as binary by Git and skip line-ending conversion. AC8 must check encoding separately.
- Files that need CRLF, such as `.bat` and `.cmd`, and binary files must not be converted to LF.
- Ignore rules must not hide files the project shares: `.claude/agents`, `.claude/skills`, `.mcp.json`, lock files, `.env.example`.
- Ignoring a file doesn't protect a secret written in a tracked settings file or manifest. AC5 covers only this branch.

## Open questions
Resolved: the human approved all four recommendations on 2026-12-26.

1. **Where do the language linters get set up?** CVRA-15 runs lint for both apps, but CVRA-11 and CVRA-12 have no lint criterion. Recommended: this story delivers the shared rules (AC6 to AC8), and you add "lint and format checks run with one command" to CVRA-11 and CVRA-12. The alternative is to add linter configuration here that can't be run or tested yet.
2. **Should text files use LF in Windows working copies too?** Recommended: yes, except files that need CRLF. It avoids whole-file diffs and scripts that fail in Linux containers. This adds a root `.gitattributes`, which the Jira story doesn't list.
3. **Which document owns the conventions?** They are split today: the commit format is only in `CLAUDE.md`, and branch rules are in both `CLAUDE.md` and `docs/workflow.md`. Recommended: `docs/workflow.md` owns them, and `CLAUDE.md` keeps a link and its "never" rules. This edits `CLAUDE.md`, so it needs your approval.
4. **Who changes the root files?** The workflow limits backend-dev to `backend/` and `deploy/`, and frontend-dev to `frontend/`, so neither implementing agent may edit root files or `docs/`. Recommended: for this story only, allow backend-dev to change the files named in the approved plan.
