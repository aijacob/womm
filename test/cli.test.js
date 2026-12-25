import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BIN = fileURLToPath(new URL('../cli/womm.js', import.meta.url));
const HAS_GIT = spawnSync('git', ['--version']).status === 0;

function womm(args, opts = {}) {
  const r = spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8', cwd: opts.cwd, input: opts.input, env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0', ...(opts.env || {}) } });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'womm-test-'));
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, ...rel.split('/'));
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  }
  return dir;
}

function git(dir, ...args) {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'core.autocrlf=false', '-c', 'core.filemode=true', ...args], { cwd: dir, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
  return r.stdout;
}

const pkg = (obj) => JSON.stringify({ name: 'demo', version: '1.0.0', ...obj }, null, 2) + '\n';
const BROKEN = { 'package.json': pkg({ scripts: { clean: 'rm -rf dist', lint: 'eslint lib/**/*.js' } }) };

test('exit codes: 0 clean, 1 findings, 2 cannot run', () => {
  const clean = project({ 'index.js': 'export {};\n' });
  const broken = project(BROKEN);
  assert.equal(womm([clean, '--no-git']).code, 0);
  const r = womm([broken, '--no-git']);
  assert.equal(r.code, 1);
  assert.ok(/FAIL\s+Windows/.test(r.out) && r.out.includes('npm/posix-command'));
  assert.equal(womm([broken, '--no-git', '--fail-on', 'never']).code, 0);
  assert.equal(womm([broken, '--no-git', '--os', 'linux,macos']).code, 0, 'the glob warning alone does not fail');
  assert.equal(womm([broken, '--no-git', '--os', 'linux,macos', '--fail-on', 'warn']).code, 1);
  for (const bad of [['--nope'], [path.join(clean, 'missing')], [path.join(clean, 'index.js')], [clean, '--format', 'xml'], [clean, '--os', 'beos'], [clean, '--rule', 'nope/x'], [clean, '--fail-on'], [clean, clean]]) {
    const b = womm(bad);
    assert.equal(b.code, 2, bad.join(' '));
    assert.ok(b.err.startsWith('womm: '), b.err);
    assert.ok(!b.err.includes('    at '), 'no stack trace for a usage mistake');
  }
});

test('--help, --version, rules', () => {
  assert.match(womm(['--version']).out, /^\d+\.\d+\.\d+\n$/);
  const help = womm(['--help']);
  assert.equal(help.code, 0);
  for (const word of ['explain', '--fix', '--os', '--format', '--changed', '--baseline']) assert.ok(help.out.includes(word), word);
  const list = womm(['rules']);
  assert.ok(list.out.includes('js/spawn-shim') && /\d+ checks/.test(list.out));
  const one = womm(['rules', 'js/spawn-shim']);
  assert.ok(one.out.includes('Sources') && one.out.includes('https://nodejs.org'));
  assert.ok(womm(['rules', 'sh']).out.includes('sh/sed-in-place'));
  assert.equal(womm(['rules', 'nope']).code, 2);
});

test('json, sarif, markdown, --out and --rule', () => {
  const dir = project(BROKEN);
  const json = JSON.parse(womm([dir, '--no-git', '--json']).out);
  assert.equal(json.summary.perOs.windows.verdict, 'breaks');
  assert.ok(json.findings.every((f) => f.rule && f.file && f.line && f.message && f.fingerprint));
  const sarif = JSON.parse(womm([dir, '--no-git', '--format', 'sarif']).out);
  assert.equal(sarif.runs[0].tool.driver.name, 'womm');
  assert.ok(womm([dir, '--no-git', '--format', 'markdown']).out.startsWith('## womm'));
  const out = path.join(dir, 'report.json');
  const r = womm([dir, '--no-git', '--format', 'json', '--out', out]);
  assert.equal(r.code, 1);
  assert.ok(JSON.parse(fs.readFileSync(out, 'utf8')).findings.length > 0);
  const only = JSON.parse(womm([dir, '--no-git', '--json', '--rule', 'npm/unquoted-glob']).out);
  assert.deepEqual([...new Set(only.findings.map((f) => f.rule))], ['npm/unquoted-glob']);
  assert.ok(womm([dir, '--no-git', '--badge', '--fail-on', 'never']).out.includes('img.shields.io/badge/works_on'));
  assert.ok(!womm([dir, '--no-git', '--quiet']).out.includes('npm/unquoted-glob'));
});

test('.womm.json, package.json "womm" and --config', () => {
  const off = project({ ...BROKEN, '.womm.json': JSON.stringify({ rules: { 'npm/posix-command': 'off' }, ignore: ['x/**'] }) });
  assert.equal(womm([off, '--no-git']).code, 0);
  const targets = project({ ...BROKEN, '.womm.json': JSON.stringify({ targets: ['linux'] }) });
  assert.ok(!womm([targets, '--no-git']).out.includes('Windows'));
  assert.ok(womm([targets, '--no-git', '--os', 'windows']).out.includes('Windows'), '--os wins over the config');
  const inPkg = project({ 'package.json': pkg({ scripts: { clean: 'rm -rf dist' }, womm: { rules: { npm: 'off' } } }) });
  assert.equal(womm([inPkg, '--no-git']).code, 0);
  const bad = project({ ...BROKEN, '.womm.json': '{ nope' });
  assert.equal(womm([bad, '--no-git']).code, 2);
  const unknownKey = project({ ...BROKEN, '.womm.json': JSON.stringify({ rule: {} }) });
  const u = womm([unknownKey, '--no-git']);
  assert.equal(u.code, 2);
  assert.ok(u.err.includes('unknown key "rule"'));
  const cfg = path.join(off, 'other.json');
  fs.writeFileSync(cfg, JSON.stringify({ rules: {} }));
  assert.equal(womm([off, '--no-git', '--config', cfg]).code, 1);
});

test('init writes a starter config once', () => {
  const dir = project({ 'index.js': '' });
  assert.ok(womm(['init', dir]).out.includes('Wrote .womm.json'));
  const cfg = JSON.parse(fs.readFileSync(path.join(dir, '.womm.json'), 'utf8'));
  assert.deepEqual(cfg.targets, ['windows', 'macos', 'linux']);
  assert.ok(womm(['init', dir]).out.includes('already exists'));
  assert.equal(womm([dir, '--no-git']).code, 0, 'the generated config is valid');
});

test('explain: from an argument, from a pipe, and inside a project', () => {
  const dir = project({ 'package.json': pkg({ scripts: { build: 'NODE_ENV=production webpack' } }) });
  const r = womm(['explain', "'NODE_ENV' is not recognized as an internal or external command", '--no-git'], { cwd: dir });
  assert.equal(r.code, 0);
  assert.ok(r.out.includes('npm/inline-env') && r.out.includes('In this project') && r.out.includes('package.json:'));
  const piped = womm(['explain', '-'], { input: 'lots of log\nError: spawn npm ENOENT\nmore log\n', cwd: dir });
  assert.ok(piped.out.includes('js/spawn-shim'));
  const none = womm(['explain', 'my cat walked on the keyboard']);
  assert.equal(none.code, 1);
  assert.ok(none.out.includes('does not recognise'));
});

test('--format github prints annotations and writes the job summary', () => {
  const dir = project(BROKEN);
  const summary = path.join(dir, 'summary.md');
  const r = womm([dir, '--no-git', '--format', 'github'], { env: { GITHUB_STEP_SUMMARY: summary } });
  assert.equal(r.code, 1);
  assert.ok(/^::error file=package\.json,line=\d+,title=womm npm\/posix-command::/m.test(r.out));
  assert.ok(fs.readFileSync(summary, 'utf8').includes('| FAIL | **Windows** |'));
});

test('baseline hides what is already known and shows what is new', () => {
  const dir = project(BROKEN);
  const base = path.join(dir, 'baseline.json');
  assert.equal(womm([dir, '--no-git', '--write-baseline', base]).code, 0);
  const again = womm([dir, '--no-git', '--baseline', base]);
  assert.equal(again.code, 0);
  assert.ok(again.out.includes('hidden by the baseline'));
  fs.writeFileSync(path.join(dir, 'package.json'), pkg({ scripts: { clean: 'rm -rf dist', lint: 'eslint lib/**/*.js', start: 'PORT=3000 node server.js' } }));
  const more = womm([dir, '--no-git', '--baseline', base]);
  assert.equal(more.code, 1);
  assert.ok(more.out.includes('npm/inline-env') && !more.out.includes('npm/posix-command'));
});

test('folder mode skips node_modules and survives unreadable files', () => {
  const dir = project({ 'node_modules/x/package.json': pkg({ scripts: { a: 'rm -rf /' } }), 'src/a.js': 'export {};\n', 'data.bin': Buffer.from([0, 1, 2, 0, 255]), 'big.js': 'x'.repeat(2_000_000) });
  const r = womm([dir, '--no-git']);
  assert.equal(r.code, 0, r.out + r.err);
});

test('git mode: reads modes from the index, respects .gitignore, and --fix repairs what is safe', { skip: !HAS_GIT }, () => {
  const dir = project({
    'package.json': pkg({ bin: { demo: 'cli.js' }, scripts: { build: './scripts/build.sh' } }),
    'cli.js': "import fs from 'node:fs';\nconsole.log(fs.existsSync('.'));\n",
    'scripts/build.sh': '#!/bin/sh\necho build\n',
    'scripts/deploy.sh': '#!/bin/bash\r\necho deploy\r\n',
    'make.bat': '@echo off\ngoto end\n:end\necho done\n',
    Dockerfile: 'FROM node:22\nCOPY scripts/deploy.sh /deploy.sh\n',
    '.gitignore': 'ignored/\n',
    'ignored/package.json': pkg({ scripts: { x: 'rm -rf dist' } }),
  });
  git(dir, 'init', '-q');
  git(dir, 'add', '-A');
  git(dir, 'update-index', '--chmod=-x', 'scripts/build.sh', 'scripts/deploy.sh');
  git(dir, 'commit', '-q', '-m', 'init');
  fs.writeFileSync(path.join(dir, 'untracked.sh'), '#!/bin/sh\r\necho x\r\n');

  const before = JSON.parse(womm([dir, '--json']).out);
  const rules = before.findings.map((f) => f.rule);
  for (const id of ['git/exec-bit', 'git/crlf-script', 'git/eol-unpinned', 'git/batch-lf', 'npm/bin-shebang']) assert.ok(rules.includes(id), `expected ${id} in ${rules}`);
  assert.ok(!before.findings.some((f) => f.file.startsWith('ignored/')), 'ignored files are not scanned');
  assert.ok(before.findings.some((f) => f.file === 'untracked.sh'), 'new files that are not committed yet are scanned');
  assert.equal(before.stats.source, 'git');

  const fixed = womm([dir, '--fix']);
  assert.ok(fixed.out.includes('Fixed'), fixed.out);
  assert.match(git(dir, 'ls-files', '-s', 'scripts/build.sh'), /^100755 /);
  assert.ok(!fs.readFileSync(path.join(dir, 'scripts/deploy.sh'), 'utf8').includes('\r'));
  assert.ok(fs.readFileSync(path.join(dir, 'make.bat'), 'utf8').includes('\r\n'));
  assert.ok(fs.readFileSync(path.join(dir, 'cli.js'), 'utf8').startsWith('#!/usr/bin/env node\n'));
  assert.ok(fs.readFileSync(path.join(dir, '.gitattributes'), 'utf8').includes('* text=auto eol=lf'));
  const after = JSON.parse(womm([dir, '--json']).out);
  for (const id of ['git/exec-bit', 'git/crlf-script', 'git/eol-unpinned', 'git/batch-lf', 'npm/bin-shebang']) assert.ok(!after.findings.some((f) => f.rule === id), `${id} should be fixed`);
  // the one thing --fix must not touch: the script itself is still a Windows problem
  assert.ok(after.findings.some((f) => f.rule === 'npm/dot-slash-command'));
  assert.equal(womm([dir, '--fix']).out.includes('Nothing to fix automatically'), true);
});

test('--changed only reports files touched since a ref', { skip: !HAS_GIT }, () => {
  const dir = project({ 'package.json': pkg({ scripts: { clean: 'rm -rf dist' } }), 'a.mjs': 'export {};\n' });
  git(dir, 'init', '-q');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'init');
  assert.equal(womm([dir]).code, 1);
  assert.equal(womm([dir, '--changed']).code, 0, 'nothing changed, nothing reported');
  fs.writeFileSync(path.join(dir, 'a.mjs'), "import { execSync } from 'node:child_process';\nexecSync('rm -rf dist');\n");
  const r = womm([dir, '--changed', '--json']);
  const files = [...new Set(JSON.parse(r.out).findings.map((f) => f.file))];
  assert.deepEqual(files, ['a.mjs']);
  const noGit = project(BROKEN);
  assert.equal(womm([noGit, '--changed', '--no-git']).code, 2);
});

test('--fix refuses to write outside the project', async () => {
  const { applyFixes } = await import('../src/node/fix.js');
  const dir = project({ 'a.txt': 'x' });
  const res = await applyFixes({ findings: [{ rule: 'git/crlf-script', fixable: true, file: '../outside.sh' }, { rule: 'npm/bin-shebang', fixable: true, file: 'x', data: { path: '../../etc/x.js' } }] }, dir);
  assert.equal(res.done.length, 0);
  assert.equal(res.failed.length, 2);
  assert.ok(res.failed[0].includes('outside the project'));
});
