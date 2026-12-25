// Runs womm over a folder of cloned repositories and summarises what it found.
// Used to measure false alarms before a release:  node scripts/corpus.mjs <folder> [out.json]
import fs from 'node:fs';
import path from 'node:path';
import { scan } from '../src/core/engine.js';
import { repoFromDir } from '../src/node/scan-fs.js';

const root = path.resolve(process.argv[2] || '.');
const out = process.argv[3];
const dirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
const all = [];
const perRule = new Map();
const perRepo = [];
let crashed = 0;
const t0 = Date.now();
for (const d of dirs) {
  const started = Date.now();
  let result;
  try {
    result = await scan(await repoFromDir(path.join(root, d)), {});
  } catch (err) {
    crashed++;
    console.log(`CRASH ${d}: ${err.stack}`);
    continue;
  }
  for (const e of result.stats.ruleErrors) {
    crashed++;
    console.log(`RULE ERROR ${d} [${e.group}]: ${e.message.split('\n').slice(0, 3).join(' | ')}`);
  }
  const t = result.summary.totals;
  perRepo.push({ repo: d, files: result.stats.files, ms: Date.now() - started, ...t, verdicts: Object.fromEntries(Object.entries(result.summary.perOs).map(([k, v]) => [k, v.verdict])) });
  for (const f of result.findings) {
    all.push({ repo: d, ...f });
    const r = perRule.get(f.rule) || { error: 0, warn: 0, info: 0, repos: new Set() };
    r[f.severity]++;
    r.repos.add(d);
    perRule.set(f.rule, r);
  }
}
console.log(`\n${dirs.length} repos, ${all.length} findings, ${crashed} crashes, ${((Date.now() - t0) / 1000).toFixed(1)} s\n`);
console.log('rule'.padEnd(32), 'error'.padStart(6), 'warn'.padStart(6), 'info'.padStart(6), 'repos'.padStart(6));
for (const [id, r] of [...perRule].sort((a, b) => b[1].error + b[1].warn - (a[1].error + a[1].warn))) {
  console.log(id.padEnd(32), String(r.error).padStart(6), String(r.warn).padStart(6), String(r.info).padStart(6), String(r.repos.size).padStart(6));
}
console.log('');
for (const r of perRepo) console.log(r.repo.padEnd(44), String(r.files).padStart(6), 'files', String(r.ms).padStart(6), 'ms', ` E${r.error} W${r.warn} I${r.info}`, ` win:${r.verdicts.windows ?? '-'} mac:${r.verdicts.macos ?? '-'} linux:${r.verdicts.linux ?? '-'}`);
const clean = perRepo.filter((r) => !r.error).length;
console.log(`\n${clean} of ${perRepo.length} repos have no error-level finding.`);
if (out) fs.writeFileSync(out, JSON.stringify(all, null, 1));
