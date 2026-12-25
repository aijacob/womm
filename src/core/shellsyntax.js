// What in a command string only a Unix shell understands. Used for exec("...") in JavaScript and
// os.system("...") in Python, both of which hand the string to cmd.exe on Windows.

import { truncate } from './util.js';

/**
 * @param {string} cmd command text with language-level interpolation already replaced by "X"
 * @returns {{reasons:string[], severe:boolean}}
 */
export function shellSyntaxProblems(cmd) {
  const reasons = [];
  let severe = false;
  const sq = /(?:^|[\s=(,])'([^'\n]*)'(?=[\s),;|&]|$)/.exec(cmd);
  if (sq) {
    const spaced = /\s/.test(sq[1]);
    if (spaced) severe = true;
    reasons.push(`'${truncate(sq[1], 30)}' is in single quotes, which cmd.exe passes to the program as part of the text${spaced ? ' and splits at each space' : ''}`);
  }
  const noSq = cmd.replace(/'[^'\n]*'/g, "''");
  const env = /^\s*([A-Za-z_]\w*)=\S*\s+[\w./-]/.exec(noSq);
  if (env) {
    severe = true;
    reasons.push(`"${env[1]}=... command" sets a variable in Unix shell syntax; cmd.exe looks for a program named "${env[1]}=..."`);
  }
  const v = /(?<![\\\w])\$(?:\{[A-Za-z_]\w*\}|[A-Za-z_]\w*|\()/.exec(noSq);
  if (v && !/^\$X\b/.test(v[0])) reasons.push(`${v[0] === '$(' ? '$(...)' : v[0]} is expanded by a Unix shell only (cmd.exe uses %NAME%)`);
  if (/[12&]?>>?\s*\/dev\/null|<\s*\/dev\/null/.test(noSq)) reasons.push('/dev/null does not exist on Windows (cmd.exe uses NUL)');
  return { reasons, severe };
}
