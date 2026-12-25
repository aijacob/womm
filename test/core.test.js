import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { check, pkg, workflow, MATRIX3 } from './helpers.js';
import { maskJs } from '../src/core/lex-js.js';
import { maskPy } from '../src/core/lex-py.js';
import { maskSh, parseCommands, resolveCommand, allCommands, blankQuoted } from '../src/core/lex-sh.js';
import { parseYaml, toJS } from '../src/core/yaml.js';
import { evaluate, evalCondition, expandMatrix, runnerOs, UNKNOWN } from '../src/core/gha.js';
import { parseWorkflow, parseMakefile, parseDockerfile } from '../src/core/contexts.js';
import { explain } from '../src/core/explain.js';
import { normalizeConfig, parseTargets, matchRuleIds, fingerprint, RULES, UsageError } from '../src/core/engine.js';
import { formatText, formatJson, formatSarif, formatMarkdown, formatGithub, badgeMarkdown } from '../src/core/format.js';
import { globToRegExp, enclosing, OS_WORDS, lineIndex, isTestPath, isFixturePath, posix } from '../src/core/util.js';

// ------------------------------------------------------------------ scanners

test('maskJs blanks comments and keeps offsets', () => {
  const src = "const a = 'x // not a comment'; // real\n/* block\n */ const b = `t ${a /* inner */} u`;\n";
  const { code, bare } = maskJs(src);
  assert.equal(code.length, src.length);
  assert.ok(code.includes("'x // not a comment'"));
  assert.ok(!code.includes('real') && !code.includes('block') && !code.includes('inner'));
  assert.ok(!bare.includes('not a comment'));
  assert.equal(code.split('\n').length, src.split('\n').length);
});

test('maskJs tells a regex from a division', () => {
  const { code } = maskJs("const r = /\\/\\/ not a comment/g; const d = a / b; // gone\n");
  assert.ok(code.includes('not a comment'));
  assert.ok(code.includes('a / b'));
  assert.ok(!code.includes('gone'));
});

test('maskJs survives odd input', () => {
  for (const s of ['', '`', '"', '/*', '//', "'\\", '`${', '`${`${`', '#!/usr/bin/env node', 'a = b / c / d', '</script>', '\u0000\u0001']) {
    const out = maskJs(s);
    assert.equal(out.code.length, s.length);
  }
});

test('maskPy blanks comments and docstrings only', () => {
  const src = 'x = "# not a comment"  # real\n"""doc\nimport fcntl\n"""\ny = 1\n';
  const { code } = maskPy(src);
  assert.equal(code.length, src.length);
  assert.ok(code.includes('"# not a comment"'));
  assert.ok(!code.includes('real') && !code.includes('import fcntl'));
});

test('maskSh blanks comments and heredoc bodies', () => {
  const src = "echo hi # comment\ncat <<EOF\nrm -rf /\nEOF\necho '# kept' \"$#\"\n";
  const { code } = maskSh(src);
  assert.equal(code.length, src.length);
  assert.ok(!code.includes('comment') && !code.includes('rm -rf'));
  assert.ok(code.includes("'# kept'") && code.includes('"$#"'));
});

test('parseCommands splits on operators and respects quotes', () => {
  const cmds = parseCommands('NODE_ENV=prod node a.js --x "b && c" && rm -rf dist; echo \'d; e\' | tee out 2>&1 &');
  assert.deepEqual(cmds.map((c) => c.words.map((w) => w.text)), [['NODE_ENV=prod', 'node', 'a.js', '--x', 'b && c'], ['rm', '-rf', 'dist'], ['echo', 'd; e'], ['tee', 'out', '2>&1']]);
  assert.deepEqual(cmds.map((c) => c.nextOp), ['&&', ';', '|', '&']);
  const r = resolveCommand(cmds[0]);
  assert.equal(r.name, 'node');
  assert.equal(r.assigns[0].text, 'NODE_ENV=prod');
});

test('allCommands looks inside $( ), sudo, xargs and sh -c', () => {
  const names = allCommands('x=$(date -d now) && sudo apt-get install y | xargs -n1 rm; sh -c "sed -i s/a/b/ f"').map((c) => c.name);
  for (const n of ['date', 'apt-get', 'xargs', 'rm', 'sh', 'sed']) assert.ok(names.includes(n), n);
});

test('parseCommands never loops on odd input', () => {
  for (const s of ['', '&', '&&', '|', ';;', '(', ')', '$(', '`', '"', "'", '\\', 'a\\\n', '$((1+1', '<<<', '2>&1', '>(', 'a &> b', '${x']) {
    assert.ok(Array.isArray(parseCommands(s)), s);
  }
});

test('blankQuoted understands $( ) inside double quotes', () => {
  const s = 'if [ -z "$(echo "$x" | grep "<a>(b)")" ]; then echo \'f=(1 2)\'; fi';
  const b = blankQuoted(s);
  assert.equal(b.length, s.length);
  assert.ok(!b.includes('<a>(b)') && !b.includes('f=(1'));
  assert.ok(b.includes('grep'));
});

// ------------------------------------------------------------------ yaml and workflows

test('parseYaml reads the YAML that workflows use', () => {
  const doc = toJS(
    parseYaml(`name: ci
on:
  push:
    branches: [main, 'release/*']
env:
  A: "1"   # comment
  B: 'it''s'
anchors:
  base: &base
    x: 1
  use:
    <<: *base
    y: 2
jobs:
  build:
    runs-on: \${{ matrix.os }}
    strategy:
      matrix:
        os: [ubuntu-latest, windows-latest]
        include:
          - os: macos-latest
            extra: true
    steps:
      - uses: actions/checkout@v4
      - name: Run
        run: |
          echo one
          echo two
      - run: >-
          folded
          text
`),
  );
  assert.deepEqual(doc.on.push.branches, ['main', 'release/*']);
  assert.equal(doc.env.A, '1');
  assert.equal(doc.env.B, "it's");
  assert.deepEqual(doc.anchors.use, { x: 1, y: 2 });
  assert.equal(doc.jobs.build.steps[1].run, 'echo one\necho two\n');
  assert.equal(doc.jobs.build.steps[2].run, 'folded text');
  assert.deepEqual(doc.jobs.build.strategy.matrix.include, [{ os: 'macos-latest', extra: true }]);
});

test('parseYaml does not throw on broken input', () => {
  for (const s of ['', ':', '- - -', 'a: [1, 2', 'a: "unterminated', '\t\tx: 1', 'a:\n  - b\n c', '{', '&a *a', 'key: |\n', '? complex\n: value']) {
    assert.doesNotThrow(() => parseYaml(s), s);
  }
});

test('expressions: comparisons, functions and unknowns', () => {
  const scope = { matrix: { os: 'windows-latest', node: 20, strip: null }, runnerOs: 'windows' };
  assert.equal(evaluate("matrix.os == 'windows-latest'", scope), true);
  assert.equal(evaluate("runner.os != 'Windows'", scope), false);
  assert.equal(evaluate("startsWith(matrix.os, 'WINDOWS')", scope), true);
  assert.equal(evaluate("contains(matrix.os, 'ubuntu') || matrix.node == 20", scope), true);
  assert.equal(evaluate('${{ !matrix.strip }}', scope), true);
  assert.equal(evaluate("matrix.os == 'windows-latest' && 'pwsh' || 'bash'", scope), 'pwsh');
  assert.equal(evaluate("github.event_name == 'push'", scope), UNKNOWN);
  assert.equal(evaluate("github.event_name == 'push' && runner.os == 'Linux'", scope), false);
  assert.equal(evaluate("always() && matrix['os'] == 'windows-latest'", scope), true);
  assert.equal(evaluate('((', scope), UNKNOWN);
  assert.equal(evalCondition('', scope), true);
  assert.equal(evalCondition('matrix.missing', scope), false);
});

test('matrix expansion follows include and exclude', () => {
  assert.deepEqual(expandMatrix(null), [{}]);
  assert.equal(expandMatrix('${{ fromJSON(needs.plan.outputs.matrix) }}'), null);
  const combos = expandMatrix({ os: ['ubuntu-latest', 'windows-latest'], node: [18, 20], exclude: [{ os: 'windows-latest', node: 18 }], include: [{ os: 'windows-latest', shell: 'pwsh' }, { os: 'macos-latest', node: 20 }] });
  assert.equal(combos.length, 4);
  assert.ok(combos.some((c) => c.os === 'macos-latest'));
  assert.equal(combos.find((c) => c.os === 'windows-latest').shell, 'pwsh');
  assert.equal(combos.find((c) => c.os === 'ubuntu-latest').shell, undefined);
  assert.equal(runnerOs('${{ matrix.os }}', { os: 'macos-14' }), 'macos');
  assert.equal(runnerOs(['self-hosted', 'linux', 'x64'], {}), 'linux');
  assert.equal(runnerOs('${{ inputs.runner }}', {}), null);
});

test('a step if on another matrix key is resolved through the matrix', () => {
  const wf = parseWorkflow(`jobs:
  build:
    runs-on: \${{ matrix.os }}
    strategy:
      matrix:
        include:
          - { os: ubuntu-latest, target: linux-musl, strip: true }
          - { os: windows-latest, target: win32 }
          - { os: macos-latest, target: darwin }
    steps:
      - name: strip
        if: \${{ matrix.strip }}
        run: if [ -f x ]; then strip x; fi
      - name: all
        run: echo hi
      - name: not windows
        if: matrix.target != 'win32'
        run: echo hi
`);
  const byName = Object.fromEntries(wf.steps.map((s) => [s.name, s.os.sort()]));
  assert.deepEqual(byName.strip, ['linux']);
  assert.deepEqual(byName.all, ['linux', 'macos', 'windows']);
  assert.deepEqual(byName['not windows'], ['linux', 'macos']);
});

test('parseMakefile and parseDockerfile', () => {
  const mk = parseMakefile('SHELL := /bin/bash\nA = 1\nall: dep\n\t@echo $(A) $$HOME \\\n\t  more\n\ndep: ; touch x\n');
  assert.equal(mk.shell, 'bash');
  assert.equal(mk.recipes.length, 2);
  assert.ok(mk.recipes[0].code.includes('$HOME') && !mk.recipes[0].code.includes('$(A)'));
  const df = parseDockerfile('# syntax=docker/dockerfile:1\nFROM node:22 AS build\nRUN npm ci \\\n && npm run build\nFROM build\nSHELL ["/bin/bash", "-c"]\nRUN <<EOF\necho hi\nEOF\nENTRYPOINT ["/e.sh"]\n');
  assert.equal(df.stages.length, 2);
  assert.equal(df.stages[0].instructions[0].shellCode.replace(/\s+/g, ' '), 'npm ci && npm run build');
  assert.equal(df.stages[1].shell, 'bash');
  assert.equal(df.stages[1].base, 'node:22');
  assert.equal(df.stages[1].instructions.find((i) => i.op === 'RUN').shellCode, 'echo hi');
});

test('the YAML reader agrees with the yaml package on real files', { skip: !fs.existsSync(new URL('../node_modules/yaml/package.json', import.meta.url)) && 'needs the dev dependencies (npm ci)' }, async () => {
  const { parse } = await import('yaml');
  const here = (rel) => fs.readFileSync(new URL('../' + rel, import.meta.url), 'utf8');
  const docs = ['.github/workflows/ci.yml', 'action.yml', '.pre-commit-hooks.yaml', 'examples/broken-app/.github/workflows/ci.yml', 'examples/broken-app/docker-compose.yml'].map(here);
  docs.push(
    'a: 1\nb: [x, "y z", {k: v}]\nc:\n  - d: null\n    e: ~\n  - true\nf: "q\\n\\t\\u00e9"\ng: \'it\'\'s\'\nh: 0x1F\ni: 1.5e3\nj: -7\n',
    'services:\n  web:\n    image: "node:22"\n    ports: ["3000:3000"]\n    environment:\n      - A=1\n      - B=two words\n    command: >\n      sh -c "npm ci &&\n      npm start"\n    healthcheck:\n      test: |\n        curl -f http://localhost\n        exit 0\n',
    'jobs:\n  a:\n    runs-on: ${{ matrix.os }}\n    strategy:\n      matrix:\n        os: [ubuntu-latest, windows-latest]\n        node: [ 20, 22 ]\n        include:\n          - os: macos-latest\n            node: 22\n    steps:\n      - run: echo "a b" # trailing\n      - name: "x: y"\n        if: ${{ !cancelled() }}\n        run: |-\n          one\n          two\n',
    'base: &base\n  x: 1\n  y: [1, 2]\nuse:\n  <<: *base\n  z: 3\nlist:\n- a\n- b\nempty:\nquoted: "# not a comment"\nurl: https://example.com/a#b\n',
  );
  for (const doc of docs) assert.deepEqual(toJS(parseYaml(doc)), parse(doc, { merge: true }), doc.slice(0, 60));
});

// ------------------------------------------------------------------ helpers

test('globs', () => {
  assert.ok(globToRegExp('legacy/**').test('legacy/a/b.js'));
  assert.ok(globToRegExp('*.min.js').test('dist/x.min.js'));
  assert.ok(globToRegExp('docs/').test('docs/a.md'));
  assert.ok(!globToRegExp('/docs').test('src/docs/a.md'));
  assert.ok(globToRegExp('src/*.{js,ts}').test('src/a.ts'));
  assert.ok(!globToRegExp('src/*.js').test('src/a/b.js'));
});

test('paths that are tests or test data', () => {
  for (const p of ['test/a.js', 'src/__tests__/a.ts', 'a.spec.ts', 'tests/test_x.py', 'pkg/x_test.go', 'src/shim/tests.rs', 'e2e/run.mjs']) assert.ok(isTestPath(p), p);
  for (const p of ['src/latest.js', 'src/contest/a.js', 'attest.py', 'protest/a.rb']) assert.ok(!isTestPath(p), p);
  for (const p of ['test/fixtures/a/package.json', 'pkg/testdata/x.sh', 'test/configCases/a/index.js', 'tests/__snapshots__/a.snap', '.fixtures/p/package.json']) assert.ok(isFixturePath(p), p);
  for (const p of ['src/cases.js', 'examples/a/package.json', 'src/samples.ts']) assert.ok(!isFixturePath(p), p);
  assert.equal(posix.join('a/b', '../c', './d.js'), 'a/c/d.js');
  assert.equal(posix.join('', '../x'), '../x');
});

test('enclosing blocks are found by indentation', () => {
  const idx = lineIndex('def kill_win32(pid):\n    a = 1\n    os.system("taskkill")\n\ndef other():\n    try:\n        x()\n    except OSError:\n        pass\n    y()\n');
  assert.equal(enclosing(idx, 3, OS_WORDS), 'guard');
  assert.equal(enclosing(idx, 7, OS_WORDS), 'try');
  assert.equal(enclosing(idx, 10, OS_WORDS), null);
});

// ------------------------------------------------------------------ engine

const WINDOWS_ONLY_BUG = { 'package.json': pkg({ scripts: { clean: 'rm -rf dist' } }) };

test('--os filters findings and verdicts', async () => {
  const all = await check(WINDOWS_ONLY_BUG);
  assert.equal(all.summary.perOs.windows.verdict, 'breaks');
  assert.equal(all.summary.perOs.linux.verdict, 'ok');
  const unix = await check(WINDOWS_ONLY_BUG, { targets: ['macos', 'linux'] });
  assert.equal(unix.findings.length, 0);
  assert.deepEqual(Object.keys(unix.summary.perOs), ['macos', 'linux']);
});

test('package.json "os" narrows the targets by itself', async () => {
  const res = await check({ 'package.json': pkg({ os: ['darwin', 'linux'], scripts: { clean: 'rm -rf dist' } }) });
  assert.deepEqual(res.targets, ['macos', 'linux']);
  assert.equal(res.findings.length, 0);
  assert.ok(res.notes[0].includes('package.json'));
});

test('config: rule levels, groups and ignore globs', async () => {
  assert.equal((await check(WINDOWS_ONLY_BUG, { rules: { 'npm/posix-command': 'off' } })).findings.length, 0);
  assert.equal((await check(WINDOWS_ONLY_BUG, { rules: { 'npm/*': 'warn' } })).findings[0].severity, 'warn');
  assert.equal((await check(WINDOWS_ONLY_BUG, { rules: { npm: 'off', 'npm/posix-command': 'info' } })).findings[0].severity, 'info');
  assert.equal((await check({ 'legacy/package.json': pkg({ scripts: { clean: 'rm -rf dist' } }) }, { ignore: ['legacy/**'] })).findings.length, 0);
  assert.throws(() => normalizeConfig({ rules: { 'nope/x': 'off' } }), UsageError);
  assert.throws(() => normalizeConfig({ rules: { 'npm/posix-command': 'loud' } }), UsageError);
  assert.throws(() => normalizeConfig({ target: ['windows'] }), UsageError);
  assert.throws(() => parseTargets('windows,solaris'), UsageError);
  assert.deepEqual(parseTargets('win, mac'), ['windows', 'macos']);
  assert.ok(matchRuleIds('sh').length >= 6 && matchRuleIds('sh/*').length === matchRuleIds('sh').length);
});

test('womm-ignore comments silence one line, the next line or the file', async () => {
  const cp = "import { execSync } from 'node:child_process';\n";
  const same = await check({ 'a.mjs': cp + "execSync('rm -rf dist'); // womm-ignore\n" });
  assert.equal(same.findings.length, 0);
  assert.equal(same.stats.suppressed, 1);
  const next = await check({ 'a.mjs': cp + "// womm-ignore-next-line js/shell-command\nexecSync('rm -rf dist');\n" });
  assert.equal(next.findings.length, 0);
  const wrongRule = await check({ 'a.mjs': cp + "// womm-ignore-next-line js/env-var\nexecSync('rm -rf dist');\n" });
  assert.equal(wrongRule.findings.length, 1);
  const file = await check({ 'a.py': '# womm-ignore-file\nimport fcntl\nimport os\nos.getuid()\n' });
  assert.equal(file.findings.length, 0);
  const group = await check({ 'a.sh': "#!/bin/bash\n# womm-ignore-next-line sh\nsed -i 's/a/b/' f\n" }, { only: ['sh'] });
  assert.equal(group.findings.length, 0);
});

test('ci/untested-os appears only when CI skips an OS that has errors', async () => {
  const linuxOnly = { ...WINDOWS_ONLY_BUG, '.github/workflows/ci.yml': workflow('runs-on: ubuntu-latest', '      - run: npm test\n') };
  const res = await check(linuxOnly);
  const note = res.findings.find((f) => f.rule === 'ci/untested-os');
  assert.ok(note && note.severity === 'info' && /Windows/.test(note.message));
  const all3 = await check({ ...WINDOWS_ONLY_BUG, '.github/workflows/ci.yml': workflow(MATRIX3, '      - run: npm test\n') });
  assert.ok(!all3.findings.some((f) => f.rule === 'ci/untested-os'));
  const noCi = await check(WINDOWS_ONLY_BUG);
  assert.ok(!noCi.findings.some((f) => f.rule === 'ci/untested-os'));
});

test('helpers in CI folders only have to work where CI runs', async () => {
  const files = { '.github/scripts/release.mjs': "import { execSync } from 'node:child_process';\nexecSync('rm -rf dist');\n", '.github/workflows/ci.yml': workflow('runs-on: ubuntu-latest', '      - run: node .github/scripts/release.mjs\n') };
  assert.equal((await check(files)).findings.filter((f) => f.rule === 'js/shell-command').length, 0);
  const same = { 'scripts/release.mjs': files['.github/scripts/release.mjs'] };
  assert.equal((await check(same)).findings.filter((f) => f.rule === 'js/shell-command').length, 1);
});

test('fingerprints survive a shifted line', async () => {
  const a = (await check(WINDOWS_ONLY_BUG)).findings[0];
  const b = (await check({ 'package.json': pkg({ description: 'x', scripts: { clean: 'rm -rf dist' } }) })).findings[0];
  assert.notEqual(a.line, b.line);
  assert.equal(fingerprint(a), fingerprint(b));
});

test('one crashing check does not take the others down', async () => {
  const res = await check({ 'package.json': '{ not json', 'a.sh': "#!/bin/sh\necho -e hi\n", 'x.yml': ':\n  - [', '.github/workflows/ci.yml': 'jobs: [1, 2]\n' });
  assert.deepEqual(res.stats.ruleErrors, []);
  assert.ok(res.findings.some((f) => f.rule === 'sh/bashism-in-sh'));
});

test('every rule is fully described', () => {
  const ids = new Set();
  for (const r of RULES) {
    assert.match(r.id, /^[a-z]+\/[a-z0-9-]+$/);
    assert.ok(!ids.has(r.id));
    ids.add(r.id);
    assert.ok(r.title && r.title.length < 90, r.id);
    assert.ok(r.summary && r.summary.length > 40, r.id);
    assert.ok(r.fix && r.fix.length > 10, r.id);
    assert.ok(['error', 'warn', 'info'].includes(r.severity), r.id);
    assert.ok(r.refs.length >= 1 && r.refs.every((u) => /^https:\/\//.test(u)), r.id + ' needs a source');
    for (const s of r.symptoms) assert.ok(typeof s === 'string' && s.length >= 6, `${r.id}: weak symptom "${s}"`);
    for (const t of [r.title, r.summary, r.fix]) assert.ok(!/\u2014|\u2013/.test(t), `${r.id}: no dashes in prose`);
  }
});

// ------------------------------------------------------------------ explain

test('explain maps real error messages to their cause', () => {
  const top = (msg) => explain(msg).map((m) => m.rule.id);
  assert.equal(top("'NODE_ENV' is not recognized as an internal or external command,\noperable program or batch file.")[0], 'npm/inline-env');
  assert.equal(top("'MY_API_URL' is not recognized as an internal or external command")[0], 'npm/inline-env');
  assert.ok(top("'rm' is not recognized as an internal or external command").includes('npm/posix-command'));
  assert.equal(top('Error: spawn npm ENOENT\n    at ChildProcess._handle.onexit')[0], 'js/spawn-shim');
  assert.equal(top('/usr/bin/env: \u2018bash\\r\u2019: No such file or directory')[0], 'git/crlf-script');
  assert.ok(top("./deploy.sh: line 2: $'\\r': command not found").includes('git/crlf-script'));
  assert.equal(top("sed: 1: \"package.json\": extra characters at the end of p command")[0], 'sh/sed-in-place');
  assert.equal(top("ModuleNotFoundError: No module named 'fcntl'")[0], 'py/platform-import');
  assert.equal(top("UnicodeDecodeError: 'charmap' codec can't decode byte 0x9d in position 1234")[0], 'py/open-encoding');
  assert.equal(top("TypeError [ERR_UNSUPPORTED_ESM_URL_SCHEME]: Only URLs with a scheme in: file, data, and node are supported by the default ESM loader. On Windows, absolute paths must be valid file:// URLs. Received protocol 'c:'")[0], 'js/esm-import-path');
  assert.equal(top("Error: Cannot find module @rollup/rollup-linux-x64-gnu. npm has a bug related to optional dependencies")[0], 'deps/lockfile-one-platform');
  assert.equal(top("Module not found: Error: Can't resolve './components/button' in '/app/src'")[0], 'refs/import-case');
  assert.equal(top('npm error code EBADPLATFORM')[0], 'deps/platform-package');
  assert.equal(top("KeyError: 'HOME'")[0], 'py/env-var');
  assert.equal(top('sh: 1: [[: not found')[0], 'sh/bashism-in-sh');
  assert.deepEqual(top('everything is fine'), []);
  assert.deepEqual(top(''), []);
});

// ------------------------------------------------------------------ output formats

test('formats: text, json, sarif, markdown, github, badge', async () => {
  const res = await check({ ...WINDOWS_ONLY_BUG, 'a b,c.sh': "#!/bin/sh\necho -e 'x: y%z'\n" });
  const text = formatText(res, { color: false });
  assert.ok(/FAIL\s+Windows/.test(text) && text.includes('npm/posix-command'));
  // eslint-disable-next-line no-control-regex
  assert.ok(!/[^\u0000-\u007f]/.test(text), 'terminal output is ASCII only');
  assert.ok(formatText(res, { color: true }).includes('\x1b['));
  const json = JSON.parse(formatJson(res));
  assert.equal(json.findings.length, res.findings.length);
  assert.ok(json.findings[0].fingerprint && json.findings[0].docs.startsWith('https://'));
  const sarif = JSON.parse(formatSarif(res));
  assert.equal(sarif.version, '2.1.0');
  assert.equal(sarif.runs[0].results.length, res.findings.length);
  assert.ok(sarif.runs[0].tool.driver.rules.every((r) => r.helpUri && r.shortDescription.text));
  assert.ok(sarif.runs[0].results.every((r) => r.locations[0].physicalLocation.region.startLine >= 1 && !r.locations[0].physicalLocation.artifactLocation.uri.includes(' ')));
  const md = formatMarkdown(res);
  assert.ok(md.includes('| FAIL | **Windows** |') && md.includes('`package.json:'));
  const gh = formatGithub(res);
  assert.ok(gh.split('\n').every((l) => /^::(error|warning|notice) file=/.test(l)));
  assert.ok(gh.includes('file=a b%2Cc.sh'), 'commas in file names are escaped');
  assert.ok(badgeMarkdown(res).includes('not_everywhere_yet') || badgeMarkdown(res).includes('not%20everywhere%20yet'));
  const clean = await check({ 'index.js': 'export {};\n' });
  assert.ok(formatText(clean, { color: false }).includes('No portability problems found'));
  // when one system has all the problems, the report says how to leave it out
  const oneOs = formatText(await check(WINDOWS_ONLY_BUG), { color: false });
  assert.ok(oneOs.includes('Not supporting Windows? Check the others only: womm --os macos,linux'));
  assert.ok(!text.includes('Not supporting'), 'no such hint when several systems are affected');
  assert.ok(!formatText(await check(WINDOWS_ONLY_BUG, { targets: ['windows'] }), { color: false }).includes('Not supporting'));
  assert.ok(badgeMarkdown(clean).includes('Windows'));
});
