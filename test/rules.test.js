// Every check has at least one project that must trigger it and one that must not.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { check } from './helpers.js';
import { RULES } from '../src/core/engine.js';

const dir = new URL('./cases/', import.meta.url);
const groups = [];
for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort()) {
  groups.push(...(await import(new URL(name, dir))).default);
}

const covered = new Map();
for (const g of groups) {
  const c = covered.get(g.rule) || { bad: 0, good: 0 };
  c.bad += (g.bad || []).length;
  c.good += (g.good || []).length;
  covered.set(g.rule, c);

  for (const c of g.bad || []) {
    test(`${g.rule} flags: ${c.name}`, async () => {
      const res = await check(c.files, { only: [g.rule], ...(c.options || {}) }, c.info);
      assert.deepEqual(res.stats.ruleErrors, [], 'a rule crashed');
      const hits = res.findings.filter((f) => f.rule === g.rule);
      const shown = JSON.stringify(hits.map((h) => `${h.file}:${h.line} ${h.message}`), null, 1);
      if (c.n != null) assert.equal(hits.length, c.n, `expected ${c.n} findings, got ${shown}`);
      else assert.ok(hits.length >= 1, 'expected a finding, got none');
      if (c.line != null) assert.ok(hits.some((h) => h.line === c.line), `expected a finding on line ${c.line}, got ${shown}`);
      if (c.match) assert.ok(hits.some((h) => c.match.test(h.message)), `no message matches ${c.match}: ${shown}`);
      if (c.breaks) assert.deepEqual([...hits[0].breaks].sort(), [...c.breaks].sort(), `breaks: ${shown}`);
      if (c.severity) assert.equal(hits[0].severity, c.severity, shown);
      for (const h of hits) {
        assert.ok(h.message && !/\[object Object\]|\bNaN\b|"undefined"/.test(h.message), `bad message: ${h.message}`);
        assert.ok(h.file && h.line >= 1);
      }
    });
  }
  for (const c of g.good || []) {
    test(`${g.rule} allows: ${c.name}`, async () => {
      const res = await check(c.files, { only: [g.rule], ...(c.options || {}) }, c.info);
      assert.deepEqual(res.stats.ruleErrors, [], 'a rule crashed');
      const hits = res.findings.filter((f) => f.rule === g.rule);
      assert.equal(hits.length, 0, `expected nothing, got ${JSON.stringify(hits.map((h) => `${h.file}:${h.line} ${h.message}`), null, 1)}`);
    });
  }
}

test('every check has a failing and a passing example', () => {
  const missing = RULES.filter((r) => r.id !== 'ci/untested-os').filter((r) => !covered.get(r.id) || !covered.get(r.id).bad || !covered.get(r.id).good).map((r) => r.id);
  assert.deepEqual(missing, []);
});
