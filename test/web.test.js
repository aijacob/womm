// The parts of the web page that do not need a browser: reading a repo address, deciding which
// files to fetch first, the GitHub loader (driven here with a stand-in for fetch), the .gitignore
// reader for dropped folders, and the generated files.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseRepoInput, priority, checkGithub, LoadError, LIMITS } from '../src/web/github.js';
import { ignoreFilter, repoFromFiles, entriesFromInput, entriesFromHandle, entriesFromDrop } from '../src/web/folder.js';
import { scan, RULES } from '../src/core/engine.js';

test('a repo can be named many ways, and an error message is not a repo', () => {
  const same = { owner: 'chalk', repo: 'chalk', ref: null };
  for (const s of ['chalk/chalk', ' chalk/chalk ', 'https://github.com/chalk/chalk', 'github.com/chalk/chalk', 'https://github.com/chalk/chalk.git', 'https://www.github.com/chalk/chalk/', 'https://github.com/chalk/chalk?tab=readme-ov-file#install']) {
    assert.deepEqual(parseRepoInput(s), same, s);
  }
  assert.deepEqual(parseRepoInput('expressjs/express@5.x'), { owner: 'expressjs', repo: 'express', ref: '5.x' });
  assert.deepEqual(parseRepoInput('https://github.com/expressjs/express/tree/4.x'), { owner: 'expressjs', repo: 'express', ref: '4.x' });
  assert.deepEqual(parseRepoInput('https://github.com/expressjs/express/blob/master/lib/express.js'), { owner: 'expressjs', repo: 'express', ref: 'master' });
  assert.deepEqual(parseRepoInput('socketio/socket.io'), { owner: 'socketio', repo: 'socket.io', ref: null });
  for (const s of ['', 'spawn npm ENOENT', "'NODE_ENV' is not recognized", 'ENOENT: no such file or directory', 'a/b/c', '/usr/bin/env', './deploy.sh', 'node:internal/process', 'src/index.js: line 4', 'a/..', '../x', 'x/y@', 'x/y@../z', '-bad/repo', 'https://gitlab.com/a/b', 'https://github.com/only-owner']) {
    assert.equal(parseRepoInput(s), null, s);
  }
});

test('the files most likely to hold a portability bug are fetched first', () => {
  const order = ['docs/guide.md', 'test/a.test.js', 'src/deep/down/util.js', 'package-lock.json', 'build.mjs', 'scripts/release.js', 'tools/x.sh', '.github/workflows/ci.yml', 'package.json'];
  const sorted = [...order].sort((a, b) => priority(a) - priority(b));
  assert.deepEqual(sorted, ['package.json', '.github/workflows/ci.yml', 'tools/x.sh', 'scripts/release.js', 'build.mjs', 'package-lock.json', 'src/deep/down/util.js', 'test/a.test.js', 'docs/guide.md']);
});

// ---- a stand-in for GitHub

function fakeGithub(files, opts = {}) {
  const calls = { api: [], raw: [] };
  const fetch = async (url, init) => {
    const u = new URL(url);
    if (u.hostname === 'api.github.com') {
      calls.api.push(u.pathname + u.search);
      if (opts.api) return opts.api(u, init);
      const tree = Object.entries(files).map(([path, v]) => ({ path, mode: v.mode || '100644', type: 'blob', sha: 'a'.repeat(40), size: v.size ?? Buffer.byteLength(v.text ?? '') }));
      tree.push({ path: 'vendor', mode: '040000', type: 'tree', sha: 'b'.repeat(40) }, { path: 'sub', mode: '160000', type: 'commit', sha: 'c'.repeat(40) });
      return new Response(JSON.stringify({ sha: 'f'.repeat(40), tree, truncated: !!opts.truncated }), { status: 200 });
    }
    if (u.hostname === 'raw.githubusercontent.com') {
      calls.raw.push(decodeURIComponent(u.pathname));
      if (opts.raw) {
        const r = opts.raw(u, calls);
        if (r) return r;
      }
      // /owner/repo/<ref, which may contain slashes>/<path>
      const parts = decodeURIComponent(u.pathname).split('/').slice(3);
      for (let i = 1; i < parts.length; i++) {
        const path = parts.slice(i).join('/');
        if (Object.hasOwn(files, path)) return new Response(files[path].text, { status: 200 });
      }
      return new Response('404', { status: 404 });
    }
    throw new Error('unexpected request to ' + url);
  };
  return { fetch, calls };
}

const run = (target, gh, extra = {}) => checkGithub(target, { fetch: gh.fetch, scan: (repo) => scan(repo, {}), ...extra });

test('a GitHub repo is read with one API request, and only the files the checks ask for', async () => {
  const gh = fakeGithub({
    'package.json': { text: JSON.stringify({ name: 'x', scripts: { clean: 'rm -rf dist', build: './scripts/build.sh' } }) },
    'scripts/build.sh': { text: '#!/bin/bash\r\necho hi\r\n' },
    'src/a b.js': { text: "import { spawnSync } from 'node:child_process';\nspawnSync('npm', ['test']);\n" },
    'logo.png': { text: 'not fetched', size: 9000 },
    'data.bin': { text: 'not fetched', size: 9000 },
  });
  const out = await run({ owner: 'oldport', repo: 'sample-app', ref: null }, gh);
  assert.deepEqual(gh.calls.api, ['/repos/oldport/sample-app/git/trees/HEAD?recursive=1']);
  assert.ok(gh.calls.raw.every((p) => p.startsWith('/oldport/sample-app/HEAD/')), 'files come from the branch that was listed, not from the tree id');
  assert.ok(gh.calls.raw.includes('/oldport/sample-app/HEAD/src/a b.js'), 'a space in a file name is encoded and decoded once');
  assert.ok(!gh.calls.raw.some((p) => /\.(png|bin)$/.test(p)), 'files no check reads are never fetched');
  assert.equal(new Set(gh.calls.raw).size, gh.calls.raw.length, 'no file is fetched twice');
  const rules = out.result.findings.map((f) => f.rule);
  for (const id of ['npm/posix-command', 'js/spawn-shim', 'git/crlf-script', 'git/exec-bit']) assert.ok(rules.includes(id), `${id} in ${rules}`);
  assert.equal(out.partial, false);
  assert.equal(out.files, 5, 'folders and submodules are not files');
  assert.equal(out.result.stats.partial, false);
});

test('a branch or tag is used for the list and for every file', async () => {
  const gh = fakeGithub({ 'package.json': { text: '{"name":"x","scripts":{"a":"rm -rf x"}}' } });
  const out = await run({ owner: 'o', repo: 'r', ref: 'release/2.x' }, gh);
  assert.deepEqual(gh.calls.api, ['/repos/o/r/git/trees/release%2F2.x?recursive=1']);
  assert.deepEqual(gh.calls.raw, ['/o/r/release/2.x/package.json']);
  assert.equal(out.result.findings.length, 1);
});

test('what GitHub refuses is explained in words', async () => {
  const fail = async (status, headers = {}, ref = null) => {
    const gh = fakeGithub({}, { api: () => new Response('{}', { status, headers }) });
    return run({ owner: 'o', repo: 'r', ref }, gh).then(
      () => assert.fail('should have thrown'),
      (e) => e,
    );
  };
  const missing = await fail(404);
  assert.ok(missing instanceof LoadError && missing.message.includes('no public repo named o/r') && missing.hint.includes('Private repos'));
  assert.ok((await fail(404, {}, 'v9')).message.includes('branch or tag named "v9"'));
  const limited = await fail(403, { 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 900) });
  assert.ok(limited.hint.includes('60 lookups an hour') && /resets at/.test(limited.hint));
  assert.ok((await fail(409)).message.includes('is empty'));
  assert.ok((await fail(500)).message.includes('500'));
  const offline = await checkGithub({ owner: 'o', repo: 'r', ref: null }, { fetch: async () => Promise.reject(new TypeError('Failed to fetch')), scan: (r) => scan(r, {}) }).catch((e) => e);
  assert.ok(offline instanceof LoadError && offline.message.includes('Could not reach GitHub'));
});

test('a repo larger than the limit gives a partial report, never a false "clear"', async () => {
  const files = { 'package.json': { text: '{"name":"big","scripts":{"clean":"rm -rf dist"}}' } };
  for (let i = 0; i < LIMITS.files + 60; i++) files[`lib/m${i}.js`] = { text: "import fs from 'node:fs';\nexport const ok = fs.existsSync('.');\n" };
  const gh = fakeGithub(files);
  const out = await run({ owner: 'o', repo: 'r', ref: null }, gh);
  assert.equal(gh.calls.raw.length, LIMITS.files);
  assert.equal(gh.calls.raw[0], '/o/r/HEAD/package.json', 'package.json is first in the queue');
  assert.equal(out.partial, true);
  assert.equal(out.result.stats.partial, true);
  assert.equal(out.skipped, 61);
  assert.ok(out.result.findings.some((f) => f.rule === 'npm/posix-command'), 'what was read is still reported');
});

test('a huge file is skipped, and a slow-down from GitHub ends the reading without an error', async () => {
  const big = fakeGithub({ 'package.json': { text: '{"name":"x"}' }, 'yarn.lock': { text: 'x', size: LIMITS.fileBytes + 1 } });
  const a = await run({ owner: 'o', repo: 'r', ref: null }, big);
  assert.ok(!big.calls.raw.some((p) => p.endsWith('yarn.lock')));
  assert.equal(a.partial, true);

  const files = {};
  for (let i = 0; i < 40; i++) files[`s${i}.sh`] = { text: '#!/bin/sh\necho -e hi\n' };
  let served = 0;
  const slow = fakeGithub(files, { raw: () => (++served > 10 ? new Response('slow down', { status: 429 }) : null) });
  const b = await run({ owner: 'o', repo: 'r', ref: null }, slow);
  assert.equal(b.stopped, true);
  assert.equal(b.partial, true);
  const fromScripts = b.result.findings.filter((f) => f.rule === 'sh/bashism-in-sh').length;
  assert.ok(fromScripts >= 1 && fromScripts <= 10, `findings from the files that did arrive: ${fromScripts}`);
  assert.ok(slow.calls.raw.length < 40, 'reading stops instead of hammering the server');
});

test('a truncated file list from GitHub is reported as partial', async () => {
  const gh = fakeGithub({ 'package.json': { text: '{"name":"x"}' } }, { truncated: true });
  const out = await run({ owner: 'o', repo: 'r', ref: null }, gh);
  assert.equal(out.truncated, true);
  assert.equal(out.partial, true);
});

test('progress is reported while files are read', async () => {
  const files = {};
  for (let i = 0; i < 12; i++) files[`s${i}.sh`] = { text: '#!/bin/sh\necho hi\n' };
  const seen = [];
  await run({ owner: 'o', repo: 'r', ref: null }, fakeGithub(files), { onProgress: (p) => seen.push(p) });
  assert.equal(seen[0].phase, 'list');
  const last = seen[seen.length - 1];
  assert.deepEqual([last.phase, last.done, last.total], ['read', 12, 12]);
});

// ---- folders

test('the root .gitignore is honoured for a dropped folder', () => {
  const ignored = ignoreFilter('# build output\n/out\ncoverage/\n*.log\n!keep.log\n\nsecrets.env\n');
  for (const p of ['out/a.js', 'coverage/lcov.info', 'pkg/coverage/x', 'debug.log', 'a/b/trace.log', 'secrets.env', 'cfg/secrets.env']) assert.ok(ignored(p), p);
  for (const p of ['src/out/a.js', 'keep.log', 'src/index.js', 'outline.md']) assert.ok(!ignored(p), p);
  assert.equal(ignoreFilter('')('a.js'), false);
});

test('a picked folder becomes a project: node_modules and ignored files are left out', async () => {
  const file = (text) => ({ size: Buffer.byteLength(text), arrayBuffer: async () => new TextEncoder().encode(text).buffer });
  const picked = [
    ['demo/package.json', '{"name":"demo","scripts":{"clean":"rm -rf dist"}}'],
    ['demo/.gitignore', 'dist/\n'],
    ['demo/dist/package.json', '{"name":"built","scripts":{"x":"rm -rf /"}}'],
    ['demo/node_modules/dep/package.json', '{"name":"dep","scripts":{"x":"rm -rf /"}}'],
    ['demo/run.sh', '#!/bin/sh\r\necho hi\r\n'],
  ].map(([webkitRelativePath, text]) => ({ webkitRelativePath, name: webkitRelativePath.split('/').pop(), ...file(text) }));
  const { entries, name, truncated } = entriesFromInput(picked);
  assert.equal(name, 'demo');
  assert.equal(truncated, false);
  const repo = await repoFromFiles(entries, { name });
  assert.deepEqual(repo.files.map((f) => f.path).sort(), ['.gitignore', 'package.json', 'run.sh']);
  const result = await scan(repo, {});
  const rules = result.findings.map((f) => `${f.rule} ${f.file}`);
  assert.ok(rules.includes('npm/posix-command package.json') && rules.includes('git/crlf-script run.sh'), rules.join());
  assert.ok(!rules.some((r) => r.startsWith('git/exec-bit')), 'no file modes in a browser, so that check stays quiet');
});

// A folder as the browser hands it over: once as a directory handle (the folder dialog) and once
// as file system entries (drag and drop, which lists a folder in batches).
const fakeFile = (text) => ({ size: Buffer.byteLength(text), arrayBuffer: async () => new TextEncoder().encode(text).buffer });
const TREE = {
  'package.json': '{"name":"demo","scripts":{"clean":"rm -rf dist"}}',
  src: { 'index.js': 'export {};\n', deep: { 'run.sh': '#!/bin/sh\necho -e hi\n' } },
  node_modules: { dep: { 'package.json': '{"scripts":{"x":"rm -rf /"}}' } },
  '.git': { HEAD: 'ref: refs/heads/main\n' },
};

test('a folder from the folder dialog is walked without entering node_modules or .git', async () => {
  const handle = (name, node) =>
    typeof node === 'string'
      ? { kind: 'file', name, getFile: async () => fakeFile(node) }
      : {
          kind: 'directory',
          name,
          async *entries() {
            for (const [k, v] of Object.entries(node)) yield [k, handle(k, v)];
          },
        };
  const picked = await entriesFromHandle(handle('demo', TREE));
  assert.equal(picked.name, 'demo');
  assert.deepEqual(picked.entries.map((e) => e.path).sort(), ['package.json', 'src/deep/run.sh', 'src/index.js']);
  const result = await scan(await repoFromFiles(picked.entries, { name: picked.name }), {});
  assert.ok(result.findings.some((f) => f.rule === 'npm/posix-command') && result.findings.some((f) => f.rule === 'sh/bashism-in-sh'));
});

test('a dropped folder is read in batches, the way browsers hand it over', async () => {
  const entry = (name, node) =>
    typeof node === 'string'
      ? { isFile: true, isDirectory: false, name, file: (ok) => ok(fakeFile(node)) }
      : {
          isFile: false,
          isDirectory: true,
          name,
          createReader() {
            const kids = Object.entries(node).map(([k, v]) => entry(k, v));
            let at = 0;
            // two entries per call, then an empty list: a reader must be asked until it is empty
            return { readEntries: (ok) => ok(kids.slice(at, (at += 2))) };
          },
        };
  const transfer = (roots) => ({ items: roots.map((e) => ({ kind: 'file', webkitGetAsEntry: () => e })) });
  const one = await entriesFromDrop(transfer([entry('demo', TREE)]));
  assert.equal(one.name, 'demo');
  assert.deepEqual(one.entries.map((e) => e.path).sort(), ['package.json', 'src/deep/run.sh', 'src/index.js']);
  const loose = await entriesFromDrop(transfer([entry('a.sh', '#!/bin/sh\n'), entry('src', TREE.src)]));
  assert.deepEqual(loose.entries.map((e) => e.path).sort(), ['a.sh', 'src/deep/run.sh', 'src/index.js']);
  assert.equal(await entriesFromDrop({ items: [{ kind: 'string' }] }), null, 'dragged text is not a folder');
});

test('a file saved as UTF-16 by a Windows tool is still read', async () => {
  const text = 'echo -e hi\n';
  const utf16 = new Uint8Array(2 + text.length * 2);
  utf16.set([0xff, 0xfe]);
  for (let i = 0; i < text.length; i++) utf16[2 + i * 2] = text.charCodeAt(i);
  const repo = await repoFromFiles([{ path: 'a.sh', file: { size: utf16.length, arrayBuffer: async () => utf16.buffer } }]);
  assert.ok((await repo.text('a.sh')).includes('echo -e hi'));
});

// ---- generated files

const root = fileURLToPath(new URL('..', import.meta.url));
const esbuildHere = fs.existsSync(new URL('../node_modules/esbuild/package.json', import.meta.url));

test('the generated files match their sources', { skip: !esbuildHere && 'needs the dev dependencies (npm ci)' }, async () => {
  const { rulesMarkdown, configSchema, buildAll } = await import('../scripts/build.mjs');
  const onDisk = (rel) => fs.readFileSync(root + rel, 'utf8');
  assert.equal(onDisk('docs/rules.md'), rulesMarkdown(), 'docs/rules.md is out of date: run `npm run build`');
  assert.equal(onDisk('schema.json'), configSchema(), 'schema.json is out of date: run `npm run build`');
  // The two bundles are compared where they are built for release. On other systems the test still
  // builds them, which proves the build runs there.
  const built = await buildAll();
  for (const rel of ['skills/womm/scripts/womm.mjs', 'docs/index.html']) {
    assert.ok(built[rel].length > 100_000, rel);
    if (process.platform === 'linux') assert.ok(onDisk(rel) === built[rel], `${rel} is out of date: run \`npm run build\``);
  }
});

test('the page allows itself to talk to GitHub and to nobody else', () => {
  const html = fs.readFileSync(root + 'docs/index.html', 'utf8');
  const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html)[1];
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /connect-src https:\/\/api\.github\.com https:\/\/raw\.githubusercontent\.com(;|$)/);
  assert.ok(!/unsafe-inline|unsafe-eval|\*/.test(csp), csp);
  const withoutLinks = html.replace(/<a [^>]*>/g, '').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<link rel="canonical"[^>]*>/, '');
  assert.ok(!/(?:src|href)="https?:/.test(withoutLinks), 'nothing is loaded from another site');
  assert.equal((html.match(/<script>/g) || []).length, 1);
  const data = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);
  assert.equal(data.name, 'womm');
  assert.equal((html.match(/<script/g) || []).length, 2, 'one script that runs, one block of data');
  assert.equal((html.match(/<details class="rule"/g) || []).length, RULES.length, 'every check can be read without running the script');
});
