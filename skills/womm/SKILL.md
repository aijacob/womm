---
name: womm
description: Find and fix what makes a project work on one machine and break on another (Windows, macOS, Linux). Use before saying code works, before publishing a repo, package or script, after adding npm scripts, shell scripts, Makefiles, Dockerfiles or CI workflows, and when someone reports an error that only happens on their machine or in CI, such as "is not recognized as an internal or external command", "spawn npm ENOENT", "bad interpreter" or a module that is only missing on Linux.
license: Apache-2.0
---

# womm

You write and run code on one operating system. The people who use it are on the other two. womm is a static checker that lists what will break there: the file, the line, the reason and the fix. It covers 74 known causes, from `NODE_ENV=production` in an npm script to a shell script committed with Windows line endings.

## Run it

The whole tool is one file in this skill's folder: `scripts/womm.mjs`. It needs Node 20 or newer, has no dependencies, and makes no network requests. If Node is missing, say so instead of guessing at the result.

```bash
node <this skill's folder>/scripts/womm.mjs <project folder> --format json
```

| Task | Command (after `node .../womm.mjs`) |
| --- | --- |
| Check a project | `<folder> --format json` |
| Check only what changed since a commit | `<folder> --changed <ref> --format json` |
| Explain an error from another machine | `explain "<the error text>" <folder>` |
| Read about one check | `rules <id>`, for example `rules js/spawn-shim` |
| Apply the safe fixes | `<folder> --fix` |
| Check for some systems only | `<folder> --os windows,linux` |

The JSON has `summary.perOs` (one verdict for each system: `breaks`, `risky` or `ok`) and `findings`. Each finding has `rule`, `severity` (`error` will break, `warn` is a risk, `info` is a note), `file`, `line`, `breaks` (which systems), `message`, `fix`, `snippet` and `fixable`. The exit code is 0 when there are no errors, 1 when there are, and 2 when womm could not run.

## When to use it

1. Before you say something works. You ran it on one system. Run womm before reporting that a task is done whenever you added or changed npm scripts, shell scripts, a Makefile, a Dockerfile, a CI workflow, or code that starts other programs, builds file paths, reads environment variables or opens files.
2. When the user brings an error from another machine or from CI. Run `explain` with the exact text first. It names the cause and shows where that pattern sits in the project.
3. Before a repo, package or script goes public. Other people will run it on systems nobody tested.

## Working through the findings

- Fix errors first, then look at the risks. Notes need no action.
- Use the fix the finding names. Keep the behaviour the same on the system where the code already works.
- Do not make a finding go away by narrowing what the project supports. Adding `"os"` to package.json or `targets` to `.womm.json` is the user's decision. Ask before doing it.
- `--fix` changes only four things: line endings of scripts, executable bits in git, missing `#!` lines in bin files, and it writes the `.gitattributes` lines. Tell the user which files it touched.
- Run womm again after fixing. Stop when no errors are left, and list any remaining risks in one line each.
- If a finding is wrong, silence that one line with a comment and say why: `womm-ignore-next-line <rule id>` above it, or `womm-ignore <rule id>` on it. Do not turn a whole check off to hide one line.

## Say exactly what was checked

- womm reads code. It does not run it. "womm found nothing" is the claim you can make. "It works on Windows" is not.
- Name the system you ran the code on. Never say a thing was tested on a system it was not run on.
- The proof is CI on all three systems. If womm reports `ci/untested-os`, tell the user which system their CI skips and offer the matrix.

## Habits that keep new code portable

Write it this way the first time and womm stays quiet.

### package.json scripts

These run in cmd.exe on Windows.

- No `NAME=value command`. Use `cross-env NAME=value command`.
- No `rm -rf`, `cp -r`, `mkdir -p`, `mv`, `touch`, `export`. Use a small Node script, or `rimraf` and `shx`.
- Double quotes, never single: `"eslint \"src/**/*.js\""`. Quote every glob.
- No `./script.sh`, no `$VAR`, no `;` between commands, no `&` to run in the background, no `/dev/null`.

### Node

- `fileURLToPath(import.meta.url)` or `import.meta.dirname`, never `new URL(import.meta.url).pathname`.
- `await import(pathToFileURL(file).href)` for a path on disk.
- `spawn('npm', ...)` fails on Windows, where npm is `npm.cmd`. Pass `{ shell: true }` or use `cross-spawn` or `execa`.
- `execFileSync('git', ['commit', '-m', msg])` with an array, not one command string with single quotes.
- `os.homedir()` and `os.tmpdir()`, not `process.env.HOME` and `/tmp`.
- `path.join()` to build paths, `path.sep` or a normalised path to split them, `path.delimiter` for PATH.
- No `:` in file names: `new Date().toISOString().replace(/[:.]/g, '-')`.

### Python

- `open(path, encoding="utf-8")`. Windows does not default to UTF-8 before Python 3.15.
- `subprocess.run(["git", "status"])` as a list. A single string only works on Windows.
- `sys.executable` instead of `"python3"`, `pathlib.Path` instead of string paths, `Path.home()` instead of `os.environ["HOME"]`.
- `if __name__ == "__main__":` around anything that starts a `multiprocessing` pool.
- `open(path, "w", newline="")` for the `csv` module.

### Shell scripts

- `#!/usr/bin/env bash` if the script uses arrays, `[[ ]]`, `source` or `set -o pipefail`. `#!/bin/sh` is dash on Debian and Ubuntu.
- macOS ships bash 3.2 and BSD tools: no associative arrays, no `${x,,}`, no `mapfile`, no `grep -P`, no `date -d`, no `stat -c`, and `sed -i` needs a suffix (`sed -i.bak ... && rm file.bak`).

### Files and git

- Add `.gitattributes` with `* text=auto eol=lf`, so scripts do not arrive with CRLF.
- Set the executable bit in git: `git update-index --chmod=+x script.sh`.
- Match upper and lower case exactly in imports and links. Linux is case sensitive, the other two are not.
- No `< > : " | ? *` in file names, no `CON`, `AUX`, `NUL`, `PRN`, and no two names that differ only by case.

### CI and Docker

- A `run:` step on a Windows runner uses PowerShell. Add `shell: bash` when the step is written for bash.
- Test on `ubuntu-latest`, `windows-latest` and `macos-latest`.
- `host.docker.internal` needs `extra_hosts: ["host.docker.internal:host-gateway"]` on Linux.
