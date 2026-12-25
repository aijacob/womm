import * as files from './files.js';
import * as git from './git.js';
import * as npmScripts from './npm-scripts.js';
import * as deps from './deps.js';
import * as refs from './refs.js';
import * as machine from './machine.js';
import * as js from './js.js';
import * as python from './python.js';
import * as shell from './shell.js';
import * as make from './make.js';
import * as docker from './docker.js';
import * as ci from './ci.js';

/** Order here is the order of the rule catalogue in the docs. */
export const MODULES = [
  { name: 'files', title: 'File and folder names', mod: files },
  { name: 'git', title: 'Line endings and file modes', mod: git },
  { name: 'npm', title: 'package.json scripts', mod: npmScripts },
  { name: 'deps', title: 'Dependencies and lockfiles', mod: deps },
  { name: 'refs', title: 'Upper and lower case in paths', mod: refs },
  { name: 'machine', title: 'Paths from one machine', mod: machine },
  { name: 'js', title: 'JavaScript and TypeScript', mod: js },
  { name: 'py', title: 'Python', mod: python },
  { name: 'sh', title: 'Shell', mod: shell },
  { name: 'make', title: 'Makefiles', mod: make },
  { name: 'docker', title: 'Docker', mod: docker },
  { name: 'ci', title: 'GitHub Actions', mod: ci },
];

export const RULES = MODULES.flatMap((m) => m.mod.rules.map((r) => ({ ...r, group: m.name, groupTitle: m.title })));
export const RULE_BY_ID = new Map(RULES.map((r) => [r.id, r]));

{
  const seen = new Set();
  for (const r of RULES) {
    if (seen.has(r.id)) throw new Error('duplicate rule id ' + r.id);
    seen.add(r.id);
  }
}
