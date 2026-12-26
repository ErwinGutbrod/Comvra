# CVRA-10: documentation

Draft for publishing to Confluence after the merge.

## Behavior

The repository now has a fixed layout, shared formatting and ignore rules, and one place for branch, commit and pull request conventions. It contains no application code, and this story adds no linter, build or CI check.

- A fresh clone contains `frontend/`, `backend/` and `deploy/`, each with a short README saying what belongs there.
- Git ignores common build output, dependencies, logs, editor and Windows files, and common secret files.
- Git stores text files with LF and also checks them out with LF, including on Windows. `.bat` and `.cmd` files are checked out with CRLF.
- Editors that support EditorConfig pick up the encoding, indentation and whitespace rules.
- Branch, commit and PR rules are defined only in [Conventions](../../docs/workflow.md#conventions). `README.md`, `CLAUDE.md` and the deliver-story skill refer to that section.

## Technical details

| File | What it does |
|---|---|
| `README.md` | Describes Convra and the layout, and links to the workflow and conventions |
| `frontend/README.md`, `backend/README.md`, `deploy/README.md` | Keep the folders in Git and describe their contents; later stories may replace them |
| `.gitattributes` | Sets line endings, and marks common image, font, PDF and ZIP files as binary so they are never converted |
| `.gitignore` | Lists what Git ignores |
| `.editorconfig` | Sets the formatting and style rules below |
| `docs/workflow.md` | Has the new Conventions section |
| `CLAUDE.md`, `.claude/skills/deliver-story/SKILL.md` | Point to Conventions instead of restating it |

### Formatting rules

| Files | Rules |
|---|---|
| All | UTF-8 without BOM, LF, 2 spaces, final newline, no trailing whitespace |
| `.bat`, `.cmd` | As above, but CRLF |
| `.ts`, `.tsx`, `.js`, `.jsx` | Also single quotes and a 100-character line length |
| `.cs` | 4 spaces, plus the C# rules below |

C# rules:
- Opening braces go on a new line, and braces are always used.
- Namespaces are file-scoped. `using` directives go outside the namespace, with `System` first.
- Accessibility modifiers are required, except on interface members.
- `var` is suggested when the type is apparent.
- Interfaces start with `I`. Constants and private static readonly fields use PascalCase; other private fields use `_camelCase`. Violations are set to be reported as warnings in the build, once the project turns on code style in builds (see Known limits).

### Ignore rules

| Group | Ignored |
|---|---|
| Secrets | `.env`, `.env.*` and `*.env`, except `.env.example`; `*.pem`, `*.key`, `*.p8`, `*.p12`, `*.pfx`, `*.crt`, `*.cer`; `*.ppk`, `*.jks`; `id_rsa`, `id_ed25519`, `id_ecdsa`, `id_dsa`; `kubeconfig`, `kubeconfig.yaml`, `kubeconfig.yml`, `*.kubeconfig` |
| .NET | `bin/` and `obj/` inside `backend/`; `TestResults/` |
| Node and Vite | `node_modules/`, `frontend/dist/`, `frontend/coverage/`, `*.tsbuildinfo` |
| Logs and editors | `*.log`, `.vs/`, `.vscode/`, `*.user`, `*.suo` |
| Windows | `Thumbs.db`, `desktop.ini`, `$RECYCLE.BIN/` |
| Claude Code | `.claude/settings.local.json` |

Build folders are ignored only where they are expected, so a source folder named `Logs`, `Debug` or `lib` is not hidden.

## User guide

For anyone, person or agent, working in the repository.

### Where things go

| You are adding | Put it in |
|---|---|
| Web app code and its tests | `frontend/` |
| API code, its tests, database access and migrations | `backend/` |
| Kubernetes configuration | `deploy/` |
| Workflow and conventions | `docs/` |
| A story's spec, plan, test report and docs | `specs/CVRA-<n>/` |
| Agents and skills | `.claude/` |

### Create a branch, commit or pull request

Read [Conventions](../../docs/workflow.md#conventions) first; it has each rule with an example. Nothing in the repository enforces these rules automatically.

You don't need a terminal. Run `/deliver-story CVRA-<n>` and the agents create the branch, commits and pull request. You approve the spec and plan, and merge the pull request. Pushing needs a Claude Desktop chat with the GitHub repository attached; see [Git](../../docs/workflow.md#git).

### Set up your editor

- **Visual Studio:** supports `.editorconfig` without a plugin.
- **VS Code:** install the "EditorConfig for VS Code" extension. The repository can't recommend it for you, because `.vscode/` is ignored.
- **Other editors:** check whether yours needs a plugin.

Editors may ignore the quote and line-length rules, which need a formatter that reads them. No formatter is set up yet.

### Line endings on Windows

You don't need to change any Git setting. If an editor saves a file with CRLF, Git converts it to LF when the file is staged. The exception is `core.safecrlf=true`, which is not the default: with it, Git refuses the file instead.

In Markdown, use a blank line or `<br>` for a line break. Two trailing spaces are removed.

### Keep secrets out

- Keep local values in a `.env` file. Commit only `.env.example`, with placeholder values.
- Before committing a key or certificate of any other type, check the known limits below.
- Ignore rules match file names, not contents. They don't catch a secret written in `appsettings.json` or a Kubernetes manifest, and they don't affect files Git already tracks.
- To share a file that is ignored on purpose, such as a public certificate or `.env.development`, add an exception to `.gitignore` in a reviewed change.

## Known limits

- **C# rules are not confirmed in a project.** The settings resolve correctly, but there is no .NET project to run them on yet. Reporting code style in the build, including naming violations, also needs `EnforceCodeStyleInBuild` set to `true` in the project, which CVRA-11 must do. With that setting, a sample project on .NET SDK 10.0.116 reported naming violations. CVRA-11 should confirm it in Convra's own code.
- **TypeScript rules are not confirmed in the project.** CVRA-12 should confirm them with its formatter.
- **Git for Windows and real editors were not tested.** Line endings were tested in a Linux shell with `core.autocrlf` set to true, false and input.
- **Some key and certificate files are not ignored, on purpose:** `*.der` and `*.p7b` normally hold public certificates, and `*.snk` is sometimes committed deliberately. Check that such a file holds nothing private before committing it.
- **Uppercase names** such as `TLS.KEY` are ignored only when Git's `core.ignorecase` is true, which is not the default on Linux.
- **Some tool output is not ignored:** `.eslintcache`, `dist-ssr/`, `*.binlog`, and coverage files outside `TestResults/` and `frontend/coverage/`. CVRA-11 and CVRA-12 should add what their tools produce.

## Publishing map

Pages in the Confluence space "Convra", checked on 2026-12-26. Publish only after the merge, and link CVRA-10 and PR #2.

| Page | ID | Action |
|---|---|---|
| CVRA-10: Repository structure and standards | none | **Create** under Features (196754): Behavior, Technical details, Known limits and a test summary |
| Repository guide | none | **Create** under Development (163862): the User guide section |
| Development | 163862 | Update: link to the Repository guide |
| Agent development workflow | 458753 | Update: its Branches and Rules sections restate the branch and PR rules; link to Conventions in `docs/workflow.md` instead |
| Architecture | 65942 | Update: add the top-level layout, with a link to the feature page |
| Release notes | 229573 | Update: add CVRA-10 as merged into develop, not yet released |
| User guide | 131092 | No change: it is for people using the app |
| Operations | 458771 | No change: nothing is deployed yet |
