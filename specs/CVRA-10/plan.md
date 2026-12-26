# CVRA-10: plan

## Approach
Add the repository's shared rules and folder skeleton as plain files. No projects, packages, scripts or tools are added. Where contents are given in a code block below, use them exactly.

Approving this plan lets backend-dev, for this story only, create or change the ten files listed here and nothing else. That includes one agent-configuration file, `.claude/skills/deliver-story/SKILL.md` (two sentences, needed for AC9). No human gate or agent limit changes.

## API contract and data changes
None.

## Backend / deploy tasks
All tasks go to backend-dev. Save every file as UTF-8 without BOM, with LF and a final newline.

| # | File | Action | For |
|---|---|---|---|
| 1 | `.gitattributes` | Create | AC7, AC8 |
| 2 | `.gitignore` | Create | AC3, AC4, AC5 |
| 3 | `.editorconfig` | Create | AC6, AC8 |
| 4 | `README.md` | Replace (now only a title) | AC2 |
| 5 | `frontend/README.md` | Create | AC1 |
| 6 | `backend/README.md` | Create | AC1 |
| 7 | `deploy/README.md` | Create | AC1 |
| 8 | `docs/workflow.md` | Edit | AC9 |
| 9 | `CLAUDE.md` | Edit one bullet | AC9 |
| 10 | `.claude/skills/deliver-story/SKILL.md` | Edit two sentences | AC9 |

### 1. `.gitattributes`
LF in Git and in working copies, whatever `core.autocrlf` says. Only `.bat` and `.cmd` are checked out with CRLF.

```gitattributes
# Text files use LF in Git and in working copies.
* text=auto eol=lf

# Windows command files need CRLF in working copies.
*.bat text eol=crlf
*.cmd text eol=crlf

# Never convert these.
*.png binary
*.jpg binary
*.jpeg binary
*.gif binary
*.ico binary
*.webp binary
*.woff binary
*.woff2 binary
*.pdf binary
*.zip binary
```

### 2. `.gitignore`
Build folders are limited to the app that produces them. The usual Visual Studio template patterns `[Ll]ogs/`, `[Dd]ebug/`, `[Rr]elease/`, `lib/` and `packages/` are left out on purpose, because they also match source folders. .NET puts its Debug and Release output under `bin/` and `obj/`, which are covered.

```gitignore
# Secrets. Commit only .env.example, with placeholder values.
.env
.env.*
*.env
!.env.example
*.pem
*.key
*.p8
*.p12
*.pfx
*.crt
*.cer
id_rsa
id_ed25519
kubeconfig

# .NET
/backend/**/[Bb]in/
/backend/**/[Oo]bj/
[Tt]est[Rr]esults/

# Node and Vite
node_modules/
/frontend/dist/
/frontend/coverage/
*.tsbuildinfo

# Logs
*.log

# Visual Studio and VS Code
.vs/
*.user
*.suo
.vscode/

# Windows
[Tt]humbs.db
[Dd]esktop.ini
$RECYCLE.BIN/

# Personal Claude Code settings
.claude/settings.local.json
```

### 3. `.editorconfig`
Comments go on their own lines, because an inline comment can become part of the value.

```editorconfig
root = true

[*]
charset = utf-8
end_of_line = lf
indent_style = space
indent_size = 2
insert_final_newline = true
trim_trailing_whitespace = true

[*.{bat,cmd}]
end_of_line = crlf

[*.{ts,tsx,js,jsx}]
quote_type = single
max_line_length = 100

[*.cs]
indent_size = 4

# Layout
csharp_new_line_before_open_brace = all
csharp_style_namespace_declarations = file_scoped:warning
csharp_using_directive_placement = outside_namespace:warning
dotnet_sort_system_directives_first = true

# Style
csharp_prefer_braces = true:warning
dotnet_style_require_accessibility_modifiers = for_non_interface_members:warning
csharp_style_var_when_type_is_apparent = true:suggestion

# Interfaces start with I
dotnet_naming_symbols.interfaces.applicable_kinds = interface
dotnet_naming_style.i_pascal_case.required_prefix = I
dotnet_naming_style.i_pascal_case.capitalization = pascal_case
dotnet_naming_rule.interfaces_start_with_i.symbols = interfaces
dotnet_naming_rule.interfaces_start_with_i.style = i_pascal_case
dotnet_naming_rule.interfaces_start_with_i.severity = warning

# Constants and private static readonly fields use PascalCase
dotnet_naming_symbols.constants.applicable_kinds = field
dotnet_naming_symbols.constants.required_modifiers = const
dotnet_naming_symbols.static_readonly.applicable_kinds = field
dotnet_naming_symbols.static_readonly.applicable_accessibilities = private
dotnet_naming_symbols.static_readonly.required_modifiers = static, readonly
dotnet_naming_style.pascal_case.capitalization = pascal_case
dotnet_naming_rule.constants_pascal_case.symbols = constants
dotnet_naming_rule.constants_pascal_case.style = pascal_case
dotnet_naming_rule.constants_pascal_case.severity = warning
dotnet_naming_rule.static_readonly_pascal_case.symbols = static_readonly
dotnet_naming_rule.static_readonly_pascal_case.style = pascal_case
dotnet_naming_rule.static_readonly_pascal_case.severity = warning

# Other private fields use _camelCase
dotnet_naming_symbols.private_fields.applicable_kinds = field
dotnet_naming_symbols.private_fields.applicable_accessibilities = private
dotnet_naming_style.underscore_camel_case.required_prefix = _
dotnet_naming_style.underscore_camel_case.capitalization = camel_case
dotnet_naming_rule.private_fields_underscore.symbols = private_fields
dotnet_naming_rule.private_fields_underscore.style = underscore_camel_case
dotnet_naming_rule.private_fields_underscore.severity = warning
```

Trailing whitespace is also trimmed in Markdown, so use a blank line or `<br>` for a break, not two trailing spaces.

### 4. `README.md`

```markdown
# Convra

Convra is an inventory management web app: a React frontend, a .NET API and a PostgreSQL database, deployed with Kubernetes. It is built to run locally first; AWS is the final stage.

The repository currently contains the project structure and standards. The applications are added in later stories, along with instructions for running them.

## Repository layout

| Folder | Contents |
|---|---|
| [frontend/](frontend/README.md) | React, Vite and TypeScript web app |
| [backend/](backend/README.md) | .NET 10 API and its tests |
| [deploy/](deploy/README.md) | Kubernetes configuration |
| [docs/](docs/workflow.md) | Development workflow and conventions |
| `specs/` | Specification, plan and test report of each story |
| `.claude/` | Agents and skills used by the workflow |

## Contributing

- [Development workflow](docs/workflow.md): how a story goes from specification to merge.
- [Conventions](docs/workflow.md#conventions): branch names, commit messages and pull requests.

Formatting rules are in `.editorconfig`, which most editors apply automatically or through a plugin. Never commit secrets: keep local values in `.env` files, which Git ignores, and commit only `.env.example` files with placeholder values.
```

### 5 to 7. Folder READMEs
CVRA-11 and CVRA-12 may keep or replace these files.

`frontend/README.md`

```markdown
# Frontend

The Convra web app: React, Vite and TypeScript, with its tests. API code belongs in `backend/`.
```

`backend/README.md`

```markdown
# Backend

The Convra API: .NET 10 projects, their tests, and database access and migrations for PostgreSQL.
```

`deploy/README.md`

```markdown
# Deploy

Kubernetes configuration for running Convra, locally first and later on AWS. Never commit real secret values in a manifest.
```

### 8. `docs/workflow.md`
Insert this section immediately before `## Git`:

```markdown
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
```

Then, under `## Git`:
- In the branch table, replace the `feature/KEY-short-name` row with `| Story branch | One story | See Conventions | See Conventions |`. Keep the `main` and `develop` rows.
- Replace "The story branch is created before the spec is written. One PR per story, against develop, titled `KEY: summary`, linked in a Jira comment." with "The story branch is created before the spec is written. Link the story's PR in a Jira comment."
- Leave everything else unchanged: the release rule, the push steps, "Agent limits", "Ticket rules" and "State".

### 9. `CLAUDE.md`
Replace only the `- Branches: ...` bullet with:

```markdown
- Branches: `main` is the latest release; `develop` is where finished stories are integrated. Before creating a branch, commit or PR, read the rules in [Conventions](docs/workflow.md#conventions).
```

Everything else stays word for word, including "Never commit secrets. Never push to main or develop, or merge a PR; the human merges." and the definition of done.

### 10. `.claude/skills/deliver-story/SKILL.md`
- Step 1: replace "or create it from an up-to-date develop if it doesn't exist" with "or create it as described under Conventions in docs/workflow.md if it doesn't exist".
- Step 6: replace "Push the branch and open the PR against develop as described under Git in docs/workflow.md" with "Push the branch and open the PR as described under Conventions and Git in docs/workflow.md".

Every STOP stays as it is. The files in `.claude/agents/` and `specs/_templates/` need no change. `doc-writer.md` says "confirm the PR is merged into develop", but that is a safety check, not a definition of the convention. The same applies to the definition of done in `CLAUDE.md`.

## Frontend tasks
None. frontend-dev is not needed.

## Test strategy
The tester runs these checks in the Linux shell; the human doesn't need a terminal. The story isn't committed when it is tested, so Setup commits the working files in a temporary clone. The real repository is only read. Run all blocks in one Bash session. Python and the `editorconfig` package are test tools only and are not added to the repository.

**Setup**

```bash
R="$HOME/mnt/Convra"; T=$(mktemp -d); export GIT_CONFIG_GLOBAL="$T/gitconfig"
git config --global user.name test; git config --global user.email test@example.invalid
git clone -q "$R" "$T/work"; cd "$T/work"
(cd "$R" && git ls-files -co --exclude-standard -z | tar --null -T - -cf -) | tar xf -
git add -A; git commit -qm "test snapshot"; git clone -q "$T/work" "$T/fresh"; cd "$T/fresh"
pip3 install -q --target "$T/py" editorconfig; export PYTHONPATH="$T/py"
```

**AC1.** Every folder prints its README, with content:

```bash
for d in frontend backend deploy; do git ls-files "$d"; wc -w "$d/README.md"; done
```

**AC2.** Read `README.md` against the criterion. The first command must print nothing (every link target exists), and so must the second (no run commands):

```bash
grep -oE '\]\([^)#]+' README.md | cut -c3- | while read -r p; do [ -e "$p" ] || echo "MISSING $p"; done
grep -nE 'npm |npx |dotnet |docker |kubectl |```' README.md
grep -n '^## Conventions$' docs/workflow.md   # one hit: the #conventions anchor exists
```

**AC3 and AC4.** `--no-index` makes Git apply the rules to tracked paths too. The first loop must print no "NOT IGNORED" and the second no "WRONGLY IGNORED". The second list guards against rules that are too broad.

```bash
for p in backend/Api/bin/Debug/net10.0/Api.dll backend/Api/obj/project.assets.json backend/Tests/TestResults/r.trx \
  frontend/node_modules/x/index.js frontend/dist/index.html frontend/coverage/index.html frontend/tsconfig.tsbuildinfo \
  npm-debug.log backend/Api/logs/app.log .vs/x/v17/.suo backend/Api/Api.csproj.user .vscode/settings.json \
  frontend/.vscode/settings.json Thumbs.db docs/desktop.ini .claude/settings.local.json \
  {,frontend/,backend/,deploy/}{.env,.env.local,prod.env,tls.key,tls.pem,tls.crt,tls.cer,cert.pfx,id_rsa}; do
  git check-ignore -q --no-index "$p" || echo "NOT IGNORED $p"; done
for p in {,frontend/,backend/,deploy/}.env.example .mcp.json .claude/agents/architect.md .claude/skills/deliver-story/SKILL.md \
  frontend/package-lock.json backend/packages.lock.json backend/Api/appsettings.json backend/Api/appsettings.Development.json \
  backend/Api/Properties/launchSettings.json backend/Api/Features/Logs/LogService.cs backend/Api/Debug/Info.cs \
  backend/Api/Release/Release.cs backend/packages/Shared/A.cs frontend/src/lib/api.ts frontend/src/logs/LogView.tsx \
  frontend/src/dist/a.ts frontend/src/vite-env.d.ts frontend/bin/build.js deploy/release/app.yaml; do
  git check-ignore -q --no-index "$p" && echo "WRONGLY IGNORED $p"; done
```

**AC5.** The first command must print nothing. The secret search must print nothing until the control adds a fake key, then exactly one file name, which shows the search works. Also read the diff for anything a pattern would miss.

```bash
git ls-files -ci --exclude-standard
S='BEGIN [A-Z ]*PRIVATE KEY|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{20}|ATATT[A-Za-z0-9_-]{20}|(password|passwd|secret|token|api_?key)["'"'"']?[[:space:]]*[:=][[:space:]]*["'"'"']?[^[:space:]"'"'"'<]{8,}'
git grep -nIiE "$S"
printf 'AKIA%s\n' ABCDEFGHIJKLMNOP > control.txt; git add control.txt; git grep -lIiE "$S"; git rm -qf control.txt
```

**AC6.** Prints the resolved settings for each file type. Every type needs the six common settings with the values in task 3 (`.cs` has `indent_size` 4, the others 2). `.ts` also needs `quote_type` and `max_line_length`, and `.cs` the `csharp_` and `dotnet_` rules. The assertion fails if any are missing.

```bash
python3 - <<'EOF'
import editorconfig, os
common = dict(charset='utf-8', end_of_line='lf', indent_style='space', insert_final_newline='true', trim_trailing_whitespace='true')
for f in ['backend/A.cs','frontend/a.ts','frontend/a.tsx','a.json','deploy/a.yaml','deploy/a.yml','a.md']:
    p = editorconfig.get_properties(os.path.abspath(f)); print(f, dict(p))
    want = dict(common, indent_size='4' if f.endswith('.cs') else '2')
    if '.ts' in f: want.update(quote_type='single', max_line_length='100')
    if f.endswith('.cs'): want.update(csharp_style_namespace_declarations='file_scoped:warning', csharp_prefer_braces='true:warning')
    assert all(p.get(k) == v for k, v in want.items()), f
assert editorconfig.get_properties(os.path.abspath('a.cmd'))['end_of_line'] == 'crlf'
EOF
```

**AC7.** For each `core.autocrlf` value, `a.txt` must show `i/lf w/lf` and `a.cmd` `i/lf w/crlf` after a new checkout, and `a.png` must print "same". The control clone has no `.gitattributes`, and there `a.txt` must show `i/crlf`, which shows the attributes make the difference.

```bash
for v in true false input control; do
  c="$T/crlf-$v"; git clone -q "$T/work" "$c"; cd "$c"
  if [ $v = control ]; then git rm -q .gitattributes; git config core.autocrlf false; else git config core.autocrlf $v; fi
  printf 'one\r\ntwo\r\n' | tee a.txt > a.cmd; printf 'P\r\nN\r\n' > a.png; h=$(sha1sum < a.png)
  git add a.txt a.cmd a.png 2>/dev/null; git commit -qm t; rm a.txt a.cmd a.png; git checkout -q -- a.txt a.cmd a.png
  echo "== $v"; git ls-files --eol a.txt a.cmd; [ "$h" = "$(sha1sum < a.png)" ] && echo same
done; cd "$T/fresh"
```

**AC8.** Must print a file count above zero and no problems. It reads bytes, so it also catches UTF-16 files that Git treats as binary. The last line checks that the user's real working copy is LF as well, and must print nothing.

```bash
python3 - <<'EOF'
import editorconfig, os, re, subprocess
files = subprocess.check_output(['git','ls-files','-z']).decode().split('\0')[:-1]; print(len(files), 'files')
for f in files:
    b = open(f,'rb').read(); p = editorconfig.get_properties(os.path.abspath(f)); bad = []
    try: b.decode('utf-8')
    except UnicodeDecodeError: bad.append('not UTF-8')
    if b.startswith(b'\xef\xbb\xbf'): bad.append('BOM')
    if b'\0' in b: bad.append('NUL (UTF-16 or binary)')
    if b'\r' in b: bad.append('CR')
    if not b.endswith(b'\n'): bad.append('no final newline')
    if re.search(rb'[ \t]+$', b, re.M): bad.append('trailing whitespace')
    if p['indent_style'] == 'space' and re.search(rb'^ *\t', b, re.M): bad.append('tab indent')
    if bad: print(f, bad)
EOF
(cd "$R" && git ls-files -co --exclude-standard --eol | grep -E 'w/(crlf|mixed)')
```

**AC9.** Read the Conventions section: all five items must have a rule and an example. The first search must print nothing. The second is the control: on `develop` the same search finds `CLAUDE.md` and `SKILL.md`.

```bash
C='feature/|up-to-date develop|(against|target)[^.]*develop|titles? start|titled'
git grep -nE "$C" -- . ':!specs' ':!docs/workflow.md'
git -C "$R" grep -lE "$C" develop -- . ':!specs' ':!docs/workflow.md'
git -C "$R" diff develop -- CLAUDE.md .claude docs/workflow.md   # only the edits in tasks 8 to 10
```

The reviewer also confirms from that diff that no gate, agent limit or "never" rule changed.

## Risks
- **C# rules aren't run here.** There is no .NET project or SDK in this story, so AC6 proves the rules resolve, not that the compiler accepts them. CVRA-11 has to confirm that with its format check.
- **TypeScript style in `.editorconfig` is limited.** It has only a few such settings. Prettier 3.10.3 was tried and follows both `quote_type` and `max_line_length`, but older versions and other tools may ignore them. Lint rules belong in CVRA-12.
- **Scaffolding in CVRA-11 and CVRA-12.** The Vite and .NET templates can overwrite the folder README, add a nested `.gitignore`, or write files with a BOM. Those stories must keep AC8 true.
- **Certificates and `.env.*` files are ignored everywhere.** A public certificate or a shared file such as `.env.development` would need an explicit exception later.
- **`.vscode/` is ignored completely.** Sharing recommended extensions later would need a rule change.
- **Agents see the commit format less directly.** It is no longer in `CLAUDE.md`, which is always loaded, so agents must open `docs/workflow.md`. The new bullet tells them to, and every agent file already requires it.
- **Release PR titles stay undefined.** The current rules don't cover them, and this story doesn't add a rule.

## Amendment 1
Approved by the human on 2026-12-26, after the review of PR #2. It changes the contents given in tasks 2 and 3; everything else stands.

- `.gitignore`: directly after `id_ed25519`, add `id_ecdsa`, `id_dsa`, `*.ppk` and `*.jks`. Directly after `kubeconfig`, add `kubeconfig.yaml`, `kubeconfig.yml` and `*.kubeconfig`. One pattern per line.
- `.editorconfig`: at the end of the `[*.cs]` section, after a blank line, add the comment `# Report naming violations in the build too` and the line `dotnet_diagnostic.IDE1006.severity = warning`.

Checks: rerun AC3 to AC8. The new names must be ignored at the root and in each top-level folder, `deploy/kubeconfig-notes.md` and `deploy/app.yaml` must not be, and the new key must resolve for `.cs` files only.
