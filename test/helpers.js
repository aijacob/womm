import { Repo } from '../src/core/model.js';
import { scan } from '../src/core/engine.js';

/**
 * Build an in-memory repo. Values are file text, or { text, mode, symlink }.
 * In-memory, because half of these fixtures (CON.txt, a:b.log, README.md next to readme.md)
 * cannot be checked into a repository that Windows users clone. Which is the point.
 */
export function repoOf(files, info = {}) {
  const list = Object.entries(files).map(([path, v]) => {
    const o = typeof v === 'string' ? { text: v } : v;
    const text = o.text ?? '';
    return { path, size: Buffer.byteLength(text), mode: o.mode ?? (o.symlink ? '120000' : '100644'), symlink: !!o.symlink, text };
  });
  const map = new Map(list.map((f) => [f.path, f.text]));
  return new Repo({
    files: list.map(({ text, ...f }) => f),
    read: (p) => (map.has(p) ? map.get(p) : null),
    info: { source: 'memory', hasModes: true, identities: [], ...info },
  });
}

export async function check(files, options = {}, info = {}) {
  return scan(repoOf(files, info), options);
}

export const pkg = (obj) => JSON.stringify({ name: 'demo', version: '1.0.0', ...obj }, null, 2) + '\n';

/** A workflow with one job. */
export const workflow = (runsOn, steps, extra = '') => `name: ci
on: [push]
${extra}jobs:
  test:
    ${runsOn}
    steps:
      - uses: actions/checkout@v4
${steps}
`;

export const MATRIX3 = `strategy:
      matrix:
        os: [ubuntu-latest, windows-latest, macos-latest]
    runs-on: \${{ matrix.os }}`;
