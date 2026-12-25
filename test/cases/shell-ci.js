import { pkg, workflow, MATRIX3 } from '../helpers.js';

const bash = (body) => ({ 'scripts/release.sh': { text: '#!/usr/bin/env bash\nset -euo pipefail\n' + body, mode: '100755' } });
const sh = (body) => ({ 'scripts/setup.sh': { text: '#!/bin/sh\nset -e\n' + body, mode: '100755' } });
const make = (body) => ({ Makefile: body });
const scripts = (s) => ({ 'package.json': pkg({ scripts: s }) });
const UBUNTU = 'runs-on: ubuntu-latest';

export default [
  {
    rule: 'sh/sed-in-place',
    bad: [
      { name: 'GNU form in a script', files: bash("sed -i 's/1.0.0/1.1.0/' package.json\n"), breaks: ['macos'], line: 3 },
      { name: 'GNU form in an npm script', files: scripts({ bump: "sed -i 's/dev/prod/' .env" }), breaks: ['macos'], severity: 'error' },
      { name: 'sed -i -e', files: make("bump:\n\tsed -i -e 's/a/b/' version.txt\n"), match: /file-e/ },
      { name: 'macOS form', files: bash("sed -i '' 's/1.0.0/1.1.0/' package.json\n"), breaks: ['linux'] },
      { name: 'macOS form with a separate suffix', files: bash("sed -i .bak 's/a/b/' notes.txt\n"), breaks: ['linux'] },
    ],
    good: [
      { name: 'attached suffix works on both', files: bash("sed -i.bak 's/1.0.0/1.1.0/' package.json && rm package.json.bak\n") },
      { name: 'no -i', files: bash("sed 's/a/b/' in.txt > out.txt\nsed -n '1p' file\n") },
      { name: 'each form behind a uname check', files: bash('if [ "$(uname)" = "Darwin" ]; then\n  sed -i \'\' \'s/a/b/\' f\nelse\n  sed -i \'s/a/b/\' f\nfi\n') },
      { name: 'a Linux-only install script', files: { 'scripts/install-linux.sh': "#!/bin/bash\nsed -i 's/a/b/' /etc/demo.conf\n" } },
    ],
  },
  {
    rule: 'sh/gnu-option',
    bad: [
      { name: 'grep -P', files: bash("version=$(grep -oP '\"version\": \"\\K[^\"]+' package.json)\n"), match: /grep -P/ },
      { name: 'date -d', files: bash('yesterday=$(date -d "yesterday" +%F)\n'), match: /date -d/ },
      { name: 'stat -c', files: bash('size=$(stat -c %s build.zip)\n') },
      { name: 'head -n -1', files: bash('head -n -1 data.csv > trimmed.csv\n') },
      { name: 'find without a folder', files: bash("find -name '*.tmp' -delete\n") },
      { name: 'long option on a BSD tool', files: make('dirs:\n\tmkdir --parents build/out\n'), match: /mkdir --parents/ },
      { name: 'cp -t', files: bash('cp -t dist a.txt b.txt\n') },
      { name: 'xargs -d', files: bash("ls | xargs -d '\\n' rm\n") },
    ],
    good: [
      { name: 'portable forms', files: bash("grep -E '^v[0-9]+' tags.txt\ndate +%F\nfind . -name '*.tmp' -delete\nhead -n 5 data.csv\nmkdir -p build/out\ncp a.txt b.txt dist/\n") },
      { name: 'guarded by uname', files: bash('if [ "$(uname -s)" = "Linux" ]; then\n  size=$(stat -c %s build.zip)\nfi\n') },
      { name: 'a guard many lines above', files: bash('case "$OSTYPE" in\n  linux*)\n    a=1\n    b=2\n    c=3\n    d=4\n    e=5\n    f=6\n    g=7\n    h=8\n    i=9\n    size=$(stat -c %s build.zip)\n    ;;\nesac\n') },
      { name: 'trying one form and falling back', files: bash('size=$(stat -c %s f 2>/dev/null || stat -f %z f)\nif date -d yesterday >/dev/null 2>&1; then gnu=1; fi\n') },
      { name: 'in a Dockerfile, which is always Linux', files: { Dockerfile: 'FROM debian:12\nRUN date -d "yesterday" +%F && grep -P "x" /etc/hosts\n' } },
      { name: 'long options on tools that have them everywhere', files: bash('git log --oneline\ncurl --silent --fail https://example.com\nnode --version\n') },
      { name: 'a long option that belongs to the command xargs runs', files: bash('cat pkgs.txt | xargs npm install --global --quiet\n') },
    ],
  },
  {
    rule: 'sh/bsd-option',
    bad: [
      { name: 'date -v', files: bash('yesterday=$(date -v-1d +%F)\n'), breaks: ['linux'] },
      { name: 'stat -f format', files: bash('size=$(stat -f "%z" build.zip)\n') },
      { name: 'tail -r', files: bash('tail -r history.log\n') },
    ],
    good: [{ name: 'portable forms', files: bash('date +%s\nstat build.zip\ntail -n 20 history.log\n') }],
  },
  {
    rule: 'sh/missing-command',
    bad: [
      { name: 'timeout in an npm script', files: scripts({ smoke: 'timeout 30 node server.js' }), breaks: ['macos'] },
      { name: 'nproc in a Makefile', files: make('build:\n\tmake -j$$(nproc) all\n'), breaks: ['macos'] },
      { name: 'pbcopy in an npm script', files: scripts({ copy: 'node print-token.js | pbcopy' }), breaks: ['linux'] },
    ],
    good: [
      { name: 'checked with command -v first', files: bash('if command -v timeout >/dev/null; then\n  timeout 30 node server.js\nfi\n') },
      { name: 'portable commands', files: bash('sleep 1\ngetconf _NPROCESSORS_ONLN\n') },
      { name: 'a macOS-only script', files: { 'scripts/macos-setup.sh': '#!/bin/bash\ndefaults write com.apple.dock autohide -bool true\n' } },
      { name: 'a loose script built on macOS system tools', files: bash('osascript -e \'display notification "done"\'\ncat token.txt | pbcopy\n') },
      { name: 'a CI helper that only Linux runners call', files: { '.github/scripts/cores.sh': '#!/bin/bash\necho "$(nproc)"\n', '.github/workflows/ci.yml': workflow(UBUNTU, '      - run: bash .github/scripts/cores.sh\n') } },
    ],
  },
  {
    rule: 'sh/bash4-on-macos',
    bad: [
      { name: 'associative array', files: bash('declare -A ports\nports[web]=3000\n'), line: 3 },
      { name: 'mapfile', files: bash('mapfile -t files < list.txt\n') },
      { name: 'lowercase expansion', files: bash('name="${1,,}"\n'), match: /case conversion/ },
      { name: 'globstar', files: bash('shopt -s globstar\nfor f in src/**/*.js; do echo "$f"; done\n') },
    ],
    good: [
      { name: 'bash 3.2 syntax', files: bash('name=$(printf "%s" "$1" | tr "[:upper:]" "[:lower:]")\nfiles=()\nwhile IFS= read -r line; do files+=("$line"); done < list.txt\n') },
      { name: 'checks the version itself', files: bash('if (( BASH_VERSINFO[0] < 4 )); then echo "need bash 4"; exit 1; fi\ndeclare -A ports\n') },
      { name: 'workflow step that only runs on Linux', files: { '.github/workflows/ci.yml': workflow(UBUNTU, '      - run: |\n          declare -A m\n          m[a]=1\n') } },
    ],
  },
  {
    rule: 'sh/bashism-in-sh',
    bad: [
      { name: '[[ ]] under #!/bin/sh', files: sh('if [[ -f .env ]]; then echo yes; fi\n'), line: 3 },
      { name: 'source in an npm script', files: scripts({ start: 'source .env && node server.js' }), match: /source/ },
      { name: '[[ in a Makefile recipe', files: make('check:\n\tif [[ -d dist ]]; then echo ok; fi\n') },
      { name: 'source in a Debian-based Dockerfile', files: { Dockerfile: 'FROM node:22\nRUN source /etc/profile && npm ci\n' } },
      { name: 'echo -e', files: sh('echo -e "a\\tb"\n'), match: /echo -e/ },
      { name: 'arrays', files: sh('files=(a b c)\n'), match: /array/ },
      { name: 'substring and replace expansions', files: sh('first="${name:0:1}"\nsafe="${path//\\//_}"\n'), match: /parameter expansion/ },
      { name: 'pipefail', files: sh('set -o pipefail\n') },
    ],
    good: [
      { name: 'the same code under #!/bin/bash', files: { 'x.sh': '#!/bin/bash\nif [[ -f .env ]]; then source .env; fi\nfiles=(a b)\n' } },
      { name: 'POSIX sh', files: sh('if [ -f .env ]; then . ./.env; fi\nprintf "a\\tb\\n"\n') },
      { name: 'bash-looking text inside strings', files: sh('BEGIN="# >>> BEGIN section <<<"\nif [ -z "$(echo "$x" | grep "<type>(A|AAAA)</type>")" ]; then echo none; fi\necho \'files=(a b) and {1..3}\'\n') },
      { name: 'POSIX parameter defaults', files: sh('PORT="${PORT:-8080}"\n: "${HOME:?not set}"\nname="${1:-world}"\nx="${A:+yes}"\n') },
      { name: 'a variable that the Dockerfile defines', files: { Dockerfile: 'FROM node:22\nARG UID=1000\nRUN if [ $UID -ne 0 ]; then echo user; fi\n' } },
      { name: 'Makefile that sets SHELL to bash', files: make('SHELL := /bin/bash\ncheck:\n\tif [[ -d dist ]]; then echo ok; fi\n') },
      { name: 'Alpine image (ash accepts [[ ]])', files: { Dockerfile: 'FROM node:22-alpine\nRUN if [[ -f x ]]; then echo ok; fi\n' } },
      { name: 'Dockerfile that switches SHELL', files: { Dockerfile: 'FROM node:22\nSHELL ["/bin/bash", "-c"]\nRUN source /etc/profile && npm ci\n' } },
    ],
  },

  {
    rule: 'make/needs-newer-make',
    bad: [
      { name: '.ONESHELL', files: make('.ONESHELL:\nbuild:\n\tcd src\n\tnpm run build\n'), line: 1 },
      { name: 'shell assignment', files: make('VERSION != git describe --tags\nall:\n\techo $(VERSION)\n'), match: /!=/ },
      { name: 'grouped targets', files: make('a.js b.js &: src.ts\n\ttsc src.ts\n') },
    ],
    good: [
      { name: 'make 3.81 syntax', files: make('VERSION := $(shell git describe --tags)\nall: build\n\nbuild:\n\tcd src && npm run build\n') },
      { name: 'a != inside a recipe', files: make('check:\n\tif [ "$$A" != "b" ]; then echo no; fi\n') },
    ],
  },

  {
    rule: 'docker/host-docker-internal',
    bad: [{ name: 'compose env without extra_hosts', files: { 'docker-compose.yml': 'services:\n  api:\n    build: .\n    environment:\n      DATABASE_URL: postgres://app@host.docker.internal:5432/app\n' }, line: 5 }],
    good: [
      { name: 'with host-gateway', files: { 'docker-compose.yml': 'services:\n  api:\n    build: .\n    extra_hosts:\n      - "host.docker.internal:host-gateway"\n    environment:\n      DATABASE_URL: postgres://app@host.docker.internal:5432/app\n' } },
      { name: 'not used', files: { 'docker-compose.yml': 'services:\n  api:\n    build: .\n' } },
    ],
  },
  {
    rule: 'docker/host-network',
    bad: [{ name: 'network_mode: host', files: { 'compose.yaml': 'services:\n  api:\n    image: demo\n    network_mode: host\n' }, line: 4 }],
    good: [{ name: 'published ports', files: { 'compose.yaml': 'services:\n  api:\n    image: demo\n    ports:\n      - "3000:3000"\n' } }],
  },

  {
    rule: 'ci/windows-default-shell',
    bad: [
      { name: 'export in a matrix job', files: { '.github/workflows/ci.yml': workflow(MATRIX3, '      - name: Build\n        run: |\n          export NODE_ENV=production\n          npm run build\n') }, match: /export/, line: 13 },
      { name: 'rm -rf', files: { '.github/workflows/ci.yml': workflow(MATRIX3, '      - run: rm -rf dist && npm run build\n') }, match: /Remove-Item/ },
      { name: 'backslash continuation', files: { '.github/workflows/ci.yml': workflow(MATRIX3, '      - run: |\n          cmake -S . -B build \\\n            -DCMAKE_BUILD_TYPE=Release\n') }, match: /backtick/ },
      { name: '$GITHUB_OUTPUT', files: { '.github/workflows/ci.yml': workflow('runs-on: windows-latest', '      - id: v\n        run: echo "version=1.2.3" >> $GITHUB_OUTPUT\n') }, match: /env:GITHUB_OUTPUT/ },
      { name: 'if [ ... ]', files: { '.github/workflows/ci.yml': workflow(MATRIX3, '      - run: |\n          if [ -f package-lock.json ]; then\n            npm ci\n          fi\n') } },
    ],
    good: [
      { name: 'shell: bash on the step', files: { '.github/workflows/ci.yml': workflow(MATRIX3, '      - shell: bash\n        run: |\n          export NODE_ENV=production\n          rm -rf dist\n') } },
      { name: 'defaults.run.shell', files: { '.github/workflows/ci.yml': workflow(MATRIX3, '      - run: rm -rf dist\n', 'defaults:\n  run:\n    shell: bash\n') } },
      { name: 'Linux only', files: { '.github/workflows/ci.yml': workflow(UBUNTU, '      - run: export A=1 && rm -rf dist\n') } },
      { name: 'step skipped on Windows', files: { '.github/workflows/ci.yml': workflow(MATRIX3, "      - if: runner.os != 'Windows'\n        run: rm -rf dist\n") } },
      { name: 'commands that work in both shells', files: { '.github/workflows/ci.yml': workflow(MATRIX3, '      - run: npm ci\n      - run: npm test -- --coverage\n      - run: node --version && npm run build\n') } },
      { name: 'PowerShell written on purpose', files: { '.github/workflows/ci.yml': workflow('runs-on: windows-latest', '      - run: |\n          $env:NODE_ENV = "production"\n          Remove-Item -Recurse -Force dist\n          echo "v=1" >> $env:GITHUB_OUTPUT\n') } },
    ],
  },
  {
    rule: 'ci/os-specific-step',
    bad: [
      { name: 'apt-get in a three OS matrix', files: { '.github/workflows/ci.yml': workflow(MATRIX3, '      - shell: bash\n        run: sudo apt-get install -y libvips-dev\n') }, breaks: ['macos', 'windows'] },
      { name: 'brew on a Windows runner', files: { '.github/workflows/ci.yml': workflow('runs-on: ${{ matrix.os }}\n    strategy:\n      matrix:\n        os: [macos-latest, windows-latest]', '      - shell: bash\n        run: brew install pkg-config\n') }, breaks: ['windows'] },
    ],
    good: [
      { name: 'guarded with if', files: { '.github/workflows/ci.yml': workflow(MATRIX3, "      - if: runner.os == 'Linux'\n        run: sudo apt-get install -y libvips-dev\n") } },
      { name: 'guarded inside the script', files: { '.github/workflows/ci.yml': workflow(MATRIX3, '      - shell: bash\n        run: |\n          if [ "$RUNNER_OS" == "Linux" ]; then\n            sudo apt-get install -y libvips-dev\n          fi\n') } },
      { name: 'Linux only job', files: { '.github/workflows/ci.yml': workflow(UBUNTU, '      - run: sudo apt-get update && sudo apt-get install -y jq\n') } },
    ],
  },
];
