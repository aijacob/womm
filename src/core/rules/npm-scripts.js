// package.json scripts. On Windows, npm, pnpm and Yarn 1 run them with cmd.exe, which is not a
// Unix shell: no rm, no single quotes, no VAR=value prefix, no $VAR. Yarn 2+ and Bun bring their
// own portable shell, so fewer rules apply there.

import { defineRule, WINDOWS, MACOS, LINUX, POSIX_ONLY_COMMANDS, POSIX_ALTERNATIVES, BUN_BUILTINS, YARN_BUILTINS } from '../meta.js';
import { posix, truncate, isVendorPath, isTestPath, isFixturePath, lineIndex } from '../util.js';
import { collectContexts, findJsonKeyLine } from '../contexts.js';
import { parseCommands, resolveCommand } from '../lex-sh.js';

const NPM_DOCS = 'https://docs.npmjs.com/cli/v11/using-npm/config#script-shell';
const CMD_DOCS = 'https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/cmd#remarks';

export const rules = [
  defineRule({
    id: 'npm/unix-shell-script',
    title: 'npm script is a Unix shell program',
    breaks: [WINDOWS],
    summary: 'The script uses shell loops, tests or several Unix-only features at once. On Windows npm runs scripts with cmd.exe, which cannot run any of it.',
    symptoms: ['was unexpected at this time.', "'for' is not recognized as an internal or external command", 'The syntax of the command is incorrect.'],
    fix: 'Move it into a Node script (scripts/name.mjs) and call that: "name": "node scripts/name.mjs".',
    refs: [NPM_DOCS, CMD_DOCS],
  }),
  defineRule({
    id: 'npm/posix-command',
    title: 'npm script uses a Unix command',
    breaks: [WINDOWS],
    summary: 'On Windows npm runs scripts with cmd.exe, which has no rm, cp, mv, cat, grep, export, sh and friends.',
    patterns: [/'(?:rm|cp|mv|cat|ls|grep|sed|awk|touch|chmod|which|export|source|sh|bash|sleep|kill|true|false|make|clear|open|sudo|tee|xargs|wc|head|tail|pwd)' is not recognized as an internal or external command/],
    symptoms: ["'rm' is not recognized as an internal or external command", "'cp' is not recognized as an internal or external command", "'export' is not recognized as an internal or external command", "'sh' is not recognized as an internal or external command", "'true' is not recognized as an internal or external command", "'make' is not recognized as an internal or external command", 'A subdirectory or file -p already exists'],
    fix: 'Use a cross-platform package (rimraf, shx, cpy-cli, mkdirp) or move the step into a small Node script.',
    refs: [NPM_DOCS, 'https://github.com/shelljs/shx'],
  }),
  defineRule({
    id: 'npm/inline-env',
    title: 'npm script sets an environment variable Unix-style',
    breaks: [WINDOWS],
    summary: '`NAME=value command` is shell syntax. cmd.exe reads NAME=value as the name of a program.',
    patterns: [/'[A-Z][A-Z0-9_]*' is not recognized as an internal or external command/],
    symptoms: ["'NODE_ENV' is not recognized as an internal or external command", "'PORT' is not recognized as an internal or external command", "'CI' is not recognized as an internal or external command", "'DEBUG' is not recognized as an internal or external command"],
    fix: 'Prefix the command with cross-env (`cross-env NODE_ENV=production vite build`), or use `node --env-file=.env`.',
    refs: ['https://github.com/kentcdodds/cross-env', NPM_DOCS],
  }),
  defineRule({
    id: 'npm/single-quotes',
    title: 'npm script quotes an argument with single quotes',
    breaks: [WINDOWS],
    summary: "cmd.exe does not treat ' as a quote. The program receives the quote characters, and spaces inside split the argument.",
    symptoms: ['No files matching the pattern "\'', "No files matching the pattern '", "Unexpected token '", 'SyntaxError: Invalid or unexpected token', 'Could not resolve entry module "\''],
    fix: 'Use escaped double quotes instead: \\"src/**/*.js\\".',
    refs: [NPM_DOCS, CMD_DOCS],
  }),
  defineRule({
    id: 'npm/unquoted-glob',
    title: 'npm script leaves a glob for the shell to expand',
    breaks: [WINDOWS, LINUX, MACOS],
    severity: 'warn',
    summary: 'A Unix shell expands an unquoted * before the program starts, and treats ** as a single level. cmd.exe passes the pattern through untouched. The same script matches different files on different machines.',
    symptoms: ['No files matching the pattern', 'Error: No test files found'],
    fix: 'Put the pattern in escaped double quotes so the tool expands it itself on every OS: \\"test/**/*.js\\".',
    refs: ['https://mochajs.org/#the-test-directory', NPM_DOCS],
  }),
  defineRule({
    id: 'npm/shell-vars',
    title: 'npm script uses $VAR or $(command)',
    breaks: [WINDOWS],
    summary: 'cmd.exe expands %VAR%, not $VAR, and has no $(command) substitution. The text reaches the program unexpanded.',
    symptoms: ['$npm_package_version', '$npm_package_name', '$npm_config_', '$INIT_CWD'],
    fix: 'Use cross-var, or read process.env inside a Node script.',
    refs: ['https://github.com/elijahmanor/cross-var', NPM_DOCS],
  }),
  defineRule({
    id: 'npm/semicolon',
    title: 'npm script separates commands with a semicolon',
    breaks: [WINDOWS],
    summary: 'cmd.exe does not use ; to separate commands. Everything after it is passed to the first command as an argument.',
    symptoms: [],
    fix: 'Use && (stop on failure) or run-s from npm-run-all2.',
    refs: [CMD_DOCS],
  }),
  defineRule({
    id: 'npm/background-amp',
    title: 'npm script starts a background job with &',
    breaks: [WINDOWS],
    severity: 'warn',
    summary: 'In a Unix shell `a & b` runs a in the background. In cmd.exe it runs a, waits for it to finish, then runs b. Two watchers chained this way never both start on Windows.',
    symptoms: [],
    fix: 'Use concurrently or npm-run-all2 (run-p).',
    refs: ['https://github.com/open-cli-tools/concurrently', CMD_DOCS],
  }),
  defineRule({
    id: 'npm/dot-slash-command',
    title: 'npm script runs a program as ./path',
    breaks: [WINDOWS],
    summary: "cmd.exe reads ./name as the command '.' followed by a switch, so it never finds the program. It also cannot run a shell script or a file with a #! line.",
    symptoms: ["'.' is not recognized as an internal or external command", "'..' is not recognized as an internal or external command"],
    fix: 'Call it through its interpreter (`node scripts/build.js`), or use the bare bin name: npm puts node_modules/.bin on PATH.',
    refs: [NPM_DOCS],
  }),
  defineRule({
    id: 'npm/dev-null',
    title: 'npm script redirects to /dev/null',
    breaks: [WINDOWS],
    summary: 'cmd.exe has no /dev/null. The redirect fails and the command does not run.',
    symptoms: ['The system cannot find the path specified.'],
    fix: 'Drop the redirect, or silence output inside a Node script.',
    refs: [CMD_DOCS],
  }),
  defineRule({
    id: 'npm/script-shell',
    title: 'Project forces a script shell',
    breaks: [WINDOWS],
    severity: 'warn',
    summary: 'script-shell in .npmrc makes every npm script run in that shell. If it points at a Unix path or at bash, Windows users need the same program at the same place.',
    symptoms: ['spawn /bin/bash ENOENT', 'spawn bash ENOENT', 'spawn sh ENOENT'],
    fix: 'Remove script-shell and make the scripts portable, or document that Windows users must run inside WSL or Git Bash.',
    refs: [NPM_DOCS],
  }),
  defineRule({
    id: 'npm/bin-shebang',
    title: 'bin file has no #! line',
    breaks: [WINDOWS, MACOS, LINUX],
    summary: 'npm builds the command launcher from the first line of the bin file. Without `#!/usr/bin/env node`, Unix shells try to run the JavaScript as a shell script and Windows opens it with Windows Script Host.',
    symptoms: ['import: command not found', "syntax error near unexpected token `('", 'Microsoft JScript compilation error', 'line 1: use strict: command not found', 'line 1: const: command not found'],
    fix: 'Make `#!/usr/bin/env node` the first line of the file.',
    refs: ['https://docs.npmjs.com/cli/v11/configuring-npm/package-json#bin'],
  }),
];

const LIFECYCLE = /^(?:preinstall|install|postinstall|prepare|preprepare|postprepare)$/;
const BIN_FROM_OTHER_PACKAGE = { jq: 'node-jq', open: 'opener', touch: 'touch-cli', zip: 'bestzip', unzip: 'extract-zip-cli' };
// programs that take other commands or script names as arguments and strip the quotes themselves
const STRIPS_QUOTES = new Set(['concurrently', 'npm-run-all', 'npm-run-all2', 'run-s', 'run-p', 'wireit']);
const TAKES_PATTERNS = new Set(['concurrently', 'npm-run-all', 'npm-run-all2', 'run-s', 'run-p', 'wireit', 'turbo', 'nx', 'lerna']);
const CONTROL_FLOW = /(?:^|[;&|(]\s*)(?:for|while|until)\s[^;]*;\s*do\b|(?:^|[;&|(]\s*)if\s[^;]*;\s*then\b|(?:^|[;&|(]\s*)case\s.+\sesac\b|<<-?\s*['"]?\w|\$\(\(/;

export async function run(ctx) {
  const { repo } = ctx;
  const ctxs = await collectContexts(repo);

  // names that could be bins from node_modules, across the whole repo (bins are hoisted in workspaces)
  const depNames = new Set();
  for (const { pkg } of ctxs.packages) {
    for (const key of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
      if (pkg[key] && typeof pkg[key] === 'object') for (const n of Object.keys(pkg[key])) depNames.add(n.replace(/^@[^/]+\//, ''));
    }
    if (pkg.bin && typeof pkg.bin === 'object') for (const n of Object.keys(pkg.bin)) depNames.add(n);
    if (typeof pkg.name === 'string' && pkg.bin) depNames.add(pkg.name.replace(/^@[^/]+\//, ''));
  }
  const providedByDep = (name) => depNames.has(name) || depNames.has(name + '-cli') || (Object.hasOwn(BIN_FROM_OTHER_PACKAGE, name) && depNames.has(BIN_FROM_OTHER_PACKAGE[name]));

  // ---- forced script shell
  const shellReported = new Set();
  for (const p of ctxs.packages) {
    if (p.pm.shell !== 'custom' || shellReported.has(p.pm.detail)) continue;
    shellReported.add(p.pm.detail);
    const npmrc = repo.files.find((f) => posix.basename(f.path) === '.npmrc' && !isVendorPath(f.path));
    if (/^(cmd|cmd\.exe|pwsh|powershell)/i.test(p.pm.detail)) continue;
    ctx.report({
      rule: 'npm/script-shell',
      file: npmrc ? npmrc.path : p.path,
      message: `.npmrc sets script-shell to "${p.pm.detail}", so every npm script needs that shell. On Windows that means WSL or Git Bash at the same path, or the scripts fail to start.`,
    });
  }

  for (const c of ctxs.npm) {
    const shell = c.meta.pm.shell;
    if (shell === 'custom') continue;
    const lifecycle = LIFECYCLE.test(c.name);
    const isPublished = c.meta.pkg.private !== true && typeof c.meta.pkg.name === 'string';
    const tail = /^(?:preinstall|install|postinstall)$/.test(c.name) && isPublished ? ' It runs on every install, including for everyone who installs this package.' : lifecycle ? ' It runs on every `npm install`.' : '';
    const where = shell === 'cmd' ? 'cmd.exe' : shell === 'bun' ? 'the Bun shell on Windows' : "Yarn's portable shell on Windows";
    const builtins = shell === 'bun' ? BUN_BUILTINS : shell === 'yarn' ? YARN_BUILTINS : null;

    /** rule id -> { message, extra, feature } : at most one finding per rule for a script */
    const issues = new Map();
    const add = (rule, feature, message, extra = {}) => {
      if (!issues.has(rule)) issues.set(rule, { message, extra, feature });
    };
    const missing = []; // Unix commands, in order of appearance
    let softTrue = null; // "|| true"

    let commands;
    try {
      commands = parseCommands(c.code);
    } catch {
      continue;
    }
    for (const cmd of commands) {
      const r = resolveCommand(cmd);
      if (!r) continue;

      if (shell === 'cmd') {
        if (cmd.nextOp === ';') add('npm/semicolon', '";"', '";" does not separate commands in cmd.exe. The rest of the line becomes arguments of the first command.');
        if (cmd.nextOp === '&') add('npm/background-amp', '"&"', '"&" does not start a background job in cmd.exe. It waits for the first command to exit before starting the next.');
        if (r.assigns.length) {
          const a = r.assigns[0].text;
          const varName = a.slice(0, a.indexOf('='));
          add('npm/inline-env', `${varName}=...`, `"${truncate(a, 40)} ..." sets a variable in Unix shell syntax. cmd.exe answers "'${varName}' is not recognized as an internal or external command".`, { fix: `cross-env ${truncate(a, 40)} ...` });
        }
      }

      for (const w of r.wrappers) {
        if ((builtins && builtins.has(w)) || providedByDep(w)) continue;
        if (!missing.includes(w)) missing.push(w);
      }

      const name = r.name;
      const firstText = r.word ? r.word.text : '';
      if (name) {
        if (/^\.{1,2}\//.test(firstText)) {
          const isShell = /\.(sh|bash)$/.test(firstText);
          if (shell === 'cmd') {
            const bin = /^\.\/node_modules\/\.bin\/([\w.-]+)$/.exec(firstText);
            add(
              'npm/dot-slash-command',
              truncate(firstText, 30),
              isShell ? `"${truncate(firstText, 50)}" is a shell script run as ./path. cmd.exe can do neither: it reads "./" as a command named "." and has no Unix shell.` : `"${truncate(firstText, 50)}" is run as ./path. cmd.exe reads that as a command named "." and reports "'.' is not recognized".`,
              bin ? { fix: `Use the bare name: ${bin[1]}` } : {},
            );
          } else if (isShell && shell === 'yarn') {
            add('npm/dot-slash-command', truncate(firstText, 30), `"${truncate(firstText, 50)}" is a shell script. Windows has no Unix shell to run it with.`);
          }
        } else if ((name === 'true' || name === 'false' || name === ':') && !r.word.sq && !r.word.dq && shell === 'cmd') {
          if (cmd.op === '||' || cmd.op === '&&' || cmd.op === ';') softTrue = softTrue || `${cmd.op} ${name}`;
          else if (!missing.includes(name)) missing.push(name);
        } else if (POSIX_ONLY_COMMANDS.has(name) && !(builtins && builtins.has(name)) && !providedByDep(name) && !r.word.sq && !r.word.dq) {
          if (!missing.includes(name)) missing.push(name);
        } else if (shell === 'cmd' && name === 'mkdir' && r.args.some((a) => /^-[a-z]*p/.test(a.text))) {
          add('npm/posix-command', 'mkdir -p', '"mkdir -p" works by accident in cmd.exe: it also creates a folder named "-p", and fails the second time with "A subdirectory or file -p already exists".', { fix: `Use ${POSIX_ALTERNATIVES.mkdir}.` });
        } else if (shell === 'cmd' && name === 'find' && r.args.some((a) => /^-(name|type|exec|print|delete|maxdepth|iname|path)$/.test(a.text))) {
          add('npm/posix-command', 'find', '"find" on Windows is a different program (it searches text inside files) and rejects these options.');
        } else if (shell === 'cmd' && name === 'set' && r.args.some((a) => /^[-+][eux]/.test(a.text))) {
          add('npm/posix-command', 'set -e', '"set -e" is shell syntax. In cmd.exe "set" only shows or sets variables.');
        }
      }

      if (shell !== 'cmd') {
        // the portable shells handle quotes, variables and globs themselves
        if (shell === 'bun') {
          for (const w of r.args) if (/\*\*/.test(w.bare)) add('npm/unquoted-glob', '**', `"${truncate(w.raw, 50)}" is expanded by bash on macOS and Linux, where ** matches a single level, but recursively by the Bun shell on Windows.`);
        }
        continue;
      }

      const cosmetic = name === 'echo' || name === 'printf';
      const crossEnv = name === 'cross-env' || name === 'cross-env-shell';
      for (const w of r.args) {
        if (w.sq && !cosmetic) {
          const assignment = /^[A-Za-z_]\w*=/.test(w.raw);
          const spaced = /\s/.test(w.text);
          // cross-env strips quotes from NAME='value'; concurrently and run-s strip them from one-word arguments
          const handled = (crossEnv && assignment) || (STRIPS_QUOTES.has(name) && !spaced);
          if (!handled) add('npm/single-quotes', 'single quotes', `${truncate(w.raw, 60)} uses single quotes. cmd.exe passes the quote characters to the program${spaced ? ' and splits the argument at each space' : ''}.`, { fix: w.raw.includes('"') ? undefined : `\\"${truncate(w.text, 50)}\\"` });
        }
        const outsideSingle = w.raw.replace(/'[^']*'/g, '');
        if (/\$[A-Za-z_({]|`/.test(outsideSingle)) {
          const m = /\$\{?[A-Za-z_][\w]*\}?|\$\([^)]*\)?|`[^`]*`?/.exec(outsideSingle);
          add('npm/shell-vars', truncate(m ? m[0] : '$', 20), `${truncate(m ? m[0] : w.raw, 40)} is not expanded by cmd.exe (it uses %NAME%). The program receives the text as written.`);
        }
        // womm-ignore-next-line js/hardcoded-path
        if (/\/dev\/null/.test(w.raw)) add('npm/dev-null', '/dev/null', 'It redirects to /dev/null, which does not exist in cmd.exe ("The system cannot find the path specified").');
        // an option (--include=*.js) is not a path, and script patterns such as lint:* never match a file
        if (/[*]/.test(w.bare) && !/^-/.test(w.bare) && !/=.*\*/.test(w.bare) && !/\$\{?\w/.test(w.bare) && !TAKES_PATTERNS.has(name) && !(w.bare.includes(':') && !w.bare.includes('/'))) {
          const deep = /\*\*/.test(w.bare);
          const prev = issues.get('npm/unquoted-glob');
          if (!prev || (deep && prev.extra.severity === 'info')) {
            issues.set('npm/unquoted-glob', {
              feature: 'unquoted glob',
              message: deep
                ? `"${truncate(w.raw, 50)}" is not quoted. A Unix shell expands it first and treats ** as one level; cmd.exe passes it through. The script sees different files on different machines.`
                : `"${truncate(w.raw, 50)}" is not quoted. A Unix shell expands it before the program starts; cmd.exe passes the pattern through as text, which only works if the program expands patterns itself.`,
              extra: { fix: `\\"${truncate(w.text, 50)}\\"`, severity: deep ? 'warn' : 'info' },
            });
          }
        }
      }
      if (r.word && /\$[A-Za-z_({]/.test(r.word.raw.replace(/'[^']*'/g, ''))) {
        add('npm/shell-vars', truncate(r.word.raw, 20), `${truncate(r.word.raw, 40)} is not expanded by cmd.exe (it uses %NAME%).`);
      }
    }

    if (missing.length) {
      const list = missing.slice(0, 4).map((n) => `"${n}"`).join(', ') + (missing.length > 4 ? ` and ${missing.length - 4} more` : '');
      const alt = missing.length === 1 && Object.hasOwn(POSIX_ALTERNATIVES, missing[0]) ? { fix: `Use ${POSIX_ALTERNATIVES[missing[0]]}.` } : {};
      // a missing command outranks a note about mkdir -p or find for the same rule
      issues.set('npm/posix-command', { feature: missing.slice(0, 3).map((n) => `\`${n}\``).join(', '), message: `${list} ${missing.length === 1 ? 'does' : 'do'} not exist in ${where}.`, extra: alt });
    } else if (softTrue && !issues.has('npm/posix-command')) {
      issues.set('npm/posix-command', { feature: `\`${softTrue}\``, message: `"${softTrue}" does not do what it does in a Unix shell: cmd.exe has no "${softTrue.split(' ')[1]}" command, so the script still fails.`, extra: { severity: 'warn', fix: softTrue.startsWith('||') ? 'Use "|| exit 0".' : undefined } });
    }

    if (!issues.size) continue;
    const emit = (rule, message, extra = {}) => ctx.report({ rule, file: c.file, line: c.line, message: `Script "${c.name}": ${message}${tail}`, snippet: truncate(c.code, 140), ...extra });

    // a script that is really a shell program gets one finding, not five
    const hard = [...issues].filter(([, v]) => v.extra.severity !== 'info' && v.extra.severity !== 'warn');
    const flow = shell === 'cmd' && CONTROL_FLOW.test(c.code.replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, '""'));
    if (shell === 'cmd' && (flow || hard.length >= 3)) {
      const features = [];
      if (flow) features.push('shell loops or tests');
      for (const [, v] of issues) if (v.extra.severity !== 'info' && features.length < 5) features.push(v.feature);
      emit('npm/unix-shell-script', `it is written for a Unix shell (${features.join(', ')}). cmd.exe cannot run it.`);
      continue;
    }
    for (const [rule, v] of issues) emit(rule, v.message, v.extra);
  }

  // ---- bin files without a shebang
  for (const { path, dir, pkg } of ctxs.packages) {
    if (isTestPath(path) || isFixturePath(path)) continue;
    const bins = typeof pkg.bin === 'string' ? { [pkg.name || 'bin']: pkg.bin } : pkg.bin && typeof pkg.bin === 'object' ? pkg.bin : {};
    const done = new Set();
    for (const [name, rel] of Object.entries(bins)) {
      if (typeof rel !== 'string') continue;
      const target = posix.join(dir, rel);
      if (done.has(target) || !repo.has(target) || !/\.[cm]?js$/.test(target)) continue;
      done.add(target);
      const text = await repo.text(target);
      if (text == null || !text.trim() || text.replace(/^\uFEFF/, '').startsWith('#!')) continue;
      const pkgText = await repo.text(path);
      ctx.report({
        rule: 'npm/bin-shebang',
        file: target,
        line: 1,
        message: `"${target}" is the "${name}" command in ${path} but does not start with a #! line. Installed, it runs as a shell script on Linux and macOS and opens in Windows Script Host on Windows.`,
        fix: '#!/usr/bin/env node',
        data: { path: target },
        related: [path + ':' + findJsonKeyLine(pkgText, lineIndex(pkgText), 'bin', name)],
      });
    }
  }
}

export { MACOS, LINUX };
