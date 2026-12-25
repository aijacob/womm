// "Button.js" imported as "./button". Windows and macOS find the file anyway; Linux does not.
// This is the single most common reason a project passes locally and fails in CI, in Docker
// or on a Linux host.

import { defineRule, LINUX } from '../meta.js';
import { posix, lineIndex, isVendorPath, isFixturePath } from '../util.js';
import { JS_EXT } from '../model.js';
import { collectContexts } from '../contexts.js';

export const rules = [
  defineRule({
    id: 'refs/import-case',
    title: 'Import path uses different capitals than the file on disk',
    breaks: [LINUX],
    summary: 'Windows and macOS file systems ignore case, so the import resolves there. Linux is case-sensitive: the same import fails in CI, in Docker and in production.',
    patterns: [/Cannot find module '\.{1,2}\/[^']+'/, /Can't resolve '\.{1,2}\/[^']+'/],
    symptoms: ['Cannot find module', "Module not found: Error: Can't resolve", 'ERR_MODULE_NOT_FOUND', 'Failed to resolve import', 'Could not resolve "./', 'TS2307: Cannot find module', 'Failed opening required', 'failed to open stream: No such file or directory', 'TS1261: Already included file name', 'differs from file name', 'only in casing'],
    fix: 'Make the import match the file name exactly. To rename a file by case only, use `git mv -f Old.js old.js`.',
    refs: ['https://nodejs.org/api/modules.html#file-modules', 'https://www.typescriptlang.org/tsconfig/#forceConsistentCasingInFileNames'],
  }),
  defineRule({
    id: 'refs/asset-case',
    title: 'Link or asset path uses different capitals than the file on disk',
    breaks: [LINUX],
    severity: 'warn',
    summary: 'The image or page opens on a Windows or macOS dev machine. On a Linux web server, on GitHub and on GitHub Pages the path is case-sensitive and returns 404.',
    symptoms: ['Failed to load resource: the server responded with a status of 404', 'COPY failed: file not found in build context', 'failed to compute cache key', 'GET https://raw.githubusercontent.com'],
    fix: 'Make the path match the file name exactly.',
    refs: ['https://docs.github.com/en/pages/getting-started-with-github-pages/troubleshooting-404-errors-for-github-pages-sites#troubleshooting-404-errors'],
  }),
];

const JS_RESOLVE_EXT = ['', '.js', '.jsx', '.ts', '.tsx', '.mjs', '.cjs', '.mts', '.cts', '.json', '.node', '.d.ts', '.vue', '.svelte', '.astro', '.css', '.scss'];
const TS_SWAP = [
  [/\.js$/, ['.ts', '.tsx', '.d.ts']],
  [/\.jsx$/, ['.tsx']],
  [/\.mjs$/, ['.mts']],
  [/\.cjs$/, ['.cts']],
];

function jsCandidates(target) {
  const out = [];
  for (const e of JS_RESOLVE_EXT) out.push(target + e);
  for (const [re, exts] of TS_SWAP) if (re.test(target)) for (const e of exts) out.push(target.replace(re, e));
  for (const e of JS_RESOLVE_EXT.slice(1)) out.push(target + '/index' + e);
  return out;
}

function sassCandidates(target) {
  const dir = posix.dirname(target);
  const base = posix.basename(target);
  const pre = dir ? dir + '/' : '';
  const out = [target];
  for (const e of ['.scss', '.sass', '.css', '.less', '.styl']) {
    out.push(target + e, pre + '_' + base + e);
  }
  out.push(target + '/index.scss', target + '/_index.scss', target + '/index.sass', target + '/_index.sass');
  return out;
}

/** @returns {null | {actual:string}} null when the reference is fine or simply unknown. */
function caseMismatch(repo, candidates) {
  for (const c of candidates) if (repo.has(c) || repo.hasDir(c)) return null;
  for (const c of candidates) {
    const hit = repo.lower.get(c.toLowerCase());
    if (hit) return { actual: hit[0] };
  }
  for (const c of candidates.slice(0, 1)) {
    const hit = repo.lowerDirs.get(c.toLowerCase());
    if (hit) return { actual: hit[0] };
  }
  return null;
}

function cleanRef(ref) {
  let r = ref.trim();
  const cut = r.search(/[?#]/);
  if (cut !== -1) r = r.slice(0, cut);
  try {
    r = decodeURIComponent(r);
  } catch {
    /* keep as written */
  }
  return r;
}

const SKIP_REF = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\{|<|\$|%|@|~|\*)/i;
const TEMPLATED = /\{\{|\}\}|<%|\$\{|\{%|\$\(|<\?/;

/** Which segment differs, for a readable message. */
function diffSegment(written, actual) {
  const a = written.split('/');
  const b = actual.split('/');
  for (let i = 1; i <= Math.min(a.length, b.length); i++) {
    const wa = a[a.length - i];
    const wb = b[b.length - i];
    if (wa !== wb && wa.toLowerCase().replace(/\.[^.]+$/, '') === wb.toLowerCase().replace(/\.[^.]+$/, '')) return [wa, wb];
    if (wa !== wb && wb.toLowerCase().startsWith(wa.toLowerCase())) return [wa, wb];
  }
  return [posix.basename(written), posix.basename(actual)];
}

export async function run(ctx) {
  const { repo } = ctx;
  const MAX_PER_FILE = 15;

  const flag = (rule, file, line, written, actual, what) => {
    const [w, a] = diffSegment(written, actual);
    ctx.report({
      rule,
      file,
      line,
      message: `${what} "${written}" but the file on disk is "${actual}" ("${w}" vs "${a}"). It resolves on Windows and macOS and fails on Linux.`,
      related: [actual],
    });
  };

  // ---- JS / TS imports
  const IMPORT_RE = /(?:\bfrom\s*|\bimport\s*|\brequire\s*\(\s*|\bimport\s*\(\s*|\brequire\.resolve\s*\(\s*|\b(?:jest|vi)\.(?:mock|doMock|unmock|requireActual|importActual|importMock)\s*\(\s*)(['"])(\.{1,2}\/[^'"\n]*|\.{1,2})\1/g;
  for (const f of repo.sources((p) => !isFixturePath(p) && (JS_EXT.test(p) || /\.(vue|svelte|astro)$/i.test(p)))) {
    const src = await repo.source(f.path, JS_EXT.test(f.path) ? 'js' : 'plain');
    if (!src) continue;
    const dir = posix.dirname(f.path);
    let n = 0;
    for (const m of src.code.matchAll(IMPORT_RE)) {
      if (n >= MAX_PER_FILE) break;
      const spec = m[2];
      if (TEMPLATED.test(spec) || spec.includes('!') || spec.includes('*')) continue;
      const clean = cleanRef(spec);
      const target = posix.join(dir, clean);
      if (target.startsWith('..')) continue;
      const mm = caseMismatch(repo, jsCandidates(target));
      if (mm) {
        n++;
        flag('refs/import-case', f.path, src.idx.pos(m.index).line, spec, relativeFrom(dir, mm.actual), 'The import says');
      }
    }
    // relative asset paths inside component templates
    if (/\.(vue|svelte|astro)$/i.test(f.path)) {
      for (const m of src.text.matchAll(/\b(?:src|href|poster)\s*=\s*(['"])(\.{1,2}\/[^'"\n]+)\1/g)) {
        if (n >= MAX_PER_FILE) break;
        if (TEMPLATED.test(m[2])) continue;
        const target = posix.join(dir, cleanRef(m[2]));
        const mm = caseMismatch(repo, [target]);
        if (mm) {
          n++;
          flag('refs/asset-case', f.path, src.idx.pos(m.index).line, m[2], relativeFrom(dir, mm.actual), 'The template points to');
        }
      }
    }
  }

  // ---- package.json entry points
  const ctxs = await collectContexts(repo);
  for (const { path, dir, pkg } of ctxs.packages) {
    const text = await repo.text(path);
    const idx = lineIndex(text);
    const entries = [];
    for (const key of ['main', 'module', 'types', 'typings', 'browser']) if (typeof pkg[key] === 'string') entries.push([key, pkg[key]]);
    if (typeof pkg.bin === 'string') entries.push(['bin', pkg.bin]);
    else if (pkg.bin && typeof pkg.bin === 'object') for (const v of Object.values(pkg.bin)) if (typeof v === 'string') entries.push(['bin', v]);
    const walk = (v) => {
      if (typeof v === 'string') entries.push(['exports', v]);
      else if (v && typeof v === 'object') Object.values(v).forEach(walk);
    };
    walk(pkg.exports);
    for (const [key, value] of entries) {
      if (value.includes('*')) continue;
      const target = posix.join(dir, value);
      const mm = caseMismatch(repo, key === 'main' ? jsCandidates(target) : [target]);
      if (mm) {
        const at = text.indexOf('"' + value + '"');
        flag('refs/import-case', path, at === -1 ? 1 : idx.pos(at).line, value, relativeFrom(dir, mm.actual), `"${key}" in package.json says`);
      }
    }
  }

  // ---- stylesheets
  for (const f of repo.sources((p) => !isFixturePath(p) && /\.(css|scss|sass|less)$/i.test(p))) {
    const text = await repo.text(f.path);
    if (!text) continue;
    const idx = lineIndex(text);
    const dir = posix.dirname(f.path);
    const body = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
    let n = 0;
    for (const m of body.matchAll(/url\(\s*(['"]?)([^'")\s]+)\1\s*\)|@(?:import|use|forward)\s+(?:url\(\s*)?(['"])([^'"\n]+)\3/g)) {
      if (n >= MAX_PER_FILE) break;
      const ref = m[2] ?? m[4];
      const isSass = m[4] != null;
      if (!ref || SKIP_REF.test(ref) || ref.startsWith('/') || TEMPLATED.test(ref)) continue;
      if (isSass && !/^\.{1,2}\//.test(ref) && !ref.includes('/') && !/\.\w+$/.test(ref) && /^(sass:|~)/.test(ref)) continue;
      const target = posix.join(dir, cleanRef(ref));
      if (target.startsWith('..')) continue;
      const mm = caseMismatch(repo, isSass ? sassCandidates(target) : [target]);
      if (mm) {
        n++;
        flag('refs/asset-case', f.path, idx.pos(m.index).line, ref, relativeFrom(dir, mm.actual), isSass ? 'The stylesheet imports' : 'The stylesheet points to');
      }
    }
  }

  // ---- HTML
  for (const f of repo.sources((p) => !isFixturePath(p) && /\.(html?|xhtml)$/i.test(p))) {
    const text = await repo.text(f.path);
    if (!text) continue;
    const idx = lineIndex(text);
    const dir = posix.dirname(f.path);
    const body = text.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' '));
    let n = 0;
    for (const m of body.matchAll(/\b(?:src|href|poster|data-src)\s*=\s*(['"])([^'"\n]+)\1/g)) {
      if (n >= MAX_PER_FILE) break;
      const ref = m[2].trim();
      if (!ref || SKIP_REF.test(ref) || TEMPLATED.test(ref)) continue;
      const clean = cleanRef(ref);
      if (!clean) continue;
      const cands = clean.startsWith('/') ? [posix.join(dir.split('/')[0] || '', clean.slice(1)), clean.slice(1), 'public/' + clean.slice(1), 'static/' + clean.slice(1), 'docs/' + clean.slice(1)] : [posix.join(dir, clean)];
      if (cands[0].startsWith('..')) continue;
      const mm = caseMismatch(repo, cands);
      if (mm) {
        n++;
        flag('refs/asset-case', f.path, idx.pos(m.index).line, ref, clean.startsWith('/') ? '/' + mm.actual : relativeFrom(dir, mm.actual), 'The page points to');
      }
    }
  }

  // ---- Markdown (README images that break on GitHub)
  for (const f of repo.sources((p) => !isFixturePath(p) && /\.(md|mdx|markdown)$/i.test(p))) {
    const text = await repo.text(f.path);
    if (!text) continue;
    const idx = lineIndex(text);
    const dir = posix.dirname(f.path);
    // blank out fenced code, inline code and HTML comments
    const body = text
      .replace(/^(```|~~~)[\s\S]*?^\1[^\n]*$/gm, (c) => c.replace(/[^\n]/g, ' '))
      .replace(/`[^`\n]*`/g, (c) => ' '.repeat(c.length))
      .replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' '));
    let n = 0;
    const re = /!?\[[^\]\n]{0,1000}\]\(\s*<?([^)\s>]+)>?(?:\s+["'(][^)]{0,1000})?\)|^[^\S\r\n]*\[[^\]\n]{1,1000}\]:\s*<?(\S+?)>?(?:\s|$)|<(?:img|source|video|a)\b[^<>]*?\b(?:src|href)\s*=\s*["']([^"'\n]+)["']/gm;
    for (const m of body.matchAll(re)) {
      if (n >= MAX_PER_FILE) break;
      const ref = (m[1] ?? m[2] ?? m[3] ?? '').trim();
      if (!ref || SKIP_REF.test(ref) || TEMPLATED.test(ref)) continue;
      const clean = cleanRef(ref);
      if (!clean || clean === '/' || clean === '.') continue;
      const target = clean.startsWith('/') ? clean.slice(1) : posix.join(dir, clean);
      if (target.startsWith('..')) continue;
      const cands = [target, target.replace(/\/$/, '')];
      const mm = caseMismatch(repo, cands);
      if (mm) {
        n++;
        flag('refs/asset-case', f.path, idx.pos(m.index).line, ref, clean.startsWith('/') ? '/' + mm.actual : relativeFrom(dir, mm.actual), m[0].startsWith('!') || m[3] ? 'The document shows' : 'The document links to');
      }
    }
  }

  // ---- PHP includes
  for (const f of repo.sources((p) => !isFixturePath(p) && /\.(php|phtml|inc)$/i.test(p))) {
    const text = await repo.text(f.path);
    if (!text) continue;
    const idx = lineIndex(text);
    const dir = posix.dirname(f.path);
    let n = 0;
    for (const m of text.matchAll(/\b(?:require|include)(?:_once)?\s*\(?\s*(__DIR__\s*\.\s*|dirname\s*\(\s*__FILE__\s*\)\s*\.\s*)?(['"])([^'"$\n]+\.(?:php|inc|phtml))\2/gi)) {
      if (n >= MAX_PER_FILE) break;
      const ref = m[3];
      if (/^[a-z]+:\/\//i.test(ref)) continue;
      const rel = ref.replace(/^\/+/, '');
      const cands = m[1] ? [posix.join(dir, rel)] : [posix.join(dir, rel), rel];
      if (cands[0].startsWith('..')) continue;
      const mm = caseMismatch(repo, cands);
      if (mm) {
        n++;
        flag('refs/import-case', f.path, idx.pos(m.index).line, ref, relativeFrom(dir, mm.actual), 'The include says');
      }
    }
  }

  // ---- Dockerfile COPY / ADD sources
  for (const df of ctxs.dockerfiles) {
    const dir = posix.dirname(df.file);
    for (const stage of df.stages) {
      for (const ins of stage.instructions) {
        if ((ins.op !== 'COPY' && ins.op !== 'ADD') || /--from=/.test(ins.args)) continue;
        let parts;
        const stripped = ins.args.replace(/--\w+(?:=\S+)?\s+/g, '').trim();
        if (stripped.startsWith('[')) {
          try {
            parts = JSON.parse(stripped);
          } catch {
            continue;
          }
        } else parts = stripped.split(/\s+/);
        if (!Array.isArray(parts) || parts.length < 2) continue;
        for (const srcPath of parts.slice(0, -1)) {
          if (typeof srcPath !== 'string' || /[*?$[\]]|^https?:|^git@/.test(srcPath) || srcPath === '.' || srcPath === './') continue;
          const clean = srcPath.replace(/^\.\//, '').replace(/\/$/, '');
          const cands = uniqList([posix.join(dir, clean), clean]);
          if (cands.some((c) => c.startsWith('..'))) continue;
          const mm = caseMismatch(repo, cands);
          if (mm) flag('refs/asset-case', df.file, ins.line, srcPath, mm.actual, `${ins.op} copies`);
        }
      }
    }
  }

  // ---- local actions in workflows
  for (const wf of ctxs.workflows) {
    for (const step of wf.steps) {
      if (!step.uses || !step.uses.startsWith('./')) continue;
      const target = posix.normalize(step.uses.replace(/@.*$/, ''));
      const mm = caseMismatch(repo, [target, target + '/action.yml', target + '/action.yaml']);
      if (mm) flag('refs/import-case', wf.file, step.line, step.uses, './' + mm.actual.replace(/\/action\.ya?ml$/, ''), 'The workflow uses');
    }
  }
}

function uniqList(a) {
  return [...new Set(a)];
}

function relativeFrom(dir, target) {
  const from = dir ? dir.split('/') : [];
  const to = target.split('/');
  let i = 0;
  while (i < from.length && i < to.length - 1 && from[i] === to[i]) i++;
  const up = from.length - i;
  const rest = to.slice(i).join('/');
  return (up ? '../'.repeat(up) : './') + rest;
}

export { isVendorPath };
