// Output formats. Everything here is pure text in, text out, so the web page can share it.

import { OS_LABEL } from './meta.js';
import { RULE_BY_ID } from './rules/index.js';
import { fingerprint } from './engine.js';

const VERDICT_WORD = { breaks: 'will break', risky: 'at risk', ok: 'nothing found' };

/** Short names for a rule's sources: the site, plus the page when one site is cited twice. */
export function refLabels(refs) {
  const hosts = refs.map((u) => new URL(u).hostname.replace(/^www\./, ''));
  return refs.map((u, i) => {
    if (hosts.filter((h) => h === hosts[i]).length === 1) return hosts[i];
    const url = new URL(u);
    const tail = (url.hash.length > 1 ? url.hash.slice(1) : url.pathname.split('/').filter(Boolean).pop() || '').replace(/\.(?:html?|md)$/, '');
    return tail ? `${hosts[i]}: ${tail.length > 34 ? tail.slice(0, 34) + '...' : tail}` : hosts[i];
  });
}

export function docsUrl(ruleId) {
  return `https://github.com/aijacob/womm/blob/main/docs/rules.md#${ruleId.replace('/', '')}`;
}

function countLine(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function makePaint(color) {
  const wrap = (a, b) => (s) => (color ? `\x1b[${a}m${s}\x1b[${b}m` : String(s));
  return { red: wrap(31, 39), yellow: wrap(33, 39), green: wrap(32, 39), cyan: wrap(36, 39), dim: wrap(2, 22), bold: wrap(1, 22) };
}

/**
 * Terminal report. ASCII only, so it prints correctly in every Windows console.
 * @param {object} result from scan()
 * @param {{color?:boolean, quiet?:boolean, width?:number, name?:string}} opts
 */
export function formatText(result, opts = {}) {
  const c = makePaint(!!opts.color);
  const out = [];
  const sev = { error: c.red('error'), warn: c.yellow('warn '), info: c.cyan('info ') };
  const shown = opts.quiet ? result.findings.filter((f) => f.severity === 'error') : result.findings;

  let lastFile = null;
  for (const f of shown) {
    if (f.file !== lastFile) {
      out.push('');
      out.push(c.bold(f.file));
      lastFile = f.file;
    }
    const where = String(f.line).padStart(5);
    const breaks = f.breaks.length ? c.dim('  breaks ' + f.breaks.map((o) => OS_LABEL[o]).join(', ')) : '';
    out.push(`${c.dim(where)}  ${sev[f.severity]}  ${f.message}`);
    if (f.snippet) out.push(`${' '.repeat(14)}${c.dim('> ' + f.snippet)}`);
    if (f.fix) {
      const lines = String(f.fix).split('\n');
      out.push(`${' '.repeat(14)}${c.green('fix: ')}${lines[0]}`);
      for (const l of lines.slice(1, 6)) out.push(`${' '.repeat(19)}${l}`);
    }
    out.push(`${' '.repeat(14)}${c.dim(f.rule)}${breaks}`);
  }

  out.push('');
  const s = result.summary;
  const width = Math.max(...result.targets.map((o) => OS_LABEL[o].length));
  for (const os of result.targets) {
    const p = s.perOs[os];
    const label = OS_LABEL[os].padEnd(width);
    if (p.verdict === 'breaks') out.push(`  ${c.red('FAIL')}  ${c.bold(label)}  ${countLine(p.error, 'problem')} will break it${p.warn ? `, ${p.warn} more at risk` : ''}`);
    else if (p.verdict === 'risky') out.push(`  ${c.yellow('RISK')}  ${c.bold(label)}  ${countLine(p.warn, 'thing')} may break it`);
    else out.push(`  ${c.green(' OK ')}  ${c.bold(label)}  nothing found`);
  }
  out.push('');

  const t = s.totals;
  const bits = [];
  if (t.error) bits.push(c.red(countLine(t.error, 'error')));
  if (t.warn) bits.push(c.yellow(countLine(t.warn, 'warning')));
  if (t.info) bits.push(countLine(t.info, 'note'));
  const fixable = result.findings.filter((f) => f.fixable).length;
  out.push(`  ${bits.length ? bits.join(', ') : c.green('No portability problems found')} in ${countLine(result.stats.files, 'file')} (${result.stats.ms} ms)`);
  if (fixable && !opts.fixed) out.push(c.dim(`  ${fixable} of these can be fixed for you: womm --fix`));
  if (opts.quiet && result.findings.length > shown.length) out.push(c.dim(`  ${result.findings.length - shown.length} warnings and notes hidden by --quiet`));
  if (result.stats.suppressed) out.push(c.dim(`  ${countLine(result.stats.suppressed, 'finding')} silenced by womm-ignore comments`));
  for (const n of result.notes) out.push(c.dim(`  note: ${n}`));
  if (result.stats.partial) out.push(c.yellow('  Only part of this repository was read, so this result is incomplete.'));
  for (const e of result.stats.ruleErrors) out.push(c.red(`  womm bug: the ${e.group} checks crashed and were skipped. Please report it: https://github.com/aijacob/womm/issues\n  ${e.message.split('\n')[0]}`));
  // every problem is on one system: say how to opt out, in case the project does not support it
  const hit = result.targets.filter((os) => s.perOs[os].error || s.perOs[os].warn);
  if (hit.length === 1 && result.targets.length > 1 && s.perOs[hit[0]].error) {
    const rest = result.targets.filter((os) => os !== hit[0]);
    out.push(c.dim(`  Not supporting ${OS_LABEL[hit[0]]}? Check the others only: womm --os ${rest.join(',')}  (or "targets" in .womm.json)`));
  }
  if (t.error || t.warn) out.push(c.dim('  Explain a rule: womm rules <id>      Silence one line: add a "womm-ignore" comment'));
  out.push('');
  return out.join('\n');
}

export function formatJson(result) {
  return JSON.stringify(
    {
      womm: result.version,
      targets: result.targets,
      summary: result.summary,
      findings: result.findings.map((f) => ({ ...f, fingerprint: fingerprint(f), docs: docsUrl(f.rule) })),
      notes: result.notes,
      stats: result.stats,
    },
    null,
    2,
  );
}

/** SARIF 2.1.0, for GitHub code scanning. */
export function formatSarif(result) {
  const used = [...new Set(result.findings.map((f) => f.rule))];
  const levels = { error: 'error', warn: 'warning', info: 'note' };
  return JSON.stringify(
    {
      $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
      version: '2.1.0',
      runs: [
        {
          tool: {
            driver: {
              name: 'womm',
              version: result.version,
              informationUri: 'https://github.com/aijacob/womm',
              rules: used.map((id) => {
                const r = RULE_BY_ID.get(id);
                return {
                  id,
                  name: id,
                  shortDescription: { text: r.title },
                  fullDescription: { text: r.summary },
                  help: { text: `${r.summary}\n\nFix: ${r.fix}`, markdown: `${r.summary}\n\n**Fix:** ${r.fix}` },
                  helpUri: docsUrl(id),
                  defaultConfiguration: { level: levels[r.severity] },
                  properties: { tags: ['portability', ...r.breaks] },
                };
              }),
            },
          },
          results: result.findings.map((f) => ({
            ruleId: f.rule,
            ruleIndex: used.indexOf(f.rule),
            level: levels[f.severity],
            message: { text: f.breaks.length ? `${f.message} (breaks ${f.breaks.map((o) => OS_LABEL[o]).join(', ')})` : f.message },
            locations: [{ physicalLocation: { artifactLocation: { uri: encodeURI(f.file), uriBaseId: '%SRCROOT%' }, region: { startLine: f.line } } }],
            partialFingerprints: { 'womm/v1': fingerprint(f) },
          })),
        },
      ],
    },
    null,
    2,
  );
}

function mdEscape(s) {
  return String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

/** Markdown, for pull request comments and the GitHub job summary. */
export function formatMarkdown(result, opts = {}) {
  const out = [];
  const s = result.summary;
  out.push(`## womm: ${s.totals.error ? 'this will not work on every machine' : s.totals.warn ? 'mostly portable, with risks' : 'works on every machine we checked'}`);
  out.push('');
  out.push('| | Operating system | Result |');
  out.push('|---|---|---|');
  for (const os of result.targets) {
    const p = s.perOs[os];
    const icon = p.verdict === 'breaks' ? 'FAIL' : p.verdict === 'risky' ? 'RISK' : 'OK';
    const detail = p.verdict === 'breaks' ? `${countLine(p.error, 'problem')} will break it${p.warn ? `, ${p.warn} more at risk` : ''}` : p.verdict === 'risky' ? `${countLine(p.warn, 'thing')} may break it` : VERDICT_WORD.ok;
    out.push(`| ${icon} | **${OS_LABEL[os]}** | ${detail} |`);
  }
  out.push('');
  const limit = opts.limit ?? 60;
  const list = result.findings.slice(0, limit);
  if (list.length) {
    out.push('| Where | Breaks | What |');
    out.push('|---|---|---|');
    for (const f of list) {
      const sev = f.severity === 'error' ? '**error**' : f.severity === 'warn' ? '**warning**' : 'note';
      const fix = f.fix ? `<br>**Fix:** ${String(f.fix).split('\n').map(mdEscape).join('<br>')}` : '';
      out.push(`| \`${mdEscape(f.file)}:${f.line}\` | ${f.breaks.map((o) => OS_LABEL[o]).join(', ') || 'none'} | ${sev}: ${mdEscape(f.message)}${fix}<br>[\`${f.rule}\`](${docsUrl(f.rule)}) |`);
    }
    if (result.findings.length > limit) out.push(`\n${result.findings.length - limit} more not shown.`);
  }
  out.push('');
  return out.join('\n');
}

function ghEscape(s, prop) {
  let v = String(s).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  if (prop) v = v.replace(/:/g, '%3A').replace(/,/g, '%2C');
  return v;
}

/** GitHub Actions annotations (one workflow command per finding). */
export function formatGithub(result) {
  const cmd = { error: 'error', warn: 'warning', info: 'notice' };
  const lines = [];
  for (const f of result.findings) {
    const breaks = f.breaks.length ? ` Breaks ${f.breaks.map((o) => OS_LABEL[o]).join(', ')}.` : '';
    const fix = f.fix ? ` Fix: ${String(f.fix).split('\n').join(' ')}` : '';
    lines.push(`::${cmd[f.severity]} file=${ghEscape(f.file, true)},line=${f.line},title=${ghEscape('womm ' + f.rule, true)}::${ghEscape(f.message + breaks + fix)}`);
  }
  return lines.join('\n');
}

/** A README badge for a clean result. */
export function badgeMarkdown(result) {
  const ok = result.targets.filter((os) => result.summary.perOs[os].verdict !== 'breaks');
  const label = ok.length === result.targets.length ? result.targets.map((o) => OS_LABEL[o]).join(' | ') : 'not everywhere yet';
  const color = ok.length === result.targets.length ? '2ea44f' : 'd73a49';
  const enc = encodeURIComponent(label).replace(/-/g, '--');
  return `[![works on: ${label}](https://img.shields.io/badge/works_on-${enc}-${color})](https://github.com/aijacob/womm)`;
}

export function formatRuleList(rules, opts = {}) {
  const c = makePaint(!!opts.color);
  const out = [];
  let group = null;
  for (const r of rules) {
    if (r.group !== group) {
      out.push('');
      out.push(c.bold(r.groupTitle));
      group = r.group;
    }
    const breaks = r.breaks.length ? r.breaks.map((o) => OS_LABEL[o]).join(', ') : 'none';
    out.push(`  ${r.id.padEnd(30)} ${c.dim(r.severity.padEnd(5))} ${r.title} ${c.dim('[' + breaks + ']')}`);
  }
  out.push('');
  return out.join('\n');
}

export function formatRule(r, opts = {}) {
  const c = makePaint(!!opts.color);
  const out = [];
  out.push('');
  out.push(`${c.bold(r.id)}  ${c.dim(r.severity)}`);
  out.push(r.title);
  out.push('');
  out.push(`Breaks: ${r.breaks.length ? r.breaks.map((o) => OS_LABEL[o]).join(', ') : 'nothing by itself'}`);
  out.push('');
  out.push(r.summary);
  out.push('');
  out.push(c.green('Fix'));
  out.push(r.fix);
  if (r.symptoms.length) {
    out.push('');
    out.push(c.bold('What it looks like when it breaks'));
    for (const s of r.symptoms.slice(0, 8)) out.push('  ' + s);
  }
  if (r.refs.length) {
    out.push('');
    out.push(c.bold('Sources'));
    for (const u of r.refs) out.push('  ' + u);
  }
  out.push('');
  out.push(c.dim(`Turn it off in .womm.json: { "rules": { "${r.id}": "off" } }`));
  out.push('');
  return out.join('\n');
}

export { makePaint };
