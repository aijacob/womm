// Line endings and the executable bit: the two things git stores differently per machine.

import { defineRule, WINDOWS, MACOS, LINUX } from '../meta.js';
import { posix, globToRegExp, plural, isVendorPath, isFixturePath } from '../util.js';
import { collectContexts } from '../contexts.js';
import { allCommands } from '../lex-sh.js';
import { SH_EXT } from '../model.js';

export const rules = [
  defineRule({
    id: 'git/crlf-script',
    title: 'Script is committed with Windows line endings',
    breaks: [MACOS, LINUX],
    patterns: [/env: [\u2018'"]?[\w.-]+\\r[\u2019'"]?: No such file or directory/, /\/bin\/(?:ba)?sh\^M: bad interpreter/, /\$'\\r': command not found/],
    summary: 'A script with CRLF line endings fails on Unix: the kernel looks for an interpreter literally named "bash\\r" or "node\\r".',
    symptoms: ['bad interpreter: No such file or directory', "/bin/bash^M", "$'\\r': command not found", "env: 'node\\r': No such file or directory", 'env: python3\\r: No such file or directory', 'exec /entrypoint.sh: no such file or directory', 'syntax error near unexpected token `$\'\\r\'\'', 'syntax error: unexpected end of file'],
    fix: 'Convert the file to LF and pin it in .gitattributes: `*.sh text eol=lf`. `womm --fix` writes the .gitattributes lines.',
    refs: ['https://git-scm.com/docs/gitattributes#_eol', 'https://docs.github.com/en/get-started/git-basics/configuring-git-to-handle-line-endings'],
  }),
  defineRule({
    id: 'git/eol-unpinned',
    title: 'Line endings of scripts depend on each contributor\'s git settings',
    breaks: [WINDOWS],
    severity: 'warn',
    summary: 'Git for Windows converts text files to CRLF on checkout by default. Without a .gitattributes rule, a Windows contributor gets CRLF shell scripts, which then fail inside Docker, WSL and Git Bash.',
    symptoms: ["$'\\r': command not found", 'bad interpreter: No such file or directory', 'exec /entrypoint.sh: no such file or directory', 'exec format error'],
    fix: 'Add a .gitattributes with `* text=auto eol=lf` (and `*.bat text eol=crlf`). `womm --fix` writes it.',
    refs: ['https://git-scm.com/docs/gitattributes#_eol', 'https://docs.github.com/en/get-started/git-basics/configuring-git-to-handle-line-endings'],
  }),
  defineRule({
    id: 'git/batch-lf',
    title: 'Batch file is committed with Unix line endings',
    breaks: [WINDOWS],
    severity: 'warn',
    summary: 'cmd.exe scans for labels in 512 byte chunks and can miss a label in a .bat or .cmd file that uses LF endings, so GOTO and CALL :label fail at random.',
    symptoms: ['The system cannot find the batch label specified'],
    fix: 'Convert the file to CRLF and pin it in .gitattributes: `*.bat text eol=crlf` and `*.cmd text eol=crlf`.',
    refs: ['https://www.dostips.com/forum/viewtopic.php?t=8988', 'https://git-scm.com/docs/gitattributes#_eol'],
  }),
  defineRule({
    id: 'git/exec-bit',
    title: 'Script is run directly but is not marked executable in git',
    breaks: [MACOS, LINUX],
    summary: 'Windows has no executable bit, so a script added from Windows is stored as mode 644. Running it as ./script.sh then fails everywhere else.',
    symptoms: ['Permission denied', 'permission denied: ./', 'exec: "./entrypoint.sh": permission denied', "hook was ignored because it's not set as executable", './gradlew: Permission denied'],
    fix: 'Run `git update-index --chmod=+x <file>` and commit, or call it through its interpreter (`sh ./script.sh`).',
    refs: ['https://git-scm.com/docs/git-update-index#Documentation/git-update-index.txt---chmod-x'],
  }),
];

export function parseGitattributes(text) {
  const out = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    const pattern = parts[0];
    if (pattern.startsWith('[attr]')) continue;
    const attrs = {};
    for (const a of parts.slice(1)) {
      if (a === 'binary') attrs.text = false;
      else if (a === 'text') attrs.text = true;
      else if (a === '-text') attrs.text = false;
      else if (a === '!text') attrs.text = undefined;
      else if (a === 'text=auto') attrs.text = 'auto';
      else if (a.startsWith('eol=')) attrs.eol = a.slice(4);
      else if (a === '-eol' || a === '!eol') attrs.eol = undefined;
    }
    let re;
    try {
      re = globToRegExp(pattern.replace(/\[([a-zA-Z])([a-zA-Z])\]/g, (_, a) => a));
    } catch {
      continue;
    }
    out.push({ pattern, re, attrs });
  }
  return out;
}

export function attrsFor(rulesList, path) {
  const res = {};
  for (const r of rulesList) if (r.re.test(path) || r.re.test(path.toLowerCase())) Object.assign(res, r.attrs);
  return res;
}

/** True when git will always check this path out with LF, whatever the user's settings. */
function pinnedLf(attrs) {
  return attrs.eol === 'lf' || attrs.text === false;
}

export async function run(ctx) {
  const { repo } = ctx;
  const ctxs = await collectContexts(repo);
  const ga = repo.has('.gitattributes') ? parseGitattributes((await repo.text('.gitattributes')) || '') : null;

  // ---- scripts with CRLF, and scripts whose endings are not pinned
  const shebangFiles = [];
  const candidates = repo.sources((p, f) => !isFixturePath(p) && (SH_EXT.test(p) || /\.(py|rb|pl|js|mjs|cjs|ts|php)$/i.test(p) || (!posix.basename(p).includes('.') && f.size > 2 && f.size < 400_000) || /^\.husky\/[^/._]/.test(p)));
  for (const f of candidates) {
    const isShellExt = SH_EXT.test(f.path);
    const text = await repo.text(f.path);
    if (text == null) continue;
    const hasShebang = text.startsWith('#!');
    if (!hasShebang && !isShellExt) continue;
    shebangFiles.push(f.path);
    const firstNl = text.indexOf('\n');
    const firstLineCrlf = firstNl > 0 && text[firstNl - 1] === '\r';
    if (firstLineCrlf || (isShellExt && text.includes('\r\n'))) {
      // npm rewrites the first line of files listed in "bin" on install, so a JS CLI still works there
      const what = hasShebang ? `its first line is "${text.slice(0, Math.min(firstNl - 1, 40))}\\r"` : 'every line ends in \\r';
      ctx.report({
        rule: 'git/crlf-script',
        file: f.path,
        line: 1,
        message: `"${posix.basename(f.path)}" is committed with CRLF line endings, so ${what}. On Linux and macOS it fails with "bad interpreter" or "$'\\r': command not found".`,
      });
    }
  }

  const shellish = shebangFiles.filter((p) => SH_EXT.test(p) || !/\.(py|rb|pl|js|mjs|cjs|ts|php)$/i.test(p));
  const unpinned = ga ? shellish.filter((p) => !pinnedLf(attrsFor(ga, p))) : shellish;
  if (unpinned.length) {
    // it bites hardest when a Windows checkout is copied into a container, so that is where it is a warning
    const dockerised = repo.files.some((f) => /(^|\/)([^/]*Dockerfile[^/]*|Containerfile|(?:docker-)?compose[^/]*\.ya?ml|devcontainer\.json)$/i.test(f.path) && !isVendorPath(f.path) && !isFixturePath(f.path));
    ctx.report({
      rule: 'git/eol-unpinned',
      severity: dockerised ? 'warn' : 'info',
      file: '.gitattributes',
      message: ga
        ? `.gitattributes does not pin ${plural(unpinned.length, 'shell script')} to LF (${unpinned.slice(0, 3).join(', ')}${unpinned.length > 3 ? ', ...' : ''}). A default Git for Windows install checks them out with CRLF, and they then fail in Docker, WSL and Git Bash.`
        : `There is no .gitattributes, and the repo has ${plural(unpinned.length, 'shell script')} (${unpinned.slice(0, 3).join(', ')}${unpinned.length > 3 ? ', ...' : ''}). A default Git for Windows install checks them out with CRLF, and they then fail in Docker, WSL and Git Bash.`,
      related: unpinned.slice(0, 8),
      data: { hasFile: !!ga },
    });
  }

  // ---- batch files with LF endings
  for (const f of repo.sources((p) => /\.(bat|cmd)$/i.test(p) && !isFixturePath(p))) {
    const text = await repo.text(f.path);
    if (!text || !text.includes('\n') || text.includes('\r\n')) continue;
    if (!/^[^\S\r\n]*:[A-Za-z_]/m.test(text) || !/\b(goto|call)\b/i.test(text)) continue;
    ctx.report({ rule: 'git/batch-lf', file: f.path, line: 1, message: `"${posix.basename(f.path)}" uses labels with GOTO or CALL but is committed with LF line endings. cmd.exe can fail to find the label.` });
  }

  // ---- executable bit
  if (!repo.info.hasModes) return;
  const reported = new Set();
  const check = async (target, from, line, how) => {
    const f = repo.byPath.get(target);
    if (!f || f.symlink || f.mode !== '100644' || reported.has(target) || isVendorPath(target)) return;
    const she = await repo.shebang(target);
    if (!she) return;
    reported.add(target);
    ctx.report({
      rule: 'git/exec-bit',
      file: from,
      line,
      message: `${how} runs "${target}" directly, but git stores it as mode 644 (not executable). On Linux and macOS that is "Permission denied".`,
      related: [target],
      fix: `git update-index --chmod=+x ${target}`,
      data: { path: target },
    });
  };

  const shellCtxs = [...ctxs.npm, ...ctxs.make, ...ctxs.workflow, ...ctxs.script];
  for (const c of shellCtxs) {
    if (c.dialect === 'pwsh' || c.dialect === 'cmd') continue;
    for (const { word, cmd } of allCommands(c.code)) {
      const t = word.text;
      if (!/^\.{1,2}\//.test(t) || /[$*?`]/.test(t)) continue;
      // `chmod +x ./x.sh && ./x.sh` sets the bit itself
      if (new RegExp('chmod\\s[^\\n;&|]*' + posix.basename(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(c.code)) continue;
      const bases = c.kind === 'workflow' ? [c.cwd, ''] : c.kind === 'script' ? [c.cwd, ''] : [c.cwd];
      for (const base of bases) {
        const target = posix.join(base, t);
        if (target.startsWith('..')) continue;
        if (repo.has(target)) {
          const label = c.kind === 'npm' ? `The npm script "${c.name}"` : c.kind === 'make' ? `The Makefile target "${c.name}"` : c.kind === 'workflow' ? `The workflow step "${c.name ?? ''}"`.replace(' ""', '') : `"${posix.basename(c.file)}"`;
          await check(target, c.file, c.lineOf(cmd.start), label);
          break;
        }
      }
    }
  }

  // husky 4 to 8 point git straight at .husky/<hook>, which must then be executable
  for (const f of repo.files) {
    if (!/^(?:[^/]+\/)*\.husky\/[^/._][^/]*$/.test(f.path) || f.mode !== '100644' || reported.has(f.path)) continue;
    const t = await repo.text(f.path);
    if (!t || !/husky\.sh/.test(t)) continue;
    reported.add(f.path);
    ctx.report({
      rule: 'git/exec-bit',
      file: f.path,
      line: 1,
      message: `The git hook "${f.path}" is stored as mode 644 (not executable). On Linux and macOS git skips it with "hook was ignored because it's not set as executable".`,
      fix: `git update-index --chmod=+x ${f.path}`,
      data: { path: f.path },
    });
  }

  for (const df of ctxs.dockerfiles) {
    const mentionsChmod = (name) => new RegExp('chmod[^\\n]*' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(df.text) || /COPY\s+--chmod/i.test(df.text);
    for (const stage of df.stages) {
      for (const ins of stage.instructions) {
        if ((ins.op !== 'ENTRYPOINT' && ins.op !== 'CMD') || !ins.exec || !ins.list || typeof ins.list[0] !== 'string') continue;
        const base = posix.basename(ins.list[0]);
        if (!/\.(sh|bash|py)$/.test(base) || mentionsChmod(base)) continue;
        const matches = repo.files.filter((f) => posix.basename(f.path) === base && !isVendorPath(f.path));
        if (matches.length !== 1) continue;
        await check(matches[0].path, df.file, ins.line, `The Dockerfile ${ins.op}`);
      }
    }
  }
}

export const GITATTRIBUTES_BLOCK = [
  '# Line endings: keep text files LF in the repo and on every machine,',
  '# so shell scripts work when a Windows checkout is used in Docker, WSL or Git Bash.',
  '* text=auto eol=lf',
  '*.bat text eol=crlf',
  '*.cmd text eol=crlf',
  '',
].join('\n');
