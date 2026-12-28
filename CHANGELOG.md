# Changelog

## Unreleased

- The licence is now Apache 2.0 instead of MIT, with a NOTICE file that credits Athul Iyju Jacob. Versions already released stay under MIT.

## 1.0.0

- 74 checks in 12 groups: file names, line endings and file modes, package.json scripts, dependencies and lockfiles, upper and lower case in paths, paths from one machine, JavaScript and TypeScript, Python, shell, Makefiles, Docker and GitHub Actions.
- `womm explain` matches an error message from another machine to its cause and to the lines in the project.
- `womm --fix` repairs line endings, executable bits in git and missing `#!` lines, and writes `.gitattributes`.
- Reports as text, JSON, SARIF, Markdown and GitHub annotations with a job summary.
- `--changed`, `--baseline` and `--write-baseline` for adopting it in an existing project.
- `.womm.json`, `womm-ignore` comments and a JSON Schema for editors.
- A web page that checks a public GitHub repo or a dropped folder in the browser.
- A GitHub Action, a pre-commit hook, and a skill and plugin for coding agents.
