// Programmatic API.
//
//   import { check } from 'works-on-mine';
//   const result = await check('.');
//   if (result.summary.totals.error) process.exit(1);

export { scan, parseTargets, normalizeConfig, fingerprint, summarize, VERSION, RULES, RULE_BY_ID, UsageError } from './core/engine.js';
export { Repo } from './core/model.js';
export { explain } from './core/explain.js';
export { formatText, formatJson, formatSarif, formatMarkdown, formatGithub, badgeMarkdown } from './core/format.js';
export { repoFromDir } from './node/scan-fs.js';
export { applyFixes } from './node/fix.js';

import { scan } from './core/engine.js';
import { repoFromDir } from './node/scan-fs.js';

/**
 * Check a folder.
 * @param {string} [dir]
 * @param {{targets?:string[], ignore?:string[], rules?:Record<string,string>, only?:string[]}} [options]
 */
export async function check(dir = '.', options = {}) {
  return scan(await repoFromDir(dir), options);
}
