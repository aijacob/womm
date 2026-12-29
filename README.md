<p align="center">
  <a href="https://aijacob.github.io/womm/"><img src="https://raw.githubusercontent.com/aijacob/womm/main/docs/assets/social.png" width="860" alt="It works on your machine. Three rubber stamps: macOS clear, Windows breaks, Linux breaks. womm finds what breaks on the other two."></a>
</p>

<h1 align="center">womm: check that your code works on Windows, macOS and Linux</h1>

<p align="center">
  <a href="https://github.com/aijacob/womm/actions/workflows/ci.yml"><img src="https://github.com/aijacob/womm/actions/workflows/ci.yml/badge.svg?branch=main" alt="Test status"></a>
  <a href="https://www.npmjs.com/package/works-on-mine"><img src="https://img.shields.io/npm/v/works-on-mine?color=2238c9" alt="npm version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache_2.0-2238c9" alt="Apache 2.0 licence"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/runtime_dependencies-0-2238c9" alt="No runtime dependencies"></a>
  <a href="https://github.com/aijacob/womm/stargazers"><img src="https://img.shields.io/github/stars/aijacob/womm?color=2238c9" alt="GitHub stars"></a>
</p>

<p align="center">
  <a href="https://aijacob.github.io/womm/"><b>Try it in the browser</b></a> &nbsp;|&nbsp;
  <a href="#quick-start">Quick start</a> &nbsp;|&nbsp;
  <a href="#errors-it-explains">Errors it explains</a> &nbsp;|&nbsp;
  <a href="#what-it-checks">What it checks</a> &nbsp;|&nbsp;
  <a href="#github-action">GitHub Action</a> &nbsp;|&nbsp;
  <a href="#questions">Questions</a>
</p>

**womm ("works on my machine") is a free, open source cross-platform checker.** It reads a project and lists what will break on Windows, macOS or Linux before someone else finds out. Each finding gives the file, the line, the reason and the fix. It covers npm scripts, JavaScript, TypeScript, Python, shell scripts, Makefiles, Docker and GitHub Actions.

- You don't need the other machines. womm is a static checker, so a Mac can check for Windows and a Linux server can check for both.
- Paste an error somebody sent you and it names the cause, then shows where that pattern sits in your project.
- It runs in a browser, a terminal, a pull request, a pre-commit hook or a coding agent.
- Your code stays with you. The command line makes no network requests of its own.

## Quick start

With Node.js 20 or newer, run this in a project folder:

```bash
npx works-on-mine
```

Or open **[aijacob.github.io/womm](https://aijacob.github.io/womm/)** and paste a public GitHub repo, drop a folder, or paste an error. A dropped folder is read in the tab and never uploaded.

[![The womm web page checking a sample project that breaks on Windows, macOS and Linux](https://raw.githubusercontent.com/aijacob/womm/main/docs/assets/womm-page.png)](https://aijacob.github.io/womm/)

Here are three of the 27 things it says about [`examples/broken-app`](examples/broken-app), a small project that works on exactly one machine, and its verdict:

```text
package.json
    9  error  Script "build": "NODE_ENV=production ..." sets a variable in Unix shell syntax. cmd.exe answers "'NODE_ENV' is not recognized as an internal or external command".
              > NODE_ENV=production node build.mjs
              fix: cross-env NODE_ENV=production ...
              npm/inline-env  breaks Windows

scripts/release.sh
    3  error  `sed -i` without a suffix is the GNU form. The sed on macOS takes the next argument as a backup suffix and fails with "invalid command code".
              > sed -i "s/0.0.0/$1/" package.json
              fix: sed -i.bak 's/a/b/' file && rm file.bak
              sh/sed-in-place  breaks macOS

src/index.js
    1  error  The import says "./Utils/greet.js" but the file on disk is "./utils/greet.js" ("Utils" vs "utils"). It resolves on Windows and macOS and fails on Linux.
              fix: Make the import match the file name exactly. To rename a file by case only, use `git mv -f Old.js old.js`.
              refs/import-case  breaks Linux

  FAIL  Windows  13 problems will break it, 5 more at risk
  FAIL  macOS    6 problems will break it, 2 more at risk
  FAIL  Linux    5 problems will break it, 4 more at risk
```

The exit code is 1 when something will break, so it can stop a commit or a pull request.

## Errors it explains

Somebody sends you an error you can't reproduce. Give it to `womm explain`:

```bash
npx works-on-mine explain "'NODE_ENV' is not recognized as an internal or external command"
```

It knows more than 300 messages. These are some of the common ones:

| The error | Where it shows up | What causes it |
| --- | --- | --- |
| `'NODE_ENV' is not recognized as an internal or external command` | Windows | [`NAME=value command` in an npm script](docs/rules.md#npminline-env) |
| `'rm' is not recognized as an internal or external command` | Windows | [A Unix command in an npm script](docs/rules.md#npmposix-command) |
| `Error: spawn npm ENOENT` | Windows | [`spawn('npm')`, where npm is really `npm.cmd`](docs/rules.md#jsspawn-shim) |
| `ERR_UNSUPPORTED_ESM_URL_SCHEME` | Windows | [`import()` of an absolute path](docs/rules.md#jsesm-import-path) |
| `UnicodeDecodeError: 'charmap' codec can't decode byte` | Windows | [Python `open()` without `encoding=`](docs/rules.md#pyopen-encoding) |
| `ModuleNotFoundError: No module named 'fcntl'` | Windows | [A Python module that only Unix has](docs/rules.md#pyplatform-import) |
| `$'\r': command not found`, `bad interpreter` | macOS, Linux | [A script saved with Windows (CRLF) line endings](docs/rules.md#gitcrlf-script) |
| `sed: 1: "file": extra characters at the end of p command` | macOS | [`sed -i` without a backup suffix](docs/rules.md#shsed-in-place) |
| `Module not found: Can't resolve './components/button'` | Linux | [Upper and lower case that don't match the file name](docs/rules.md#refsimport-case) |
| `sh: 1: [[: not found` | Linux | [Bash syntax under `#!/bin/sh`](docs/rules.md#shbashism-in-sh) |

## What it checks

74 checks in 12 groups, each with a link to its source. The full list is in [docs/rules.md](docs/rules.md).

| Group | Examples of what breaks |
| --- | --- |
| File and folder names | `aux.js` and `con.ts` cannot be checked out on Windows. `Readme.md` next to `README.md` collide on Windows and macOS. |
| Line endings and file modes | A shell script with CRLF endings. A script that is run as `./build.sh` but stored in git without the executable bit. |
| package.json scripts | `rm -rf`, `NODE_ENV=production`, single quotes, `./script.sh`, `$npm_package_version`, `&` and `;`, all read by cmd.exe on Windows. |
| Dependencies and lockfiles | `fsevents` or `@esbuild/linux-x64` as a normal dependency. A lockfile that only holds the binaries for the machine that wrote it. |
| Upper and lower case in paths | `import './Utils/greet.js'` when the file is `utils/greet.js`. Fine on Windows and macOS, missing on Linux. |
| Paths from one machine | `/Users/priya/project` or `D:\data` in code or config. |
| JavaScript and TypeScript | `new URL(import.meta.url).pathname`, `spawn('npm')`, `import(path.resolve(...))`, `process.env.HOME`, `/tmp`, timestamps with `:` in file names. |
| Python | `open()` without `encoding=`, `import fcntl`, `subprocess.run("git status")`, `os.environ["HOME"]`, `multiprocessing` without the main guard. |
| Shell | `sed -i` without a suffix, `grep -P`, `date -d`, `readarray` and `${x,,}` on the bash 3.2 that macOS ships, `[[ ]]` under `#!/bin/sh`. |
| Makefiles | `.ONESHELL`, `$(file ...)` and other features newer than the GNU Make 3.81 on macOS. |
| Docker | `host.docker.internal` and `network_mode: host`, which behave differently on Docker Desktop and on Linux. |
| GitHub Actions | A bash-style `run:` step on a Windows runner, where PowerShell runs it. `apt-get` in a job that also runs on macOS. |

It reads GitHub Actions matrices and `if:` conditions, so a step that only runs on Linux isn't reported for Windows. It skips test fixtures, vendored code and code that already checks `process.platform`.

## Command line

The npm package is called `works-on-mine`, and the command it installs is `womm`:

```bash
npm install -g works-on-mine
```

```text
womm [folder]                check a project
womm explain "<error text>"  say what causes an error, and where it is in this project
womm --fix                   repair line endings, executable bits and missing #! lines
womm --os windows,linux      only the systems you support
womm --changed origin/main   only files changed since a ref
womm rules js/spawn-shim     read about one check
```

Reports come as `--format text`, `json`, `sarif`, `markdown` or `github`. `womm --help` lists the rest.

## GitHub Action

It marks the lines in the pull request and writes a summary.

```yaml
name: womm
on: [push, pull_request]
jobs:
  womm:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: aijacob/womm@v1
```

Inputs: `path`, `os`, `fail-on` (`error`, `warn` or `never`), `changed` and `sarif` (a file name, for GitHub code scanning).

## pre-commit hook

```yaml
repos:
  - repo: https://github.com/aijacob/womm
    rev: v1.0.0
    hooks:
      - id: womm
```

## Coding agents

An agent writes code on one system and you run it on another. The skill tells it to check before it says the work is done, and to stop claiming a system it never ran on.

```bash
npx skills add aijacob/womm
```

Or as a plugin:

```text
/plugin marketplace add aijacob/womm
/plugin install womm@womm
```

## JavaScript API

```js
import { check } from 'works-on-mine'; // npm install works-on-mine

const result = await check('.', { targets: ['windows', 'linux'] });
console.log(result.summary.perOs.windows.verdict); // "breaks", "risky" or "ok"
```

## Settings

`womm init` writes a starter `.womm.json`. The same keys work under `"womm"` in package.json.

```json
{
  "targets": ["windows", "linux"],
  "ignore": ["legacy/**"],
  "rules": { "py/open-encoding": "off", "sh": "warn" }
}
```

If package.json already says `"os": ["darwin", "linux"]`, womm checks those systems only.

To silence one line, say so above it:

```js
// womm-ignore-next-line js/hardcoded-path
const socket = '/tmp/app.sock';
```

In an existing project, record what is there today and fail only on new problems:

```bash
womm --write-baseline .womm-baseline.json
womm --baseline .womm-baseline.json
```

`womm --badge` prints a badge that names the systems with no known problems.

## Questions

### How do I check that my code works on Windows without a Windows machine?

Run `npx works-on-mine --os windows` in the project, or paste the repo into [the web page](https://aijacob.github.io/womm/). womm reads the code for patterns that are known to fail on Windows, so it doesn't need to run there. To prove that it works, add `windows-latest` to your GitHub Actions matrix as well.

### Why does my npm script work on Mac but not on Windows?

npm runs scripts with `/bin/sh` on macOS and Linux, and with `cmd.exe` on Windows. `cmd.exe` has no `rm` or `cp`, can't read `NODE_ENV=production command`, and passes single quotes to the program as text. Use `cross-env` for variables, `rimraf` or `shx` for file commands, and double quotes.

### Why does an import work on my laptop and fail on Linux or in CI?

Windows and macOS ignore upper and lower case in file names by default, and Linux doesn't. `import './Button'` finds `button.js` on a Mac and fails in a Linux container. womm compares every import, link and asset path with the real file name.

### What does "bad interpreter" or `$'\r': command not found` mean?

The script was saved or checked out with Windows line endings. Add `* text=auto eol=lf` to `.gitattributes`, or let `womm --fix` convert the file and write those lines.

### Can womm fix the problems it finds?

`womm --fix` repairs line endings, executable bits in git and missing `#!` lines, because those are safe to change. For the rest it tells you what to write.

### How is it different from ShellCheck or ESLint?

[ShellCheck](https://www.shellcheck.net/) finds bugs in shell scripts and ESLint finds them in JavaScript. womm only looks at what differs between operating systems, across the whole repo: file names, line endings, package.json, lockfiles, Dockerfiles and CI as well as code. [scriptspect](https://www.npmjs.com/package/scriptspect) does a similar job for package.json scripts alone.

### Does it need an account or an API key?

No. It is Apache 2.0 licensed and there is no AI model behind it. The same input always gives the same report.

## How often is it wrong?

Before release womm was run on 60 well-known repositories, from express and vite to flask and redis. The list and the numbers per repo are in [docs/corpus.md](docs/corpus.md), and `node scripts/corpus.mjs <folder>` repeats the run on your own clones.

- 277 findings in total. 131 are errors, 102 are risks and 44 are notes.
- 32 of the 60 repos have no error. Five have no finding at all.
- 26 of the 28 repos with an error have one on Windows. Most are in package.json scripts written for a Unix shell, so `npm test` or `npm run build` fails there for a contributor on Windows. The published package is usually fine.
- Every error outside two repos was reviewed one by one before release, and the false alarms that review found became tests. The two were sampled: nvm, which is Unix-only by design, and socket.io, where 37 errors share a few causes.
- The whole run takes about a minute. The largest repo, with 124,000 files, takes under 9 seconds.

A finding is a pattern that is known to fail, not a confirmed bug in that project. Many of these projects build on Unix on purpose.

## What it cannot tell you

- **It reads code and does not run it.** Nothing here proves that a project works. A clean report is a good sign. The proof is CI on all three systems, and womm tells you when your CI skips a system it found problems for.
- **The Windows and macOS facts come from documentation and from the error messages people report**, each linked from its check. womm's own tests run on all three systems in CI. They test that womm finds a pattern, not that the pattern fails on your machine.
- **It knows some languages better than others.** JavaScript, TypeScript, Python, shell, Make, Docker and GitHub Actions have their own checks. Everything else gets the file name, line ending, case and path checks.
- **The web page reads up to 500 files of a public repo** and says so when it stops. The command line reads everything.

If womm is wrong about your code, [open an issue](https://github.com/aijacob/womm/issues) with the line that fooled it. That is the most useful report there is.

## Privacy

The command line makes no network requests. The web page is one file with no trackers and nothing loaded from other sites. It contacts GitHub only when you ask it to check a repo, and its security policy blocks every other address. A folder you drop is read in the tab and never leaves it.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). A new check needs a source for its claim, a case that must be found and a case that must stay quiet. If womm saved you a "works for me" reply, a star helps other people find it.

## Licence

[Apache 2.0](LICENSE). Made by [Athul Iyju Jacob](https://athuliyjujacob.com) at [Old Port Solutions](https://oldport.ae).

**Using womm in your own project?** If you share it or something built on it, keep the [NOTICE](https://github.com/aijacob/womm/blob/main/NOTICE) file with it, as the licence asks. A visible credit is optional and always welcome:

```md
[![Made with womm](https://img.shields.io/badge/made_with-womm-2238c9)](https://github.com/aijacob/womm)
```
