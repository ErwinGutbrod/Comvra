# CVRA-10: test report

**Result: PASS.** All nine acceptance criteria pass (attempt 1, 2026-12-26). No failures; four low-severity observations, none of which breaks a criterion.

Tested: the uncommitted working tree of `feature/CVRA-10-repository-structure`, based on `develop` at 7a23a9f. It was committed in a temporary clone and cloned again for a fresh copy. Environment: Linux shell, Git 2.34.1, Python `editorconfig` package.

## Acceptance criteria

| AC | Result | Evidence |
|---|---|---|
| AC1 | Pass | The fresh clone has `frontend/`, `backend/` and `deploy/`. Each has a tracked README (18, 17 and 21 words) saying what belongs there. |
| AC2 | Pass | Read in full: it says what Convra is, describes every top-level folder, and links to the workflow and conventions. All link targets and the `#conventions` heading exist. No run commands; it says they come later. |
| AC3 | Pass | All 16 planned samples are ignored: .NET, Node, logs, Visual Studio, VS Code, Windows and personal Claude settings. In a real `git status`, new files in `bin/`, `obj/` and `node_modules/` didn't appear. |
| AC4 | Pass | All 36 samples (9 `.env`, key and certificate names, at the root and in each top-level folder) are ignored. `.env.example` is not ignored in any of the four places. See observation 1. |
| AC5 | Pass | No tracked file is ignored. The secret search finds nothing, and finds the fake key added as a control. A wider search for credential words and long strings, read by hand, found only documentation text and setting names. |
| AC6 | Pass | C#, TS, TSX, JSON, YAML and Markdown all resolve to utf-8, lf, spaces, final newline and trimmed whitespace, with indent 4 for C# and 2 for the rest. TypeScript adds quote and line-length rules. C# adds 7 style rules and 4 naming rules, and every naming rule refers to a defined symbol group and style. |
| AC7 | Pass | With `core.autocrlf` true, false and input, CRLF `.txt`, `.cs`, `.ts`, `.json` and an edited `README.md` are stored as `i/lf`. The control without `.gitattributes` stores `i/crlf`. |
| AC8 | Pass | 24 tracked files (25 with this report): no encoding, BOM, CR, final-newline, trailing-whitespace or tab problems. The checker does flag a file with a BOM and CRLF, and a UTF-16 file. No CRLF in the real working copy. |
| AC9 | Pass | Conventions in `docs/workflow.md` has a rule and an example for all five items. The search for restated rules finds nothing in other files, but finds `CLAUDE.md` and `SKILL.md` on `develop`. Both now refer to that section, as does `README.md`. |

## Extra checks

- **Not over-ignored:** 22 planned paths plus 33 more are not ignored, including lock files, `.mcp.json`, `.claude/settings.json`, `appsettings.json`, `.sln`, `.csproj`, `.github/workflows/`, `deploy/bin/`, and source folders named `Logs`, `Debug`, `lib` or `coverage`.
- **Line-ending edge cases:** `.bat` and `.cmd` are stored as LF and checked out as CRLF. A `.png` containing CRLF bytes is unchanged. A clone with `core.autocrlf=true` is all LF with a clean status.
- **Scope:** only the plan's ten files and `specs/CVRA-10/` changed. The seven files given in full in the plan match it exactly.
- **Rules unchanged:** the phase table with its human gates, "Agent limits", "Ticket rules" and "State" are identical to `develop`. In `CLAUDE.md` and `SKILL.md` only the planned bullet and two sentences changed; every STOP and "never" rule remains. `.claude/agents/`, `.mcp.json` and `specs/_templates/` are untouched.

## Observations

All low severity; none breaks a criterion.

1. **Some secret file types are not ignored:** `id_ecdsa`, `id_dsa`, `.der`, `.jks`, `.p7b`, `.ppk`, `.snk` and `kubeconfig.yaml`. AC4 asks for sample files, and the common types and the approved list are covered. Adding the private key types is a cheap improvement.
2. **Uppercase names** such as `TLS.KEY` are ignored only when `core.ignorecase` is true. It is true in this repository, but not by default on Linux.
3. **Some optional tool output is not ignored:** `.eslintcache`, `dist-ssr/`, `*.binlog`, and coverage files outside `TestResults/`. CVRA-11 and CVRA-12 should add what their tools produce.
4. **`core.safecrlf=true` makes Git refuse a CRLF file** instead of converting it. This isn't the default, and AC7 covers only `core.autocrlf`.

## Not tested

- **Git for Windows and real editors:** only a Linux shell was available, so the Windows settings were simulated.
- **C# rules in the compiler, and TypeScript rules in a formatter:** there is no code or toolchain yet. CVRA-11 and CVRA-12 should confirm them.
- **Scaffolding over the folder READMEs:** left to CVRA-11 and CVRA-12. The files hold only a short description, so they are safe to replace.
- **How GitHub displays the pages:** the branch isn't pushed.
