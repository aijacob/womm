// Odd files, such as one with a hundred thousand blank lines, used to keep womm busy for a minute or more.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../skills/womm/scripts/womm.mjs', import.meta.url));
const long = {
  'a file of blank lines': 'exec' + '\n'.repeat(120_000),
  'a file of brackets': '['.repeat(120_000),
  'a file of unfinished tags': '<a '.repeat(40_000),
};

for (const [name, text] of Object.entries(long)) {
  test(`${name} is checked quickly`, () => {
    const dir = mkdtempSync(join(tmpdir(), 'womm-slow-'));
    try {
      for (const file of ['README.md', 'a.sh', 'a.js', 'a.py', 'a.yml', 'pyproject.toml']) writeFileSync(join(dir, file), text);
      const r = spawnSync(process.execPath, [cli, '.'], { cwd: dir, encoding: 'utf8', timeout: 30_000 });
      assert.equal(r.error, undefined, `stopped after 30 seconds: ${name}`);
      assert.equal(r.signal, null);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
