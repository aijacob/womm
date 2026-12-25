// The fixes womm applies itself. Only the ones that cannot change what the code does:
// line endings, the executable bit, a missing #! line. Everything else needs a human decision.

import fsp from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { GITATTRIBUTES_BLOCK } from '../core/rules/git.js';

function inside(root, rel) {
  const abs = path.resolve(root, rel);
  const r = path.resolve(root);
  if (abs !== r && !abs.startsWith(r + path.sep)) throw new Error(`refusing to touch a path outside the project: ${rel}`);
  return abs;
}

/**
 * @param {object} result from scan()
 * @param {string} root
 * @returns {Promise<{done:string[], failed:string[], followUp:string[]}>}
 */
export async function applyFixes(result, root) {
  const done = [];
  const failed = [];
  const followUp = [];
  const handled = new Set();

  for (const f of result.findings) {
    if (!f.fixable) continue;
    try {
      if (f.rule === 'git/eol-unpinned') {
        if (handled.has('gitattributes')) continue;
        handled.add('gitattributes');
        const file = inside(root, '.gitattributes');
        const old = await fsp.readFile(file, 'utf8').catch(() => null);
        if (old == null) {
          await fsp.writeFile(file, GITATTRIBUTES_BLOCK);
          done.push('created .gitattributes (text files stay LF on every machine, .bat and .cmd stay CRLF)');
        } else {
          const eol = old.includes('\r\n') ? '\r\n' : '\n';
          const sep = old.endsWith('\n') ? eol : eol + eol;
          await fsp.writeFile(file, old + sep + GITATTRIBUTES_BLOCK.split('\n').join(eol));
          done.push('added line-ending rules to .gitattributes');
        }
        followUp.push('git add --renormalize .    (rewrites files already committed with CRLF)');
      } else if (f.rule === 'git/crlf-script' || f.rule === 'git/batch-lf') {
        if (handled.has(f.file)) continue;
        handled.add(f.file);
        const file = inside(root, f.file);
        const buf = await fsp.readFile(file, 'utf8');
        const lf = buf.replace(/\r\n/g, '\n');
        const next = f.rule === 'git/crlf-script' ? lf : lf.replace(/\n/g, '\r\n');
        if (next !== buf) {
          await fsp.writeFile(file, next);
          done.push(`${f.file}: converted to ${f.rule === 'git/crlf-script' ? 'LF' : 'CRLF'} line endings`);
        }
      } else if (f.rule === 'git/exec-bit') {
        const target = f.data && f.data.path;
        if (!target || handled.has('x:' + target)) continue;
        handled.add('x:' + target);
        inside(root, target);
        execFileSync('git', ['update-index', '--chmod=+x', '--', target], { cwd: root, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
        if (process.platform !== 'win32') {
          const abs = inside(root, target);
          const st = await fsp.stat(abs);
          await fsp.chmod(abs, st.mode | 0o111);
        }
        done.push(`${target}: marked executable in git`);
      } else if (f.rule === 'npm/bin-shebang') {
        const target = f.data && f.data.path;
        if (!target || handled.has('b:' + target)) continue;
        handled.add('b:' + target);
        const file = inside(root, target);
        const old = await fsp.readFile(file, 'utf8');
        const body = old.replace(/^\uFEFF/, '');
        if (!body.startsWith('#!')) {
          await fsp.writeFile(file, '#!/usr/bin/env node\n' + body);
          done.push(`${target}: added #!/usr/bin/env node`);
        }
      }
    } catch (err) {
      failed.push(`${f.file}: ${err && err.message ? err.message.split('\n')[0] : err}`);
    }
  }
  return { done, failed, followUp };
}
