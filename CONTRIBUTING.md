# Contributing

The most useful report is a line of real code that womm got wrong, in either direction. Open an issue with the line, the file type and what you expected.

## Setup

```
git clone https://github.com/aijacob/womm
cd womm
npm ci
npm test
```

Node 20 or newer. There are no runtime dependencies. The two development dependencies are `esbuild`, which builds the web page and the one-file tool for the skill, and `yaml`, which the YAML reader was checked against.

## How it is put together

- `src/core` is the engine. It never touches the file system or the network, so the same code runs on the command line and in the browser. It works on a `Repo`: a list of files and a way to read them.
- `src/core/rules` holds the checks, one file per group.
- `src/node` is the command line: reading a folder or a git repo, applying fixes, printing.
- `src/web` is the page. `npm run build` bundles it into `docs/index.html`.
- `test/cases` holds, for every check, code that must be found and code that must stay quiet.

## Adding or changing a check

A check needs four things, and the tests refuse it without them:

1. **A source.** A link to documentation or to the bug report that shows the behaviour. Put it in `refs`.
2. **A case that must be found** and **a case that must stay quiet**, in `test/cases`.
3. **A fix a person can apply**, in one sentence or one line of code.
4. **The messages the other machine prints**, in `symptoms`, so `womm explain` can find the check. Leave out anything generic such as "not found".

Then:

```
npm test                         every case, plus the command line and page loaders
npm run build                    regenerate docs/rules.md, schema.json, the skill's tool and the page
node cli/womm.js .               womm must pass its own check
node scripts/corpus.mjs <folder> optional: run it over a folder of cloned repos and read what changed
```

A check that fires on correct code costs more trust than a missed bug. When in doubt, make it a risk (`warn`) instead of an error, and stay quiet when the code already checks which system it is on.

## The page

`node scripts/check-page.cjs` clicks through `docs/index.html` in Chromium. It needs Playwright (`npm install --no-save playwright`, then `npx playwright install chromium`) and never contacts GitHub: requests are answered inside the test.

## Style

Commit generated files together with the change that caused them. In messages and docs use plain words and short sentences, with no dashes as punctuation. A message says what happens on which system and what the other machine prints.
