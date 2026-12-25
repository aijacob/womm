// The web page. It runs the same engine as the command line, in the browser.
// Everything shown here is built with DOM nodes and textContent: file names, code and messages
// from a checked project never pass through innerHTML.

import { scan, RULES, RULE_BY_ID } from '../core/engine.js';
import { explain } from '../core/explain.js';
import { formatMarkdown, formatJson, refLabels } from '../core/format.js';
import { ALL_OS, OS_LABEL } from '../core/meta.js';
import { Repo } from '../core/model.js';
import { plural } from '../core/util.js';
import { parseRepoInput, checkGithub, LoadError, LIMITS } from './github.js';
import { repoFromFiles, entriesFromInput, entriesFromHandle, entriesFromDrop } from './folder.js';

/* global __WOMM_SAMPLE__ */
const SAMPLE = __WOMM_SAMPLE__;

const $ = (id) => document.getElementById(id);
const sheet = $('report');
const field = $('q');
const go = $('go');

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

/** Text where `backticks` mark code. Returns nodes, never markup. */
function rich(text) {
  const out = [];
  const parts = String(text).split(/`([^`\n]+)`/);
  parts.forEach((part, i) => {
    if (!part) return;
    out.push(i % 2 ? h('code', null, part) : part);
  });
  return out;
}

const osList = (list) => list.map((o) => OS_LABEL[o]).join(', ');
const sourceLinks = (refs) => {
  const labels = refLabels(refs);
  return refs.flatMap((u, i) => [i ? ', ' : '', h('a', { href: u, rel: 'noopener' }, labels[i])]);
};
const FIRST = 10; // findings shown before "Show the other N"
const SEV_WORD = { error: 'will break', warn: 'at risk', info: 'note' };

// ------------------------------------------------------------------ state

const state = {
  run: 0, // increases with every check, so a slow one cannot overwrite a newer one
  result: null,
  source: null,
  os: null,
  sev: { error: true, warn: true, info: true },
  all: false, // long reports open with the first files only
};

// ------------------------------------------------------------------ the report

function stamp(os, result) {
  const per = result.summary.perOs[os];
  if (!per) {
    return h('button', { class: 'stamp', type: 'button', 'data-verdict': 'none', disabled: true, title: `${OS_LABEL[os]} is not one of the systems this project says it supports.` }, h('span', { class: 'os' }, OS_LABEL[os]), h('span', { class: 'verdict' }, 'Skipped'), h('span', { class: 'n' }, 'not a target'));
  }
  const word = per.verdict === 'breaks' ? 'Breaks' : per.verdict === 'risky' ? 'At risk' : 'Clear';
  const count =
    per.verdict === 'breaks'
      ? `${plural(per.error, 'problem')}${per.warn ? `, ${per.warn} at risk` : ''}`
      : per.verdict === 'risky'
        ? `${plural(per.warn, 'thing')} to look at`
        : result.stats.partial
          ? 'in the files read'
          : 'nothing found';
  return h(
    'button',
    {
      class: 'stamp',
      type: 'button',
      'data-verdict': per.verdict,
      'data-os': os,
      'aria-pressed': String(state.os === os),
      title: `Show only what affects ${OS_LABEL[os]}`,
      onclick: () => {
        state.os = state.os === os ? null : os;
        renderReport(false);
      },
    },
    h('span', { class: 'os' }, OS_LABEL[os]),
    h('span', { class: 'verdict' }, word),
    h('span', { class: 'n' }, count),
  );
}

/** A fix is either a sentence or the code to write. Code starts with something other than a capitalised word. */
const isProse = (s) => /^[A-Z][a-z']+[ ,:]/.test(s);

function fixNode(fix) {
  const lines = String(fix).split('\n');
  const p = h('p', { class: 'fix' }, h('b', null, 'Fix'), isProse(lines[0]) ? rich(lines[0]) : h('code', null, lines[0]));
  return lines.length > 1 ? [p, h('div', { class: 'fix' }, h('pre', null, lines.slice(1).join('\n')))] : [p];
}

function findingRow(f, source) {
  const lineHref = source.blob ? `${source.blob}/${f.file.split('/').map(encodeURIComponent).join('/')}#L${f.line}` : null;
  const ln = lineHref ? h('a', { class: 'ln', href: lineHref, rel: 'noopener', title: 'Open this line on GitHub' }, f.line) : h('span', { class: 'ln' }, f.line);
  const cells = ALL_OS.map((os) => (f.breaks.includes(os) ? h('span', { class: 'cell', title: `${SEV_WORD[f.severity]} on ${OS_LABEL[os]}` }, h('span', { class: `glyph ${f.severity}` })) : h('span', { class: 'cell off' })));
  return h(
    'li',
    { class: `finding sev-${f.severity}` },
    ln,
    h(
      'div',
      null,
      h('p', { class: 'msg' }, rich(f.message)),
      f.snippet ? h('pre', { class: 'snip' }, f.snippet) : null,
      f.fix ? fixNode(f.fix) : null,
      h(
        'p',
        { class: 'more' },
        h('a', { href: `#rule/${f.rule}` }, f.rule),
        h('span', { class: 'where' }, f.breaks.length ? `${SEV_WORD[f.severity]} on ${osList(f.breaks)}` : SEV_WORD[f.severity]),
        f.fixable ? h('span', null, 'womm --fix can repair this') : null,
      ),
    ),
    cells,
  );
}

function renderReport(animate) {
  const { result, source } = state;
  const t = result.summary.totals;
  const total = t.error + t.warn + t.info;
  const shown = result.findings.filter((f) => state.sev[f.severity] && (!state.os || f.breaks.includes(state.os)));

  const title = h('h2', null, source.href ? h('a', { href: source.href, rel: 'noopener' }, source.title) : source.title, source.tag ? h('span', { class: 'tag' }, source.tag) : null);
  const sum = h('p', { class: 'sum' });
  if (!total) sum.append(h('strong', null, 'Nothing found. '), `womm read ${plural(result.stats.files, 'file')} and none of its ${RULES.length} checks fired.`);
  else {
    const bits = [];
    if (t.error) bits.push(`${t.error} will break`);
    if (t.warn) bits.push(`${t.warn} at risk`);
    if (t.info) bits.push(plural(t.info, 'note'));
    sum.append(h('strong', null, `${plural(total, 'finding')}: ${bits.join(', ')}.`), ` ${source.detail || ''}`);
  }

  const head = h('div', { class: 'sheet-head' }, h('div', null, title, sum), h('div', { class: `stamps${animate ? ' thunk' : ''}` }, ALL_OS.map((os) => stamp(os, result))));
  const kids = [head];

  for (const note of [...(source.notices || []), ...result.notes]) kids.push(h('p', { class: 'notice' }, rich(note)));

  if (total) {
    const chip = (sev, label) =>
      t[sev]
        ? h(
            'button',
            {
              class: 'chip',
              type: 'button',
              'aria-pressed': String(state.sev[sev]),
              onclick: () => {
                state.sev[sev] = !state.sev[sev];
                renderReport(false);
              },
            },
            h('span', { class: `glyph ${sev}` }),
            `${t[sev]} ${label}`,
          )
        : null;
    kids.push(
      h(
        'div',
        { class: 'bar' },
        chip('error', 'will break'),
        chip('warn', 'at risk'),
        chip('info', t.info === 1 ? 'note' : 'notes'),
        state.os ? h('button', { class: 'chip', type: 'button', 'aria-pressed': 'true', onclick: () => ((state.os = null), renderReport(false)) }, `${OS_LABEL[state.os]} only. Show all`) : null,
        h('span', { class: 'gap' }),
        h('button', { class: 'act', type: 'button', onclick: (e) => copyText(formatMarkdown(result, { title: source.title }), e.currentTarget) }, 'Copy as Markdown'),
        h('button', { class: 'act', type: 'button', onclick: () => download(`womm-${source.file || 'report'}.json`, formatJson(result)) }, 'Download JSON'),
        source.share ? h('button', { class: 'act', type: 'button', onclick: (e) => copyText(source.share, e.currentTarget) }, 'Copy link') : null,
      ),
    );

    if (!shown.length) kids.push(h('p', { class: 'empty' }, h('strong', null, 'Nothing matches the filter. '), 'Turn a level back on, or show all systems.'));
    else {
      kids.push(h('div', { class: 'cols', 'aria-hidden': 'true' }, h('span', null, 'Line'), h('span', null, ''), ALL_OS.map((os) => h('span', null, OS_LABEL[os]))));
      const byFile = new Map();
      for (const f of shown) {
        if (!byFile.has(f.file)) byFile.set(f.file, []);
        byFile.get(f.file).push(f);
      }
      let listed = 0;
      for (const [file, list] of byFile) {
        if (!state.all && listed >= FIRST) break;
        listed += list.length;
        const href = source.blob ? `${source.blob}/${file.split('/').map(encodeURIComponent).join('/')}` : null;
        kids.push(h('section', { class: 'file' }, h('h3', null, href ? h('a', { href, rel: 'noopener' }, file) : file), h('ol', null, list.map((f) => findingRow(f, source)))));
      }
      if (listed < shown.length) {
        kids.push(h('p', { class: 'all' }, h('button', { class: 'act', type: 'button', onclick: () => ((state.all = true), renderReport(false)) }, `Show the other ${plural(shown.length - listed, 'finding')}`)));
      }
    }
  } else {
    kids.push(h('p', { class: 'empty' }, 'That is a good sign and no more. womm reads code and does not run it, so you still need CI on all three systems.'));
  }
  sheet.className = 'sheet';
  sheet.replaceChildren(...kids);
}

function showReport(result, source, animate = true) {
  state.result = result;
  state.source = source;
  state.os = null;
  state.sev = { error: true, warn: true, info: true };
  state.all = false;
  renderReport(animate);
}

function showBusy(text) {
  sheet.className = 'sheet';
  sheet.replaceChildren(h('p', { class: 'busy', role: 'status' }, text));
}

function showProblem(title, hint) {
  sheet.className = 'sheet problem';
  sheet.replaceChildren(h('h2', null, title), hint ? h('p', null, hint) : null, state.result ? h('p', { class: 'back' }, h('button', { class: 'act', type: 'button', onclick: () => renderReport(false) }, `Back to ${state.source.title}`)) : null);
}

// ------------------------------------------------------------------ explain

function ruleFacts(rule) {
  return [
    h('p', { class: 'breaks' }, rule.breaks.length ? `Breaks on ${osList(rule.breaks)}` : 'Reported once per project'),
    h('p', null, rich(rule.summary)),
    fixNode(rule.fix),
    h(
      'p',
      { class: 'small' },
      'Sources: ',
      sourceLinks(rule.refs),
    ),
  ];
}

function showExplain(text) {
  const matches = explain(text);
  const kids = [h('h2', null, matches.length ? 'What that error means' : 'womm does not recognise that message'), h('pre', { class: 'quoted' }, text.length > 1200 ? text.slice(0, 1200) + '\n...' : text)];
  if (!matches.length) {
    kids.push(
      h('p', { class: 'empty' }, h('strong', null, 'Try the first line of the error on its own. '), 'A long log hides the one line that matters. Or check the project itself: paste its GitHub address, or choose the folder. The list of every message womm knows is under "What it checks".'),
    );
  } else {
    const items = matches.map((m, i) => {
      const here = state.result ? state.result.findings.filter((f) => f.rule === m.rule.id) : [];
      return h(
        'li',
        { class: 'cause' },
        h(
          'div',
          null,
          h('h3', null, m.rule.title),
          ruleFacts(m.rule),
          h('p', { class: 'small' }, i === 0 ? 'Most likely cause. Matched on: ' : 'Matched on: ', h('code', null, m.symptom.length > 90 ? m.symptom.slice(0, 90) + '...' : m.symptom), ' ', h('a', { href: `#rule/${m.rule.id}` }, m.rule.id)),
          here.length
            ? h('p', { class: 'here' }, h('strong', null, `In ${state.source.title}: `), here.slice(0, 4).map((f, k) => [k ? ', ' : '', h('code', null, `${f.file}:${f.line}`)]), here.length > 4 ? ` and ${here.length - 4} more` : '')
            : null,
        ),
      );
    });
    kids.push(h('ol', { class: 'causes' }, items));
  }
  if (state.result) kids.push(h('p', { class: 'back' }, h('button', { class: 'act', type: 'button', onclick: () => renderReport(false) }, `Back to the report for ${state.source.title}`)));
  sheet.className = 'sheet';
  sheet.replaceChildren(...kids);
}

// ------------------------------------------------------------------ running a check

function sampleRepo() {
  const text = new Map(SAMPLE.files.map((f) => [f.path, f.text]));
  return new Repo({
    files: SAMPLE.files.map((f) => ({ path: f.path, size: f.size, mode: f.mode })),
    read: (p) => (text.has(p) ? text.get(p) : null),
    info: { source: 'sample', hasModes: true },
  });
}

async function runSample(animate) {
  const run = ++state.run;
  const result = await scan(sampleRepo(), {});
  if (run !== state.run) return;
  showReport(result, { title: 'broken-app', tag: 'a sample that works on exactly one machine', file: 'broken-app', detail: `${plural(result.stats.files, 'file')} read.` }, animate);
}

async function runGithub(target) {
  const run = ++state.run;
  const slug = `${target.owner}/${target.repo}`;
  setBusy(true);
  showBusy(`Asking GitHub for the files in ${slug}`);
  try {
    const out = await checkGithub(target, {
      scan: (repo) => scan(repo, {}),
      onProgress: (p) => {
        if (run !== state.run) return;
        if (p.phase === 'read' && p.total) showBusy(`Reading ${slug}: ${p.done} of ${p.total} files`);
      },
    });
    if (run !== state.run) return;
    const notices = [];
    if (out.truncated) notices.push('GitHub returned only part of the file list because this repo is very large.');
    if (out.stopped) notices.push('GitHub asked this page to slow down, so some files were not read.');
    if (out.partial) notices.push(`This is a partial check: womm read ${out.read} of the files it wanted, up to its limit of ${LIMITS.files} per repo. Run \`npx github:aijacob/womm\` inside the project for the full report.`);
    const base = `https://github.com/${slug}`;
    const share = `${location.origin}${location.pathname}#${slug}${target.ref ? '@' + target.ref : ''}`;
    try {
      history.replaceState(null, '', `#${slug}${target.ref ? '@' + target.ref : ''}`);
    } catch {
      /* not allowed in some embedded previews */
    }
    showReport(out.result, {
      title: slug,
      tag: target.ref ? `at ${target.ref}` : null,
      href: base,
      blob: `${base}/blob/${out.ref.split('/').map(encodeURIComponent).join('/')}`,
      file: slug.replace('/', '-'),
      share: location.protocol.startsWith('http') ? share : null,
      detail: `${out.read} of ${plural(out.files, 'file')} read.`,
      notices,
    });
  } catch (err) {
    if (run !== state.run) return;
    if (err instanceof LoadError) showProblem(err.message, err.hint);
    else showProblem('Something went wrong while checking that repo.', String((err && err.message) || err));
  } finally {
    if (run === state.run) setBusy(false);
  }
  sheet.scrollIntoView({ block: 'start' });
}

async function runFolder(load) {
  const run = ++state.run;
  setBusy(true);
  showBusy('Reading the folder');
  try {
    const picked = await load();
    if (run !== state.run) return;
    if (!picked || !picked.entries.length) {
      showProblem('No files to check.', 'Choose or drop the top folder of a project: the one that holds package.json, pyproject.toml, a Makefile or the .github folder.');
      return;
    }
    const repo = await repoFromFiles(picked.entries, { name: picked.name, truncated: picked.truncated });
    const result = await scan(repo, {});
    if (run !== state.run) return;
    const notices = ['A folder has no git file modes, so the executable-bit check cannot run here. The command line reads them from git.'];
    if (picked.truncated) notices.push('This folder is very large. womm stopped listing files at 50,000.');
    showReport(result, { title: picked.name, tag: 'from this computer, nothing uploaded', file: picked.name.replace(/[^\w.-]+/g, '-'), detail: `${plural(result.stats.files, 'file')} checked.`, notices });
  } catch (err) {
    if (run !== state.run) return;
    if (err && err.name === 'AbortError') {
      if (state.result) renderReport(false);
      else runSample(false);
    } else showProblem('The folder could not be read.', String((err && err.message) || err));
  } finally {
    if (run === state.run) setBusy(false);
  }
  sheet.scrollIntoView({ block: 'start' });
}

function setBusy(on) {
  go.disabled = on;
}

// ------------------------------------------------------------------ the field

function intent() {
  const v = field.value.trim();
  if (!v) return 'none';
  return parseRepoInput(v) ? 'repo' : 'error';
}

function syncField() {
  const kind = intent();
  go.textContent = kind === 'repo' ? 'Check repo' : kind === 'error' ? 'Explain error' : 'Check';
  field.rows = Math.max(1, Math.min(6, field.value.split('\n').length));
}

function submit() {
  const v = field.value.trim();
  const kind = intent();
  if (kind === 'none') {
    field.focus();
    return;
  }
  if (kind === 'repo') runGithub(parseRepoInput(v));
  else {
    state.run++;
    showExplain(v);
    sheet.scrollIntoView({ block: 'start' });
  }
}

$('ask').addEventListener('submit', (e) => {
  e.preventDefault();
  submit();
});
field.addEventListener('input', syncField);
field.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    submit();
  }
});

$('tries').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-try]');
  if (!b) return;
  if (b.dataset.try === 'sample') {
    field.value = '';
    syncField();
    runSample(true).then(() => sheet.scrollIntoView({ block: 'start' }));
    return;
  }
  field.value = b.dataset.value;
  syncField();
  submit();
});

// ------------------------------------------------------------------ folders

const picker = $('picker');
$('pick').addEventListener('click', () => {
  if (typeof window.showDirectoryPicker === 'function') {
    runFolder(async () => entriesFromHandle(await window.showDirectoryPicker()));
  } else picker.click();
});
picker.addEventListener('change', () => {
  const list = [...picker.files];
  picker.value = '';
  if (list.length) runFolder(async () => entriesFromInput(list));
});

const drop = $('drop');
let dragDepth = 0;
const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
window.addEventListener('dragenter', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth++;
  drop.hidden = false;
});
window.addEventListener('dragover', (e) => {
  if (hasFiles(e)) e.preventDefault();
});
window.addEventListener('dragleave', (e) => {
  if (!hasFiles(e)) return;
  dragDepth = Math.max(0, dragDepth - 1);
  if (!dragDepth) drop.hidden = true;
});
window.addEventListener('drop', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  dragDepth = 0;
  drop.hidden = true;
  const transfer = e.dataTransfer;
  const pending = entriesFromDrop(transfer); // must start inside the event, the items are gone afterwards
  runFolder(() => pending);
});

// ------------------------------------------------------------------ small tools

async function copyText(text, button) {
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    const ta = h('textarea', { class: 'sr', 'aria-hidden': 'true' });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
  }
  if (!button) return;
  const before = button.dataset.label || button.textContent;
  button.dataset.label = before;
  button.textContent = ok ? 'Copied' : 'Copy failed';
  setTimeout(() => {
    button.textContent = before;
  }, 1600);
}

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

for (const pre of document.querySelectorAll('pre[data-copy]')) {
  const code = pre.querySelector('code');
  pre.append(h('button', { class: 'copy', type: 'button', onclick: (e) => copyText(code.textContent, e.currentTarget) }, 'Copy'));
}

// ------------------------------------------------------------------ the catalogue

const ruleNodes = [];

/** The catalogue is written into the page when it is built, so it can be read without this script. */
function readCatalogue() {
  for (const r of RULES) {
    const node = document.getElementById(`rule/${r.id}`);
    ruleNodes.push({ rule: r, node, group: node.parentElement, hay: [r.id, r.title, r.summary, r.fix, ...r.symptoms].join('\n').toLowerCase() });
  }
}

function filterCatalogue() {
  const q = $('find').value.trim().toLowerCase();
  let shown = 0;
  const groups = new Map();
  for (const item of ruleNodes) {
    const hit = !q || item.hay.includes(q);
    item.node.hidden = !hit;
    if (hit) shown++;
    groups.set(item.group, (groups.get(item.group) || 0) + (hit ? 1 : 0));
  }
  for (const [group, n] of groups) {
    group.hidden = !n;
    group.open = !!q && n > 0;
  }
  $('find-count').textContent = q ? (shown ? `${shown} of ${plural(RULES.length, 'check')}` : 'No check mentions that. Try a shorter piece of the message.') : '';
}
$('find').addEventListener('input', filterCatalogue);

function openRuleFromHash() {
  const m = /^#rule\/(.+)$/.exec(decodeURIComponent(location.hash));
  if (!m || !RULE_BY_ID.has(m[1])) return false;
  $('find').value = '';
  filterCatalogue();
  const node = document.getElementById(`rule/${m[1]}`);
  node.parentElement.open = true;
  node.open = true;
  node.scrollIntoView({ block: 'center' });
  return true;
}
window.addEventListener('hashchange', () => {
  if (openRuleFromHash()) return;
  const target = parseRepoInput(decodeURIComponent(location.hash.slice(1)));
  if (target && `${target.owner}/${target.repo}` !== (state.source && state.source.title)) {
    field.value = decodeURIComponent(location.hash.slice(1));
    syncField();
    runGithub(target);
  }
});

// ------------------------------------------------------------------ start

readCatalogue();
syncField();
const first = parseRepoInput(decodeURIComponent(location.hash.slice(1)));
if (first) {
  field.value = decodeURIComponent(location.hash.slice(1));
  syncField();
  runGithub(first);
} else {
  runSample(false).then(openRuleFromHash);
}
