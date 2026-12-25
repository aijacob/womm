# The test run on 60 well-known repositories

Before release, womm 1.0.0 was run on shallow clones of the default branch of these 60 repositories, taken on 25 December 2026. The point was to find false alarms, so the list mixes JavaScript, Python, shell, Go and C projects, large and small.

A finding is a pattern that is known to fail on some system. It is not a confirmed bug in that project, and many of these projects build on Unix on purpose. Most errors are in package.json scripts, which a contributor runs and a user of the published package never does.

Totals: 277 findings (131 errors, 102 risks, 44 notes). 28 repos have at least one error, 24 have risks only, 3 have notes only and 5 have nothing. No check crashed. The run took 67 seconds on one machine.

To repeat it, clone the repositories into one folder and run:

```
node scripts/corpus.mjs <folder>
```

| Repository | Errors | Risks | Notes | Systems with an error |
| --- | ---: | ---: | ---: | --- |
| [abi/screenshot-to-code](https://github.com/abi/screenshot-to-code) | 1 | 3 | 0 | Windows |
| [acmesh-official/acme.sh](https://github.com/acmesh-official/acme.sh) | 0 | 6 | 0 | none |
| [asdf-vm/asdf](https://github.com/asdf-vm/asdf) | 1 | 1 | 2 | Windows |
| [AUTOMATIC1111/stable-diffusion-webui](https://github.com/AUTOMATIC1111/stable-diffusion-webui) | 0 | 1 | 1 | none |
| [axios/axios](https://github.com/axios/axios) | 0 | 2 | 0 | none |
| [chalk/chalk](https://github.com/chalk/chalk) | 1 | 0 | 1 | Windows |
| [cli/cli](https://github.com/cli/cli) | 0 | 1 | 1 | none |
| [comfyanonymous/ComfyUI](https://github.com/comfyanonymous/ComfyUI) | 0 | 3 | 1 | none |
| [dylanaraps/neofetch](https://github.com/dylanaraps/neofetch) | 0 | 0 | 1 | none |
| [electron/forge](https://github.com/electron/forge) | 1 | 1 | 0 | Windows |
| [eslint/eslint](https://github.com/eslint/eslint) | 1 | 0 | 2 | Windows |
| [expressjs/express](https://github.com/expressjs/express) | 0 | 0 | 0 | none |
| [facebook/docusaurus](https://github.com/facebook/docusaurus) | 9 | 0 | 0 | Windows |
| [fastapi/fastapi](https://github.com/fastapi/fastapi) | 0 | 3 | 1 | none |
| [fastify/fastify](https://github.com/fastify/fastify) | 0 | 0 | 0 | none |
| [freeCodeCamp/devdocs](https://github.com/freeCodeCamp/devdocs) | 0 | 1 | 1 | none |
| [gohugoio/hugo](https://github.com/gohugoio/hugo) | 1 | 3 | 0 | Linux |
| [httpie/cli](https://github.com/httpie/cli) | 0 | 3 | 0 | none |
| [jqlang/jq](https://github.com/jqlang/jq) | 0 | 2 | 0 | none |
| [junegunn/fzf](https://github.com/junegunn/fzf) | 0 | 1 | 0 | none |
| [karpathy/nanoGPT](https://github.com/karpathy/nanoGPT) | 0 | 1 | 0 | none |
| [lint-staged/lint-staged](https://github.com/lint-staged/lint-staged) | 0 | 0 | 0 | none |
| [mochajs/mocha](https://github.com/mochajs/mocha) | 4 | 0 | 0 | Windows |
| [mrdoob/three.js](https://github.com/mrdoob/three.js) | 0 | 0 | 0 | none |
| [nestjs/nest](https://github.com/nestjs/nest) | 7 | 3 | 0 | Windows, Linux |
| [nodejs/node-gyp](https://github.com/nodejs/node-gyp) | 1 | 2 | 2 | Windows |
| [nvm-sh/nvm](https://github.com/nvm-sh/nvm) | 19 | 0 | 0 | Windows, Linux |
| [ohmyzsh/ohmyzsh](https://github.com/ohmyzsh/ohmyzsh) | 0 | 5 | 0 | none |
| [open-webui/open-webui](https://github.com/open-webui/open-webui) | 2 | 2 | 1 | Windows |
| [openai/whisper](https://github.com/openai/whisper) | 0 | 1 | 0 | none |
| [pallets/flask](https://github.com/pallets/flask) | 0 | 3 | 0 | none |
| [pnpm/pnpm](https://github.com/pnpm/pnpm) | 10 | 17 | 4 | Windows |
| [prettier/prettier](https://github.com/prettier/prettier) | 1 | 3 | 0 | Windows |
| [psf/black](https://github.com/psf/black) | 0 | 2 | 0 | none |
| [psf/requests](https://github.com/psf/requests) | 0 | 1 | 0 | none |
| [puppeteer/puppeteer](https://github.com/puppeteer/puppeteer) | 3 | 1 | 0 | Windows |
| [pyenv/pyenv](https://github.com/pyenv/pyenv) | 0 | 2 | 0 | none |
| [pytest-dev/pytest](https://github.com/pytest-dev/pytest) | 0 | 1 | 0 | none |
| [python-poetry/poetry](https://github.com/python-poetry/poetry) | 0 | 0 | 1 | none |
| [redis/redis](https://github.com/redis/redis) | 1 | 2 | 0 | Linux |
| [remy/nodemon](https://github.com/remy/nodemon) | 4 | 3 | 2 | Windows |
| [rollup/rollup](https://github.com/rollup/rollup) | 5 | 1 | 0 | Windows |
| [semantic-release/semantic-release](https://github.com/semantic-release/semantic-release) | 1 | 0 | 1 | Windows |
| [sindresorhus/execa](https://github.com/sindresorhus/execa) | 0 | 0 | 0 | none |
| [socketio/socket.io](https://github.com/socketio/socket.io) | 37 | 3 | 6 | Windows, macOS |
| [strapi/strapi](https://github.com/strapi/strapi) | 0 | 1 | 0 | none |
| [supabase/supabase-js](https://github.com/supabase/supabase-js) | 5 | 3 | 5 | Windows |
| [sveltejs/svelte](https://github.com/sveltejs/svelte) | 5 | 1 | 0 | Windows |
| [tailwindlabs/tailwindcss](https://github.com/tailwindlabs/tailwindcss) | 2 | 2 | 3 | Windows |
| [Textualize/rich](https://github.com/Textualize/rich) | 0 | 1 | 0 | none |
| [tj/commander.js](https://github.com/tj/commander.js) | 0 | 1 | 0 | none |
| [trekhleb/javascript-algorithms](https://github.com/trekhleb/javascript-algorithms) | 0 | 2 | 0 | none |
| [typicode/husky](https://github.com/typicode/husky) | 0 | 0 | 1 | none |
| [typicode/json-server](https://github.com/typicode/json-server) | 2 | 0 | 2 | Windows |
| [ultralytics/ultralytics](https://github.com/ultralytics/ultralytics) | 1 | 2 | 0 | Windows |
| [vitejs/vite](https://github.com/vitejs/vite) | 0 | 1 | 0 | none |
| [vuejs/core](https://github.com/vuejs/core) | 2 | 0 | 3 | Windows, Linux |
| [webpack/webpack](https://github.com/webpack/webpack) | 3 | 2 | 0 | Windows |
| [yargs/yargs](https://github.com/yargs/yargs) | 1 | 0 | 2 | Windows |
| [yt-dlp/yt-dlp](https://github.com/yt-dlp/yt-dlp) | 0 | 2 | 0 | none |

## What fired

| Check | Errors | Risks | Notes | Repositories |
| --- | ---: | ---: | ---: | ---: |
| [`git/eol-unpinned`](rules.md#giteol-unpinned) | 0 | 19 | 9 | 28 |
| [`npm/single-quotes`](rules.md#npmsingle-quotes) | 28 | 0 | 0 | 11 |
| [`npm/unquoted-glob`](rules.md#npmunquoted-glob) | 0 | 7 | 21 | 12 |
| [`npm/inline-env`](rules.md#npminline-env) | 21 | 0 | 0 | 5 |
| [`npm/posix-command`](rules.md#npmposix-command) | 18 | 2 | 0 | 10 |
| [`py/open-encoding`](rules.md#pyopen-encoding) | 0 | 17 | 0 | 17 |
| [`npm/dot-slash-command`](rules.md#npmdot-slash-command) | 17 | 0 | 0 | 6 |
| [`npm/unix-shell-script`](rules.md#npmunix-shell-script) | 14 | 0 | 0 | 3 |
| [`files/symlink`](rules.md#filessymlink) | 0 | 10 | 0 | 10 |
| [`js/shell-command`](rules.md#jsshell-command) | 0 | 9 | 0 | 3 |
| [`js/spawn-shim`](rules.md#jsspawn-shim) | 6 | 3 | 0 | 2 |
| [`ci/untested-os`](rules.md#ciuntested-os) | 0 | 0 | 8 | 7 |
| [`sh/gnu-option`](rules.md#shgnu-option) | 0 | 6 | 0 | 3 |
| [`js/eol-split`](rules.md#jseol-split) | 0 | 0 | 6 | 3 |
| [`npm/shell-vars`](rules.md#npmshell-vars) | 5 | 0 | 0 | 4 |
| [`js/posix-only-api`](rules.md#jsposix-only-api) | 3 | 2 | 0 | 1 |
| [`js/hardcoded-path`](rules.md#jshardcoded-path) | 0 | 5 | 0 | 1 |
| [`sh/bashism-in-sh`](rules.md#shbashism-in-sh) | 4 | 0 | 0 | 3 |
| [`npm/semicolon`](rules.md#npmsemicolon) | 4 | 0 | 0 | 3 |
| [`js/file-url-path`](rules.md#jsfile-url-path) | 4 | 0 | 0 | 3 |
| [`machine/home-path`](rules.md#machinehome-path) | 0 | 3 | 0 | 3 |
| [`py/shell-command`](rules.md#pyshell-command) | 1 | 2 | 0 | 3 |
| [`sh/missing-command`](rules.md#shmissing-command) | 2 | 1 | 0 | 3 |
| [`sh/sed-in-place`](rules.md#shsed-in-place) | 1 | 1 | 0 | 2 |
| [`py/posix-only-api`](rules.md#pyposix-only-api) | 1 | 1 | 0 | 2 |
| [`git/batch-lf`](rules.md#gitbatch-lf) | 0 | 2 | 0 | 2 |
| [`js/path-delimiter`](rules.md#jspath-delimiter) | 1 | 1 | 0 | 1 |
| [`js/exec-shell-syntax`](rules.md#jsexec-shell-syntax) | 0 | 2 | 0 | 2 |
| [`ci/windows-default-shell`](rules.md#ciwindows-default-shell) | 0 | 1 | 0 | 1 |
| [`py/platform-import`](rules.md#pyplatform-import) | 1 | 0 | 0 | 1 |
| [`py/hardcoded-path`](rules.md#pyhardcoded-path) | 0 | 1 | 0 | 1 |
| [`sh/bsd-option`](rules.md#shbsd-option) | 0 | 1 | 0 | 1 |
| [`sh/bash4-on-macos`](rules.md#shbash4-on-macos) | 0 | 1 | 0 | 1 |
| [`npm/background-amp`](rules.md#npmbackground-amp) | 0 | 1 | 0 | 1 |
| [`refs/asset-case`](rules.md#refsasset-case) | 0 | 1 | 0 | 1 |
| [`py/csv-newline`](rules.md#pycsv-newline) | 0 | 1 | 0 | 1 |
| [`files/long-path`](rules.md#fileslong-path) | 0 | 1 | 0 | 1 |
| [`make/needs-newer-make`](rules.md#makeneeds-newer-make) | 0 | 1 | 0 | 1 |
