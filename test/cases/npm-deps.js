import { pkg } from '../helpers.js';

const scripts = (s, extra = {}) => ({ 'package.json': pkg({ scripts: s, ...extra }) });

const lock = (packages) => JSON.stringify({ name: 'demo', lockfileVersion: 3, requires: true, packages }, null, 2);
const ROLLUP_OPTIONAL = { '@rollup/rollup-darwin-arm64': '4.9.0', '@rollup/rollup-linux-x64-gnu': '4.9.0', '@rollup/rollup-win32-x64-msvc': '4.9.0', fsevents: '~2.3.2' };

export default [
  {
    rule: 'npm/unix-shell-script',
    bad: [
      { name: 'a for loop', files: scripts({ spec: 'for FILE in test/*.test.js; do mocha $FILE; done' }), n: 1, match: /shell loops or tests/ },
      { name: 'three Unix features at once', files: scripts({ test: "shell=$(basename -- $SHELL | sed 's/^-//'); make test-$shell" }), n: 1 },
      { name: 'if ... then', files: scripts({ test: 'npm run compile && if test "$BROWSERS" = "1" ; then npm run test:browser; else npm run test:node; fi' }) },
    ],
    good: [
      { name: 'one problem is reported as that problem', files: scripts({ clean: 'rm -rf dist' }) },
      { name: 'portable script', files: scripts({ build: 'tsc -p . && node scripts/copy.mjs' }) },
      { name: 'the word "for" inside quotes', files: scripts({ say: 'node -e "for (const a of [1]) console.log(a); if (a) then();"' }) },
    ],
  },
  {
    rule: 'npm/posix-command',
    bad: [
      { name: 'rm -rf', files: scripts({ clean: 'rm -rf dist' }), line: 5 },
      { name: 'cp after another command', files: scripts({ build: 'tsc && cp -r assets dist/assets' }), match: /"cp"/ },
      { name: 'export', files: scripts({ start: 'export PORT=3000 && node server.js' }) },
      { name: 'mkdir -p', files: scripts({ prep: 'mkdir -p build/out' }), match: /-p/ },
      { name: 'sh script', files: scripts({ release: 'sh ./release.sh' }) },
      { name: 'rm under Yarn 4, whose shell has no rm', files: scripts({ clean: 'rm -rf dist' }, { packageManager: 'yarn@4.5.0' }) },
      { name: 'postinstall of a published package', files: scripts({ postinstall: 'cp config.example.json config.json' }), match: /everyone who installs/ },
      { name: 'several commands are one finding', files: scripts({ build: 'rm -rf out && rollup -c && gzip -k out/main.js' }), n: 1, match: /"rm", "gzip" do not exist/ },
      { name: '|| true', files: scripts({ coverage: 'vitest run --coverage || true' }), severity: 'warn', match: /exit 0|still fails/ },
    ],
    good: [
      { name: 'rimraf', files: scripts({ clean: 'rimraf dist' }) },
      { name: 'plain node commands', files: scripts({ test: 'jest --coverage', build: 'tsc -p .', say: 'echo done', mk: 'mkdir build' }) },
      { name: 'rm under Bun, whose shell has it built in', files: scripts({ clean: 'rm -rf dist' }, { packageManager: 'bun@1.2.0' }) },
      { name: 'a dependency that provides the command', files: scripts({ copy: 'cp src/a.txt dist/' }, { devDependencies: { 'cp-cli': '^2.0.0' } }) },
      { name: 'a word inside quotes is not a command', files: scripts({ test: 'node -e "require(\'fs\').rmSync(\'dist\', { recursive: true })"' }) },
    ],
  },
  {
    rule: 'npm/inline-env',
    bad: [
      { name: 'NODE_ENV=production', files: scripts({ build: 'NODE_ENV=production webpack' }), match: /NODE_ENV/ },
      { name: 'after &&', files: scripts({ test: 'npm run lint && CI=true jest' }) },
    ],
    good: [
      { name: 'cross-env', files: scripts({ build: 'cross-env NODE_ENV=production webpack' }) },
      { name: 'an option with =', files: scripts({ build: 'webpack --mode=production' }) },
      { name: 'Yarn 4 understands it', files: scripts({ build: 'NODE_ENV=production webpack' }, { packageManager: 'yarn@4.5.0' }) },
    ],
  },
  {
    rule: 'npm/single-quotes',
    bad: [
      { name: 'quoted glob', files: scripts({ lint: "eslint 'src/**/*.js'" }) },
      { name: 'quoted text with spaces', files: scripts({ commit: "git commit -m 'release build'" }), match: /splits/ },
    ],
    good: [
      { name: 'escaped double quotes', files: scripts({ lint: 'eslint "src/**/*.js"' }) },
      { name: 'single quotes inside double quotes', files: scripts({ say: 'node -e "console.log(\'hi\')"' }) },
      { name: 'cross-env strips the quotes itself', files: scripts({ start: "cross-env NETLIFY=true CONTEXT='deploy-preview' node server.js" }) },
      { name: 'concurrently strips the quotes itself', files: scripts({ build: "concurrently -c green,blue 'npm:build:a' 'npm:build:b'" }) },
      { name: 'echo only prints them', files: scripts({ test: "echo 'No tests yet'" }) },
    ],
  },
  {
    rule: 'npm/unquoted-glob',
    bad: [
      { name: 'recursive glob', files: scripts({ test: 'mocha test/**/*.spec.js' }), match: /one level/ },
      { name: 'simple glob is a note', files: scripts({ copy: 'cpy src/*.json dist' }), severity: 'info' },
      { name: 'recursive glob is a warning', files: scripts({ lint: 'eslint lib/**/*.js' }), severity: 'warn' },
    ],
    good: [
      { name: 'quoted', files: scripts({ test: 'mocha "test/**/*.spec.js"' }) },
      { name: 'an option value is not a path', files: scripts({ test: 'jest --testPathPattern=*.spec.js', b: 'tsc -p .' }) },
      { name: 'script name patterns for run-p', files: scripts({ lint: 'run-p --continue-on-error lint:*', all: 'npm-run-all build:* --parallel watch:*' }) },
    ],
  },
  {
    rule: 'npm/shell-vars',
    bad: [
      { name: '$npm_package_version', files: scripts({ tag: 'git tag v$npm_package_version' }) },
      { name: 'command substitution', files: scripts({ stamp: 'node stamp.js $(git rev-parse HEAD)' }) },
    ],
    good: [
      { name: 'read inside node', files: scripts({ tag: 'node -p "process.env.npm_package_version"' }) },
      { name: 'a dollar inside single quotes is literal', files: scripts({ r: "replace '\\$VERSION' 1.0 file.txt" }) },
    ],
  },
  {
    rule: 'npm/semicolon',
    bad: [{ name: 'two commands', files: scripts({ both: 'node a.js; node b.js' }) }],
    good: [
      { name: '&&', files: scripts({ both: 'node a.js && node b.js' }) },
      { name: 'semicolon inside quotes', files: scripts({ x: 'node -e "a(); b()"' }) },
    ],
  },
  {
    rule: 'npm/background-amp',
    bad: [{ name: 'two watchers', files: scripts({ dev: 'tsc -w & nodemon dist/index.js' }) }],
    good: [
      { name: 'concurrently', files: scripts({ dev: 'concurrently "tsc -w" "nodemon dist/index.js"' }) },
      { name: '2>&1 is not a background job', files: scripts({ log: 'node a.js > out.log 2>&1' }) },
    ],
  },
  {
    rule: 'npm/dot-slash-command',
    bad: [
      { name: 'shell script', files: scripts({ release: './scripts/release.sh' }), match: /shell script/ },
      { name: 'bin by path', files: scripts({ test: './node_modules/.bin/jest' }) },
    ],
    good: [
      { name: 'through node', files: scripts({ release: 'node ./scripts/release.js' }) },
      { name: 'bare bin name', files: scripts({ test: 'jest' }) },
    ],
  },
  {
    rule: 'npm/dev-null',
    bad: [{ name: 'silenced output', files: scripts({ check: 'node check.js > /dev/null 2>&1' }) }],
    good: [{ name: 'no redirect', files: scripts({ check: 'node check.js --silent' }) }],
  },
  {
    rule: 'npm/script-shell',
    bad: [{ name: 'script-shell=/bin/bash', files: { '.npmrc': 'script-shell=/bin/bash\n', ...scripts({ a: 'echo hi' }) } }],
    good: [
      { name: 'no .npmrc', files: scripts({ a: 'echo hi' }) },
      { name: 'other settings', files: { '.npmrc': 'save-exact=true\n', ...scripts({ a: 'echo hi' }) } },
    ],
  },
  {
    rule: 'npm/bin-shebang',
    bad: [
      { name: 'bin object', files: { 'package.json': pkg({ bin: { demo: 'cli.js' } }), 'cli.js': "import fs from 'node:fs';\n" }, line: 1 },
      { name: 'bin string', files: { 'package.json': pkg({ bin: './bin/run.js' }), 'bin/run.js': "'use strict';\n" } },
    ],
    good: [
      { name: 'has the line', files: { 'package.json': pkg({ bin: { demo: 'cli.js' } }), 'cli.js': '#!/usr/bin/env node\nconsole.log(1);\n' } },
      { name: 'bin file is not in the repo (built later)', files: { 'package.json': pkg({ bin: { demo: 'dist/cli.js' } }) } },
      { name: 'a bin that is not JavaScript', files: { 'package.json': pkg({ bin: { demo: 'bin/demo' } }), 'bin/demo': '# placeholder replaced at install time\n' } },
      { name: 'a package.json that is test data', files: { 'test/fixtures/pkg-a/package.json': pkg({ bin: 'cli.js', scripts: { postinstall: 'rm -rf x' } }), 'test/fixtures/pkg-a/cli.js': 'x();\n' } },
    ],
  },

  {
    rule: 'deps/platform-package',
    bad: [
      { name: 'rollup build for one Mac', files: { 'package.json': pkg({ devDependencies: { rollup: '^4.9.0', '@rollup/rollup-darwin-arm64': '^4.9.0' } }) }, breaks: ['linux', 'windows'], line: 6 },
      { name: 'fsevents', files: { 'package.json': pkg({ dependencies: { fsevents: '^2.3.3' } }) } },
      { name: 'esbuild for Windows', files: { 'package.json': pkg({ dependencies: { '@esbuild/win32-x64': '0.21.0' } }) }, breaks: ['linux', 'macos'] },
    ],
    good: [
      { name: 'optionalDependencies', files: { 'package.json': pkg({ optionalDependencies: { '@rollup/rollup-darwin-arm64': '^4.9.0', fsevents: '*' } }) } },
      { name: 'ordinary packages', files: { 'package.json': pkg({ dependencies: { rollup: '^4', esbuild: '^0.21', 'cross-env': '^7', 'linux-utils': '1' } }) } },
      { name: 'a package that bundles every platform on purpose', files: { 'package.json': pkg({ devDependencies: { 'lightningcss-darwin-arm64': '1', 'lightningcss-linux-x64-gnu': '1', 'lightningcss-win32-x64-msvc': '1' } }) } },
      { name: 'pnpm told to install all architectures', files: { 'pnpm-workspace.yaml': 'supportedArchitectures:\n  os: [linux, darwin, win32]\n', 'package.json': pkg({ devDependencies: { '@esbuild/win32-x64': '0.21.0' } }) } },
    ],
  },
  {
    rule: 'deps/lockfile-one-platform',
    bad: [
      {
        name: 'only the darwin-arm64 build is locked',
        files: {
          'package.json': pkg({ devDependencies: { rollup: '^4.9.0' } }),
          'package-lock.json': lock({ '': { name: 'demo' }, 'node_modules/rollup': { version: '4.9.0', optionalDependencies: ROLLUP_OPTIONAL }, 'node_modules/@rollup/rollup-darwin-arm64': { version: '4.9.0', optional: true, os: ['darwin'], cpu: ['arm64'] } }),
        },
        breaks: ['linux', 'windows'],
        match: /rollup/,
      },
    ],
    good: [
      {
        name: 'every build is locked',
        files: {
          'package-lock.json': lock({
            '': { name: 'demo' },
            'node_modules/rollup': { version: '4.9.0', optionalDependencies: ROLLUP_OPTIONAL },
            'node_modules/@rollup/rollup-darwin-arm64': { version: '4.9.0', optional: true },
            'node_modules/@rollup/rollup-linux-x64-gnu': { version: '4.9.0', optional: true },
            'node_modules/@rollup/rollup-win32-x64-msvc': { version: '4.9.0', optional: true },
            'node_modules/fsevents': { version: '2.3.3', optional: true },
          }),
        },
      },
      { name: 'no native packages', files: { 'package-lock.json': lock({ '': { name: 'demo' }, 'node_modules/left-pad': { version: '1.3.0' } }) } },
    ],
  },
  {
    rule: 'deps/pip-platform-package',
    bad: [
      { name: 'pywin32 from a pip freeze', files: { 'requirements.txt': 'requests==2.32.0\npywin32==306\n' }, line: 2, breaks: ['linux', 'macos'] },
      { name: 'uvloop', files: { 'requirements.txt': 'uvloop>=0.19\n' }, breaks: ['windows'] },
      { name: 'pyproject dependencies', files: { 'pyproject.toml': '[project]\nname = "x"\ndependencies = [\n  "httpx",\n  "pyobjc-framework-Cocoa>=10",\n]\n' }, line: 5 },
      { name: 'setup.cfg install_requires', files: { 'setup.cfg': '[options]\ninstall_requires =\n    requests\n    pywin32\n' }, line: 4 },
      { name: 'Pipfile', files: { Pipfile: '[packages]\nrequests = "*"\npywin32 = "*"\n' } },
    ],
    good: [
      { name: 'with a marker', files: { 'requirements.txt': 'pywin32==306; sys_platform == "win32"\nuvloop; sys_platform != "win32"\n' } },
      { name: 'a Windows extra', files: { 'pyproject.toml': '[project]\nname = "x"\ndependencies = ["httpx"]\n\n[project.optional-dependencies]\nwindows = ["pywin32"]\n' } },
      { name: 'marker inside pyproject', files: { 'pyproject.toml': '[project]\ndependencies = [\n  "pywin32; sys_platform == \'win32\'",\n]\n' } },
      { name: 'the same name in another table', files: { 'pyproject.toml': '[tool.mypy]\nignore_missing_imports = true\nexclude = ["pywin32"]\n' } },
      { name: 'a requirements file named for its platform', files: { 'requirements/windows.txt': 'pywin32==306\n', 'requirements-linux.txt': 'evdev==1.7\n' } },
      { name: 'pure Python packages that install anywhere', files: { 'requirements.txt': 'secretstorage==3.3\njeepney==0.8\ncomtypes==1.4\nappnope==0.1\n' } },
    ],
  },
  {
    rule: 'deps/conda-export',
    bad: [
      {
        name: 'raw export from Linux',
        files: { 'environment.yml': 'name: proj\nchannels:\n  - defaults\ndependencies:\n  - _libgcc_mutex=0.1=main\n  - libgcc-ng=11.2.0=h1234567_1\n  - python=3.10.4=h12debd9_0\n  - numpy=1.26.4=py310h5f9d8c6_0\nprefix: /home/sam/miniconda3/envs/proj\n' },
        breaks: ['macos', 'windows'],
        match: /Linux/,
      },
    ],
    good: [{ name: 'hand-written environment', files: { 'environment.yml': 'name: proj\nchannels:\n  - conda-forge\ndependencies:\n  - python=3.10\n  - numpy\n  - pip:\n      - requests\n' } }],
  },
];
