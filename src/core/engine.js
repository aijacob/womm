// Runs every rule over a Repo and turns raw reports into the final, filtered, sorted result.

import { MODULES, RULES, RULE_BY_ID } from './rules/index.js';
import { ALL_OS, OS_LABEL, SEVERITIES } from './meta.js';
import { makeMatcher, globToRegExp, lineIndex } from './util.js';
import { declaredTargets } from './model.js';
import { testedOperatingSystems } from './rules/ci.js';
import { CI_DIR, WORKFLOW } from './contexts.js';

export const VERSION = '1.0.0';

const OS_ALIASES = { windows: 'windows', win: 'windows', win32: 'windows', macos: 'macos', mac: 'macos', darwin: 'macos', osx: 'macos', linux: 'linux' };

export function parseTargets(value) {
  if (!value) return null;
  const list = Array.isArray(value) ? value : String(value).split(/[,\s]+/);
  const out = [];
  for (const raw of list) {
    const key = OS_ALIASES[String(raw).trim().toLowerCase()];
    if (!key) throw new UsageError(`Unknown operating system "${raw}". Use windows, macos or linux.`);
    if (!out.includes(key)) out.push(key);
  }
  return out.length ? out : null;
}

export class UsageError extends Error {}

/** Validate a config object (from .womm.json) and return a clean copy. */
export function normalizeConfig(raw, where = 'config') {
  const cfg = { targets: null, ignore: [], rules: {} };
  if (raw == null) return cfg;
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new UsageError(`${where}: expected an object.`);
  for (const key of Object.keys(raw)) {
    if (!['targets', 'ignore', 'rules', '$schema'].includes(key)) throw new UsageError(`${where}: unknown key "${key}". Known keys: targets, ignore, rules.`);
  }
  if (raw.targets != null) cfg.targets = parseTargets(raw.targets);
  if (raw.ignore != null) {
    if (!Array.isArray(raw.ignore) || raw.ignore.some((g) => typeof g !== 'string')) throw new UsageError(`${where}: "ignore" must be a list of glob patterns.`);
    cfg.ignore = raw.ignore;
  }
  if (raw.rules != null) {
    if (typeof raw.rules !== 'object' || Array.isArray(raw.rules)) throw new UsageError(`${where}: "rules" must be an object.`);
    for (const [id, level] of Object.entries(raw.rules)) {
      if (!['off', ...SEVERITIES].includes(level)) throw new UsageError(`${where}: rule "${id}" has level "${level}". Use off, error, warn or info.`);
      if (!matchRuleIds(id).length) throw new UsageError(`${where}: no rule matches "${id}". Run \`womm rules\` for the list.`);
      cfg.rules[id] = level;
    }
  }
  return cfg;
}

/** "js/env-var", "js/*" or "js" -> matching rule ids. */
export function matchRuleIds(pattern) {
  const p = String(pattern).trim();
  if (RULE_BY_ID.has(p)) return [p];
  const group = p.replace(/\/\*$/, '');
  if (MODULES.some((m) => m.name === group)) return RULES.filter((r) => r.group === group).map((r) => r.id);
  return [];
}

const SUPPRESS = /womm-ignore(-next-line|-file)?(?:[ \t]+([\w/*, -]+?))?[ \t]*(?:\*\/|-->|$)/;

function suppressed(finding, text, idxCache) {
  if (!text || !text.includes('womm-ignore')) return false;
  let idx = idxCache.get(finding.file);
  if (!idx) {
    idx = lineIndex(text);
    idxCache.set(finding.file, idx);
  }
  const check = (lineText, kind) => {
    const m = SUPPRESS.exec(lineText);
    if (!m) return false;
    if ((m[1] || '') !== kind) return false;
    if (!m[2]) return true;
    return m[2].split(/[,\s]+/).filter(Boolean).some((id) => id === finding.rule || matchRuleIds(id).includes(finding.rule));
  };
  for (let l = 1; l <= Math.min(10, idx.count); l++) if (check(idx.lineText(l), '-file')) return true;
  const line = finding.line || 1;
  if (check(idx.lineText(line), '')) return true;
  if (line > 1 && check(idx.lineText(line - 1), '-next-line')) return true;
  return false;
}

/**
 * @param {import('./model.js').Repo} repo
 * @param {{targets?:string[]|null, ignore?:string[], rules?:Record<string,string>, only?:string[]|null}} options
 */
export async function scan(repo, options = {}) {
  const started = Date.now();
  const declared = await declaredTargets(repo);
  const targets = options.targets && options.targets.length ? options.targets : declared.targets;
  const notes = options.targets && options.targets.length ? [] : [...declared.notes];

  // rule levels: defaults, then config overrides (group patterns first, exact ids last)
  const level = new Map(RULES.map((r) => [r.id, null]));
  const overrides = Object.entries(options.rules || {}).sort((a, b) => (RULE_BY_ID.has(a[0]) ? 1 : 0) - (RULE_BY_ID.has(b[0]) ? 1 : 0));
  for (const [pattern, lvl] of overrides) for (const id of matchRuleIds(pattern)) level.set(id, lvl);
  const only = options.only && options.only.length ? new Set(options.only.flatMap(matchRuleIds)) : null;
  const ignored = makeMatcher(options.ignore || []);

  const raw = [];
  const ruleErrors = [];
  const ctx = {
    repo,
    targets,
    report(f) {
      raw.push(f);
    },
  };

  for (const m of MODULES) {
    const wanted = m.mod.rules.some((r) => level.get(r.id) !== 'off' && (!only || only.has(r.id)));
    if (!wanted) continue;
    try {
      await m.mod.run(ctx);
    } catch (err) {
      ruleErrors.push({ group: m.name, message: String(err && err.stack ? err.stack : err) });
    }
  }

  const tested = await testedOperatingSystems(repo).catch(() => null);
  const idxCache = new Map();
  const seen = new Set();
  const findings = [];
  let suppressedCount = 0;
  for (const f of raw) {
    const rule = RULE_BY_ID.get(f.rule);
    if (!rule) {
      ruleErrors.push({ group: '?', message: 'unknown rule id reported: ' + f.rule });
      continue;
    }
    if (only && !only.has(rule.id)) continue;
    const lvl = level.get(rule.id);
    if (lvl === 'off') continue;
    let breaks = (f.breaks ?? rule.breaks).filter((os) => ALL_OS.includes(os));
    // a helper script in a CI folder only has to work on the machines CI uses
    if (breaks.length && CI_DIR.test(f.file) && !WORKFLOW.test(f.file) && rule.group !== 'files' && rule.group !== 'git') {
      const ciOs = tested || ['linux'];
      breaks = breaks.filter((os) => ciOs.includes(os));
      if (!breaks.length) continue;
    }
    const hit = ALL_OS.filter((os) => breaks.includes(os) && targets.includes(os));
    if (breaks.length && !hit.length) continue;
    if (ignored(f.file)) continue;
    const finding = {
      rule: rule.id,
      severity: lvl || f.severity || rule.severity,
      file: f.file,
      line: f.line || 1,
      breaks: breaks.length ? hit : [],
      message: f.message,
      fix: f.fix === undefined ? rule.fix : f.fix,
      snippet: f.snippet || null,
      related: f.related || [],
      fixable: FIXABLE.has(rule.id) && f.fixable !== false,
      data: f.data || null,
      title: rule.title,
    };
    const text = repo._text.get(f.file);
    if (suppressed(finding, text, idxCache)) {
      suppressedCount++;
      continue;
    }
    const key = `${finding.rule}|${finding.file}|${finding.line}|${finding.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    findings.push(finding);
  }

  // one extra note: findings that break an OS which CI never runs on
  if (level.get('ci/untested-os') !== 'off' && (!only || only.has('ci/untested-os'))) {
    if (tested) {
      const untested = targets.filter((os) => !tested.includes(os));
      for (const os of untested) {
        const n = findings.filter((f) => f.severity === 'error' && f.breaks.includes(os)).length;
        if (!n) continue;
        const rule = RULE_BY_ID.get('ci/untested-os');
        findings.push({
          rule: rule.id,
          severity: level.get(rule.id) || rule.severity,
          file: '.github/workflows',
          line: 1,
          breaks: [os],
          message: `${n} ${n === 1 ? 'finding breaks' : 'findings break'} ${OS_LABEL[os]}, and no workflow runs on ${OS_LABEL[os]} (CI covers ${tested.map((o) => OS_LABEL[o]).join(' and ')}). Nothing will catch ${n === 1 ? 'it' : 'them'} before a user does.`,
          fix: rule.fix,
          snippet: null,
          related: [],
          fixable: false,
          title: rule.title,
        });
      }
    }
  }

  // files with errors first; inside a file, top to bottom
  const order = { error: 0, warn: 1, info: 2 };
  const worst = new Map();
  for (const f of findings) worst.set(f.file, Math.min(worst.get(f.file) ?? 9, order[f.severity]));
  findings.sort((a, b) => worst.get(a.file) - worst.get(b.file) || (a.file < b.file ? -1 : a.file > b.file ? 1 : 0) || a.line - b.line || order[a.severity] - order[b.severity] || (a.rule < b.rule ? -1 : 1));

  return {
    version: VERSION,
    targets,
    notes,
    findings,
    summary: summarize(findings, targets),
    stats: {
      files: repo.files.length,
      suppressed: suppressedCount,
      partial: !!repo.info.partial,
      unread: repo.unread,
      ms: Date.now() - started,
      source: repo.info.source,
      ruleErrors,
    },
  };
}

export const FIXABLE = new Set(['git/eol-unpinned', 'git/crlf-script', 'git/batch-lf', 'git/exec-bit', 'npm/bin-shebang']);

export function summarize(findings, targets) {
  const perOs = {};
  for (const os of targets) perOs[os] = { error: 0, warn: 0, verdict: 'ok' };
  const totals = { error: 0, warn: 0, info: 0 };
  for (const f of findings) {
    totals[f.severity]++;
    if (f.severity === 'info') continue;
    for (const os of f.breaks) if (perOs[os]) perOs[os][f.severity]++;
  }
  for (const os of targets) perOs[os].verdict = perOs[os].error ? 'breaks' : perOs[os].warn ? 'risky' : 'ok';
  return { perOs, totals };
}

/** Stable identity of a finding that survives line shifts. Used by baselines. */
export function fingerprint(f) {
  const text = `${f.rule}|${f.file}|${f.message.replace(/\d+/g, '#')}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export { RULES, RULE_BY_ID, MODULES, globToRegExp };
