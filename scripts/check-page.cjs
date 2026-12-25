// Clicks through docs/index.html in a real browser. Not part of `npm test`, because it needs
// Playwright:
//
//   npm install --no-save playwright && npx playwright install chromium
//   node scripts/check-page.cjs
//
// GitHub is never contacted. Requests to it are answered here with a small invented repo,
// shaped like the real API. Any request to any other site fails the run.

const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const PAGE = pathToFileURL(path.join(ROOT, 'docs', 'index.html')).href;

const FAKE = {
  'package.json': JSON.stringify({ name: 'sample-app', version: '1.0.0', scripts: { clean: 'rm -rf dist', build: 'node build.mjs' } }, null, 2) + '\n',
  'build.mjs': "import { spawnSync } from 'node:child_process';\nspawnSync('npm', ['run', 'clean'], { stdio: 'inherit' });\n",
  'scripts/deploy.sh': '#!/bin/sh\necho deploying\n',
  'README.md': '# sample-app\n',
  'src/a b.js': 'export {};\n',
};
const blob = (p) => ({ path: p, mode: p.endsWith('.sh') ? '100644' : '100644', type: 'blob', sha: 'a'.repeat(40), size: Buffer.byteLength(FAKE[p]), url: 'https://api.github.com/x' });
const TREE = { sha: 'f'.repeat(40), url: 'https://api.github.com/x', tree: [{ path: 'scripts', mode: '040000', type: 'tree', sha: 'b'.repeat(40) }, { path: 'src', mode: '040000', type: 'tree', sha: 'c'.repeat(40) }, ...Object.keys(FAKE).map(blob)], truncated: false };

const CORS = { 'access-control-allow-origin': '*' };
let passed = 0;
const failures = [];
function ok(cond, name, detail = '') {
  if (cond) {
    passed++;
    console.log(`ok   ${name}`);
  } else {
    failures.push(name);
    console.log(`FAIL ${name}${detail ? '  ' + detail : ''}`);
  }
}

async function newPage(browser, opts = {}) {
  const context = await browser.newContext({ viewport: { width: opts.width || 1280, height: 900 }, acceptDownloads: true, colorScheme: opts.scheme || 'light' });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  const page = await context.newPage();
  const seen = { errors: [], outside: [], api: 0, raw: [] };
  page.on('console', (m) => {
    if (m.type() === 'error') seen.errors.push(m.text());
  });
  page.on('pageerror', (e) => seen.errors.push('pageerror: ' + e.message));
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === 'file:' || url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    if (url.hostname === 'api.github.com') {
      seen.api++;
      const m = /^\/repos\/([^/]+)\/([^/]+)\/git\/trees\/([^/?]+)/.exec(url.pathname);
      if (opts.api) return opts.api(route, m, url);
      if (m && m[1] === 'oldport' && m[2] === 'sample-app') return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(TREE) });
      return route.fulfill({ status: 404, headers: CORS, contentType: 'application/json', body: '{"message":"Not Found"}' });
    }
    if (url.hostname === 'raw.githubusercontent.com') {
      const m = /^\/oldport\/sample-app\/([^/]+)\/(.+)$/.exec(url.pathname);
      const file = m ? decodeURIComponent(m[2]) : null;
      seen.raw.push(url.pathname);
      if (opts.raw) return opts.raw(route, file, url);
      if (file && Object.hasOwn(FAKE, file)) return route.fulfill({ status: 200, headers: CORS, contentType: 'text/plain; charset=utf-8', body: FAKE[file] });
      return route.fulfill({ status: 404, headers: CORS, body: '404: Not Found' });
    }
    seen.outside.push(url.href);
    return route.abort();
  });
  // the native folder dialog cannot be driven from a test, so the page falls back to its file input
  await page.addInitScript(() => {
    delete window.showDirectoryPicker;
  });
  return { page, context, seen };
}

async function main() {
  if (!fs.existsSync(path.join(ROOT, 'docs', 'index.html'))) throw new Error('docs/index.html is missing. Run `npm run build` first.');
  const browser = await chromium.launch();

  // ---- first load: the sample report
  {
    const { page, context, seen } = await newPage(browser);
    await page.goto(PAGE);
    await page.waitForSelector('.stamp');
    ok((await page.locator('.stamp .verdict').allTextContents()).join() === 'Breaks,Breaks,Breaks', 'the sample project breaks on all three systems');
    ok((await page.locator('#report h2').innerText()).startsWith('broken-app'), 'the sample is named');
    const first = await page.locator('.finding').count();
    ok(first >= 10 && first < 27, 'a long report opens with the first files only', `rows=${first}`);
    await page.getByRole('button', { name: /Show the other \d+ findings/ }).click();
    ok((await page.locator('.finding').count()) === 27, 'every finding is listed on request');

    // filter by system, then by level
    await page.locator('.stamp[data-os="linux"]').click();
    const linuxRows = await page.locator('.finding').count();
    const linuxCells = await page.locator('.finding .cell:nth-of-type(3) .glyph, .finding > .cell:last-child .glyph').count();
    ok(linuxRows > 0 && linuxRows < 27, 'a stamp filters the list to one system', `rows=${linuxRows}`);
    ok((await page.locator('.finding').evaluateAll((rows) => rows.every((r) => r.querySelector(':scope > .cell:last-child .glyph')))) && linuxCells >= linuxRows, 'every row left affects Linux');
    await page.locator('.stamp[data-os="linux"]').click();
    await page.locator('.chip', { hasText: 'will break' }).click();
    ok((await page.locator('.finding.sev-error').count()) === 0 && (await page.locator('.finding.sev-warn').count()) === 7, 'a level can be switched off');
    await page.locator('.chip', { hasText: 'at risk' }).click();
    ok((await page.locator('#report .empty').innerText()).includes('Nothing matches'), 'an empty filter says so');
    await page.locator('.chip', { hasText: 'will break' }).click();

    // copy and download
    await page.getByRole('button', { name: 'Copy as Markdown' }).click();
    const copied = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    ok(copied.startsWith('## womm') && copied.includes('| FAIL | **Windows** |'), 'the report is copied as Markdown');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download JSON' }).click()]);
    const saved = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    ok(dl.suggestedFilename() === 'womm-broken-app.json' && saved.findings.length === 27, 'the report downloads as JSON');

    // explain
    await page.fill('#q', "'MY_FLAG' is not recognized as an internal or external command,\noperable program or batch file.");
    ok((await page.locator('#go').innerText()) === 'Explain error', 'the button names what it will do with an error');
    await page.click('#go');
    ok((await page.locator('#report h2').innerText()) === 'What that error means', 'an error message is explained');
    ok((await page.locator('.cause').first().innerText()).includes('npm/inline-env'), 'the most likely cause comes first');
    ok((await page.locator('.cause').first().locator('.here').innerText()).includes('package.json:9'), 'and it points at the line in the project that was checked');
    await page.getByRole('button', { name: /Back to the report/ }).click();
    ok((await page.locator('.stamp').count()) === 3, 'the report comes back');
    await page.fill('#q', 'my cat walked across the keyboard');
    await page.keyboard.press('Enter');
    ok((await page.locator('#report h2').innerText()).includes('does not recognise'), 'an unknown message gets an honest answer');

    // the catalogue
    ok((await page.locator('.rule').count()) > 70 && (await page.locator('.rule:visible').count()) === 0, 'the catalogue starts folded');
    await page.fill('#find', 'spawn npm ENOENT');
    ok((await page.locator('.rule:visible').count()) === 1 && (await page.locator('.rule:visible').innerText()).includes('spawn'), 'searching an error message finds its check');
    await page.fill('#find', 'zzzz-nothing');
    ok((await page.locator('#find-count').innerText()).startsWith('No check mentions that'), 'a search with no result says so');
    await page.fill('#find', '');
    // a rule name in a finding leads to its entry
    await page.getByRole('button', { name: /Back to the report/ }).click();
    await page.locator('.finding .more a').first().click();
    await page.waitForFunction(() => document.querySelector('.rule[open]'));
    ok((await page.locator('.rule[open] .id').innerText()).startsWith('ci/os-specific-step'), 'a check named in a finding opens in the catalogue');
    await page.goto('about:blank');
    await page.goto(PAGE + '#rule/sh/sed-in-place');
    await page.waitForSelector('.stamp');
    await page.waitForFunction(() => document.getElementById('rule/sh/sed-in-place').open);
    ok(await page.locator('[id="rule/sh/sed-in-place"] .body').isVisible(), 'a link to a check opens it');

    // code blocks
    await page.locator('pre[data-copy] .copy').first().click();
    ok((await page.evaluate(() => navigator.clipboard.readText()).catch(() => '')) === 'npx github:aijacob/womm', 'a command is copied');

    ok(seen.errors.length === 0, 'no errors in the console', seen.errors.join(' | '));
    ok(seen.outside.length === 0 && seen.api === 0, 'no request left the page', seen.outside.join(' '));
    await context.close();
  }

  // ---- a GitHub repo
  {
    const { page, context, seen } = await newPage(browser);
    await page.goto(PAGE);
    await page.waitForSelector('.stamp');
    await page.fill('#q', 'https://github.com/oldport/sample-app');
    ok((await page.locator('#go').innerText()) === 'Check repo', 'the button names what it will do with a repo');
    await page.click('#go');
    await page.waitForSelector('#report h2 a');
    ok((await page.locator('#report h2 a').getAttribute('href')) === 'https://github.com/oldport/sample-app', 'the report links to the repo');
    const verdicts = (await page.locator('.stamp .verdict').allTextContents()).join();
    ok(verdicts === 'Breaks,Clear,Clear', 'Windows breaks, the other two are clear', verdicts);
    const rules = await page.locator('.finding .more a').allTextContents();
    ok(rules.includes('npm/posix-command') && rules.includes('js/spawn-shim'), 'the script and the spawn call are found', rules.join());
    const href = await page.locator('.finding a.ln').first().getAttribute('href');
    ok(/^https:\/\/github\.com\/oldport\/sample-app\/blob\/HEAD\/.+#L\d+$/.test(href), 'line numbers link to the line on GitHub', href);
    ok(seen.api === 1, 'one request to the GitHub API per check', String(seen.api));
    ok(seen.raw.length > 0 && seen.raw.every((p) => p.startsWith('/oldport/sample-app/HEAD/')), 'files come from the same branch', seen.raw[0]);
    ok(new URL(page.url()).hash === '#oldport/sample-app', 'the address can be shared');
    ok(seen.errors.length === 0 && seen.outside.length === 0, 'no errors, nothing fetched from elsewhere', [...seen.errors, ...seen.outside].join(' | '));

    // a shared address runs the check on load
    await page.goto('about:blank');
    await page.goto(PAGE + '#oldport/sample-app');
    await page.waitForSelector('#report h2 a');
    ok((await page.locator('#q').inputValue()) === 'oldport/sample-app', 'opening a shared address checks that repo');
    await context.close();
  }

  // ---- when GitHub says no
  {
    const { page, context } = await newPage(browser);
    await page.goto(PAGE);
    await page.waitForSelector('.stamp');
    await page.fill('#q', 'oldport/not-there');
    await page.click('#go');
    await page.waitForSelector('#report.problem');
    ok((await page.locator('#report').innerText()).includes('GitHub has no public repo named oldport/not-there'), 'a missing repo is named');
    await page.getByRole('button', { name: /Back to broken-app/ }).click();
    ok((await page.locator('.stamp').count()) === 3, 'and the last report is one click away');
    await context.close();
  }
  {
    const reset = Math.floor(Date.now() / 1000) + 600;
    const { page, context } = await newPage(browser, { api: (route) => route.fulfill({ status: 403, headers: { ...CORS, 'access-control-expose-headers': 'x-ratelimit-reset', 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) }, contentType: 'application/json', body: '{"message":"API rate limit exceeded"}' }) });
    await page.goto(PAGE);
    await page.waitForSelector('.stamp');
    await page.fill('#q', 'oldport/sample-app');
    await page.click('#go');
    await page.waitForSelector('#report.problem');
    const text = await page.locator('#report').innerText();
    ok(text.includes('60 lookups an hour') && /resets at \d/.test(text), 'the hourly limit is explained, with the time it ends', text.slice(0, 160));
    await context.close();
  }
  {
    const { page, context } = await newPage(browser, { api: (route) => route.abort() });
    await page.goto(PAGE);
    await page.waitForSelector('.stamp');
    await page.fill('#q', 'oldport/sample-app');
    await page.click('#go');
    await page.waitForSelector('#report.problem');
    ok((await page.locator('#report').innerText()).includes('Could not reach GitHub'), 'no network is reported plainly');
    await context.close();
  }

  // ---- a repo with more files than one check reads
  {
    const many = [];
    for (let i = 0; i < 540; i++) many.push({ path: `lib/m${i}.js`, mode: '100644', type: 'blob', sha: 'd'.repeat(40), size: 60 });
    const big = { sha: 'e'.repeat(40), tree: [{ path: 'package.json', mode: '100644', type: 'blob', sha: 'a'.repeat(40), size: 40 }, ...many], truncated: false };
    let served = 0;
    const { page, context } = await newPage(browser, {
      api: (route) => route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(big) }),
      raw: (route, file, url) => {
        served++;
        return route.fulfill({ status: 200, headers: CORS, contentType: 'text/plain', body: url.pathname.endsWith('package.json') ? '{"name":"big","scripts":{}}' : "import fs from 'node:fs';\nexport const n = fs.existsSync('.');\n" });
      },
    });
    await page.goto(PAGE);
    await page.waitForSelector('.stamp');
    await page.fill('#q', 'oldport/sample-app');
    await page.click('#go');
    await page.waitForSelector('#report h2 a', { timeout: 60000 });
    const note = await page.locator('#report .notice').allInnerTexts();
    ok(served <= 500 && note.some((n) => n.includes('partial check')), 'a large repo is read up to the limit and marked partial', `served=${served}`);
    ok((await page.locator('.stamp .n').first().innerText()) === 'in the files read', 'and "clear" is not claimed for files that were not read');
    await context.close();
  }

  // ---- a folder from this computer
  {
    const { page, context, seen } = await newPage(browser);
    await page.goto(PAGE);
    await page.waitForSelector('.stamp');
    await page.locator('#picker').setInputFiles(path.join(ROOT, 'examples', 'broken-app'));
    await page.waitForFunction(() => document.querySelector('#report h2 .tag')?.textContent.includes('nothing uploaded'));
    ok((await page.locator('#report h2').innerText()).startsWith('broken-app'), 'a chosen folder is checked');
    await page.getByRole('button', { name: /Show the other/ }).click();
    const rules = await page.locator('.finding .more a').allTextContents();
    ok(rules.includes('git/crlf-script') && rules.includes('refs/import-case') && !rules.includes('git/exec-bit'), 'with every check that does not need git', rules.length + ' findings');
    ok(seen.api === 0 && seen.raw.length === 0 && seen.outside.length === 0, 'and no request is made at all');
    await context.close();
  }

  // ---- phone width and dark mode
  for (const [width, scheme] of [[360, 'light'], [390, 'dark'], [768, 'light']]) {
    const { page, context, seen } = await newPage(browser, { width, scheme });
    await page.goto(PAGE);
    await page.waitForSelector('.stamp');
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 0, `no sideways scrolling at ${width}px`, `overflow=${over}`);
    ok(seen.errors.length === 0, `no console errors at ${width}px ${scheme}`);
    await context.close();
  }

  await browser.close();
  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
