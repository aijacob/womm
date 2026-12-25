import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { scan, parseTargets, normalizeConfig, matchRuleIds, fingerprint, summarize, UsageError, VERSION, RULES, RULE_BY_ID } from '../core/engine.js';
import { explain } from '../core/explain.js';
import { formatText, formatJson, formatSarif, formatMarkdown, formatGithub, formatRuleList, formatRule, badgeMarkdown, makePaint } from '../core/format.js';
import { OS_LABEL } from '../core/meta.js';
import { repoFromDir, changedFiles } from './scan-fs.js';
import { applyFixes } from './fix.js';

const HELP = `womm ${VERSION}
"Works on my machine" is not a test result. womm finds what in a project will
break on Windows, macOS or Linux before someone else hits it.

Usage
  womm [folder]                 check a project (default: the current folder)
  womm explain "<error text>"   say why an error from another machine happens,
                                and where in this project it comes from
  womm rules [id]               list every check, or explain one
  womm init                     write a starter .womm.json

Options
  --os <list>          operating systems to check for: windows,macos,linux
                       (default: all three, or what the project declares)
  --fix                apply the safe fixes: line endings, executable bits,
                       missing #! lines
  --format <name>      text (default), json, sarif, markdown or github
  --out <file>         write the report to a file instead of the terminal
  --fail-on <level>    exit 1 on: error (default), warn, or never
  --rule <ids>         only run these checks (comma separated; "sh" or "sh/*"
                       selects a whole group)
  --ignore <glob>      skip matching paths (can be repeated)
  --changed [ref]      only report files changed since a git ref (default HEAD)
  --baseline <file>    hide findings recorded in this file
  --write-baseline <file>   record today's findings so only new ones show up
  --badge              print a README badge for the result
  --quiet              show errors only
  --no-color           plain output
  --no-git             read the folder as it is, without asking git
  --config <file>      use this config instead of .womm.json
  -v, --version        print the version
  -h, --help           print this text

Exit codes
  0  nothing at or above --fail-on      1  findings      2  womm could not run

Docs: https://github.com/aijacob/womm
`;

function parseArgs(argv) {
  const opts = { _: [], ignore: [], format: null, failOn: 'error' };
  const takesValue = { '--os': 'os', '--format': 'format', '--out': 'out', '--fail-on': 'failOn', '--rule': 'rule', '--ignore': 'ignore', '--baseline': 'baseline', '--write-baseline': 'writeBaseline', '--config': 'config' };
  const flags = { '--fix': 'fix', '--quiet': 'quiet', '-q': 'quiet', '--no-color': 'noColor', '--no-git': 'noGit', '--badge': 'badge', '--help': 'help', '-h': 'help', '--version': 'version', '-v': 'version', '--json': 'json' };
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i];
    if (a === '--') {
      opts._.push(...argv.slice(i + 1));
      break;
    }
    let inline = null;
    if (a.startsWith('--') && a.includes('=')) {
      inline = a.slice(a.indexOf('=') + 1);
      a = a.slice(0, a.indexOf('='));
    }
    if (a === '--changed') {
      const next = argv[i + 1];
      if (inline != null) opts.changed = inline;
      else if (next && !next.startsWith('-') && opts._.length > 0) opts.changed = argv[++i];
      else opts.changed = 'HEAD';
      continue;
    }
    if (takesValue[a]) {
      const v = inline != null ? inline : argv[++i];
      if (v == null || (inline == null && v.startsWith('--'))) throw new UsageError(`${a} needs a value.`);
      if (a === '--ignore') opts.ignore.push(v);
      else opts[takesValue[a]] = v;
      continue;
    }
    if (flags[a]) {
      opts[flags[a]] = true;
      continue;
    }
    if (a.startsWith('-') && a !== '-') throw new UsageError(`Unknown option ${a}. Run womm --help.`);
    opts._.push(a);
  }
  if (opts.json) opts.format = 'json';
  return opts;
}

async function loadConfig(root, explicit) {
  if (explicit) {
    const p = path.resolve(explicit);
    let raw;
    try {
      raw = JSON.parse((await fsp.readFile(p, 'utf8')).replace(/^\uFEFF/, ''));
    } catch (err) {
      throw new UsageError(`Could not read config ${explicit}: ${err.message}`);
    }
    return normalizeConfig(raw, explicit);
  }
  const file = path.join(root, '.womm.json');
  if (fs.existsSync(file)) {
    let raw;
    try {
      raw = JSON.parse((await fsp.readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
    } catch (err) {
      throw new UsageError(`.womm.json is not valid JSON: ${err.message}`);
    }
    return normalizeConfig(raw, '.womm.json');
  }
  const pkgFile = path.join(root, 'package.json');
  if (fs.existsSync(pkgFile)) {
    try {
      const pkg = JSON.parse((await fsp.readFile(pkgFile, 'utf8')).replace(/^\uFEFF/, ''));
      if (pkg && pkg.womm) return normalizeConfig(pkg.womm, 'package.json "womm"');
    } catch (err) {
      if (err instanceof UsageError) throw err;
    }
  }
  return normalizeConfig(null);
}

function wantColor(opts, stream) {
  if (opts.noColor || process.env.NO_COLOR) return false;
  if (process.env.FORCE_COLOR && process.env.FORCE_COLOR !== '0') return true;
  return !!(stream && stream.isTTY);
}

async function readStdin() {
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 20_000_000) throw new UsageError('That is more than 20 MB of input. Pipe a smaller part of the log.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * @param {string[]} argv arguments after the program name
 * @param {{stdout?:{write:Function,isTTY?:boolean}, stderr?:{write:Function}}} [io]
 * @returns {Promise<number>} exit code
 */
export async function main(argv, io = {}) {
  const stdout = io.stdout || process.stdout;
  const stderr = io.stderr || process.stderr;
  let opts;
  try {
    opts = parseArgs(argv);
    if (opts.help) {
      stdout.write(HELP);
      return 0;
    }
    if (opts.version) {
      stdout.write(VERSION + '\n');
      return 0;
    }
    const command = ['explain', 'rules', 'init'].includes(opts._[0]) ? opts._.shift() : 'check';
    if (command === 'rules') return cmdRules(opts, stdout);
    if (command === 'init') return await cmdInit(opts, stdout);
    if (command === 'explain') return await cmdExplain(opts, stdout);
    return await cmdCheck(opts, stdout, stderr);
  } catch (err) {
    if (err instanceof UsageError) {
      stderr.write(`womm: ${err.message}\n`);
      return 2;
    }
    throw err;
  }
}

function cmdRules(opts, stdout) {
  const color = wantColor(opts, stdout);
  const id = opts._[0];
  if (!id) {
    stdout.write(formatRuleList(RULES, { color }));
    stdout.write(`  ${RULES.length} checks. Details: womm rules <id>\n\n`);
    return 0;
  }
  const ids = matchRuleIds(id);
  if (!ids.length) throw new UsageError(`No check is called "${id}". Run \`womm rules\` for the list.`);
  if (ids.length > 1) stdout.write(formatRuleList(ids.map((x) => RULE_BY_ID.get(x)), { color }));
  else stdout.write(formatRule(RULE_BY_ID.get(ids[0]), { color }));
  return 0;
}

async function cmdInit(opts, stdout) {
  const root = path.resolve(opts._[0] || '.');
  const file = path.join(root, '.womm.json');
  if (fs.existsSync(file)) {
    stdout.write('.womm.json already exists. Nothing changed.\n');
    return 0;
  }
  const config = { $schema: 'https://raw.githubusercontent.com/aijacob/womm/main/schema.json', targets: ['windows', 'macos', 'linux'], ignore: [], rules: {} };
  await fsp.writeFile(file, JSON.stringify(config, null, 2) + '\n');
  stdout.write(
    [
      'Wrote .womm.json',
      '',
      '  targets   the operating systems you promise to support',
      '  ignore    glob patterns for paths womm should skip',
      '  rules     set a check to "off", "info", "warn" or "error"',
      '',
      'Run it in CI (.github/workflows/womm.yml):',
      '',
      '  name: womm',
      '  on: [push, pull_request]',
      '  jobs:',
      '    womm:',
      '      runs-on: ubuntu-latest',
      '      steps:',
      '        - uses: actions/checkout@v7',
      '        - uses: aijacob/womm@v1',
      '',
    ].join('\n'),
  );
  return 0;
}

async function cmdExplain(opts, stdout) {
  const color = wantColor(opts, stdout);
  const c = makePaint(color);
  let text;
  let dir = '.';
  const rest = [...opts._];
  if (rest.length && rest[rest.length - 1] !== '-' && rest.length > 1 && fs.existsSync(rest[rest.length - 1]) && fs.statSync(rest[rest.length - 1]).isDirectory()) dir = rest.pop();
  if (!rest.length || rest[0] === '-') {
    if (process.stdin.isTTY) throw new UsageError('Give the error text: womm explain "spawn npm ENOENT"   (or pipe a log: some-command 2>&1 | womm explain -)');
    text = await readStdin();
  } else text = rest.join(' ');

  const matches = explain(text);
  if (!matches.length) {
    stdout.write(
      [
        '',
        'womm does not recognise that error.',
        '',
        'It knows the messages that operating system differences produce (line endings, case,',
        'shells, missing commands, paths). This one may have another cause, or womm may be',
        'missing it. If you think it should be here, open an issue with the full message:',
        'https://github.com/aijacob/womm/issues',
        '',
      ].join('\n'),
    );
    return 1;
  }

  const out = [''];
  matches.forEach((m, i) => {
    const r = m.rule;
    out.push(`${c.bold(i === 0 ? 'Most likely' : 'Or')}: ${r.title}  ${c.dim(r.id)}`);
    out.push(`  ${r.summary}`);
    out.push(`  ${c.dim('matched:')} ${m.symptom}`);
    out.push(`  ${c.green('fix:')} ${r.fix.split('\n').join('\n       ')}`);
    out.push('');
  });

  // now look for the cause in this project
  let found = [];
  try {
    const root = path.resolve(dir);
    const repo = await repoFromDir(root, { git: !opts.noGit });
    if (repo.files.length) {
      const config = await loadConfig(root, opts.config);
      const result = await scan(repo, { targets: parseTargets(opts.os) || config.targets, ignore: [...config.ignore, ...opts.ignore], rules: {}, only: matches.map((m) => m.rule.id) });
      found = result.findings;
    }
  } catch {
    found = [];
  }
  if (found.length) {
    out.push(c.bold(`In this project (${found.length}):`));
    for (const f of found.slice(0, 12)) {
      out.push(`  ${f.file}:${f.line}  ${c.dim(f.rule)}`);
      out.push(`    ${f.message}`);
    }
    if (found.length > 12) out.push(c.dim(`  and ${found.length - 12} more: womm --rule ${matches[0].rule.id}`));
  } else {
    out.push(c.dim('womm did not find that pattern in this folder. Run it inside the project the error came from.'));
  }
  out.push('');
  stdout.write(out.join('\n'));
  return 0;
}

async function cmdCheck(opts, stdout, stderr) {
  if (opts._.length > 1) throw new UsageError(`Give one folder to check (got ${opts._.length}).`);
  const dir = opts._[0] || '.';
  const root = path.resolve(dir);
  if (!fs.existsSync(root)) throw new UsageError(`No such folder: ${dir}`);
  if (!fs.statSync(root).isDirectory()) throw new UsageError(`womm checks a project folder, and ${dir} is a file. Try: womm ${path.dirname(dir) || '.'}`);
  const format = opts.format || 'text';
  if (!['text', 'json', 'sarif', 'markdown', 'github'].includes(format)) throw new UsageError(`Unknown format "${format}". Use text, json, sarif, markdown or github.`);
  if (!['error', 'warn', 'never'].includes(opts.failOn)) throw new UsageError(`--fail-on takes error, warn or never (got "${opts.failOn}").`);
  let only = null;
  if (opts.rule) {
    only = [];
    for (const id of opts.rule.split(',').map((s) => s.trim()).filter(Boolean)) {
      if (!matchRuleIds(id).length) throw new UsageError(`No check is called "${id}". Run \`womm rules\` for the list.`);
      only.push(id);
    }
  }

  const config = await loadConfig(root, opts.config);
  const scanOptions = { targets: parseTargets(opts.os) || config.targets, ignore: [...config.ignore, ...opts.ignore], rules: config.rules, only };

  let repo = await repoFromDir(root, { git: !opts.noGit });
  let result = await scan(repo, scanOptions);
  let fixReport = null;

  if (opts.fix) {
    fixReport = await applyFixes(result, root);
    if (fixReport.done.length) {
      repo = await repoFromDir(root, { git: !opts.noGit });
      result = await scan(repo, scanOptions);
    }
  }

  // narrow to changed files, then drop what the baseline already knows
  if (opts.changed) {
    const changed = changedFiles(root, opts.changed);
    if (!changed) throw new UsageError('--changed needs a git repository.');
    result.findings = result.findings.filter((f) => changed.has(f.file) || f.related.some((r) => changed.has(String(r).replace(/:\d+$/, ''))));
    result.summary = summarize(result.findings, result.targets);
  }
  if (opts.writeBaseline) {
    const data = { womm: VERSION, note: 'Findings that existed when this file was written. womm --baseline hides them.', findings: [...new Set(result.findings.map(fingerprint))].sort() };
    await fsp.writeFile(path.resolve(opts.writeBaseline), JSON.stringify(data, null, 2) + '\n');
    stdout.write(`Recorded ${data.findings.length} findings in ${opts.writeBaseline}. Check with: womm --baseline ${opts.writeBaseline}\n`);
    return 0;
  }
  let baselined = 0;
  if (opts.baseline) {
    let known;
    try {
      known = new Set(JSON.parse(await fsp.readFile(path.resolve(opts.baseline), 'utf8')).findings);
    } catch (err) {
      throw new UsageError(`Could not read baseline ${opts.baseline}: ${err.message}`);
    }
    const before = result.findings.length;
    result.findings = result.findings.filter((f) => !known.has(fingerprint(f)));
    baselined = before - result.findings.length;
    result.summary = summarize(result.findings, result.targets);
  }

  const color = wantColor(opts, stdout) && !opts.out;
  let body;
  if (format === 'json') body = formatJson(result) + '\n';
  else if (format === 'sarif') body = formatSarif(result) + '\n';
  else if (format === 'markdown') body = formatMarkdown(result);
  else if (format === 'github') {
    const ann = formatGithub(result);
    body = (ann ? ann + '\n' : '') + formatText(result, { color: false, quiet: opts.quiet });
    const summaryFile = process.env.GITHUB_STEP_SUMMARY;
    if (summaryFile) {
      try {
        await fsp.appendFile(summaryFile, formatMarkdown(result) + '\n');
      } catch {
        /* the summary is a nicety; the annotations already carry everything */
      }
    }
  } else {
    body = formatText(result, { color, quiet: opts.quiet, fixed: !!opts.fix });
    if (fixReport) {
      const c = makePaint(color);
      const lines = [];
      if (fixReport.done.length) {
        lines.push(c.green(`  Fixed ${fixReport.done.length}:`));
        for (const d of fixReport.done) lines.push('    ' + d);
      } else lines.push('  Nothing to fix automatically.');
      for (const f of fixReport.failed) lines.push(c.red('    could not fix ' + f));
      if (fixReport.followUp.length) {
        lines.push('  Then run:');
        for (const f of [...new Set(fixReport.followUp)]) lines.push('    ' + f);
      }
      body += lines.join('\n') + '\n\n';
    }
    if (baselined) body += `  ${baselined} known ${baselined === 1 ? 'finding' : 'findings'} hidden by the baseline.\n\n`;
    if (opts.badge) body += '  README badge:\n  ' + badgeMarkdown(result) + '\n\n';
  }

  if (opts.out) {
    await fsp.writeFile(path.resolve(opts.out), body);
    const t = result.summary.totals;
    stdout.write(`womm: ${t.error} errors, ${t.warn} warnings, ${t.info} notes. Report written to ${opts.out}\n`);
  } else stdout.write(body);

  if (result.stats.ruleErrors.length && format !== 'text' && format !== 'github') {
    for (const e of result.stats.ruleErrors) stderr.write(`womm bug: the ${e.group} checks crashed and were skipped: ${e.message.split('\n')[0]}\n`);
  }
  const t = result.summary.totals;
  if (opts.failOn === 'never') return 0;
  if (t.error || (opts.failOn === 'warn' && t.warn)) return 1;
  return 0;
}

export { OS_LABEL };
