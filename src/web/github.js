// Reads a public GitHub repository from the browser: one API request for the file list
// (which carries git's file modes), then the files themselves from raw.githubusercontent.com.
// No token, no server. GitHub allows 60 unauthenticated API requests an hour per address,
// so each check spends exactly one.

import { Repo } from '../core/model.js';

export const LIMITS = {
  files: 500, // files read per check
  bytes: 16_000_000, // total bytes read per check
  fileBytes: 4_000_000, // largest single file (lockfiles can be big)
  parallel: 8,
  passes: 5,
};

export class LoadError extends Error {
  constructor(message, hint) {
    super(message);
    this.hint = hint || '';
  }
}

const NAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO = /^[A-Za-z0-9._-]{1,100}$/;

/**
 * "owner/repo", "owner/repo@ref", "github.com/owner/repo", a full URL with /tree/ref or /blob/ref/...
 * Returns null when the text is not a repository reference.
 */
export function parseRepoInput(text) {
  let s = String(text || '').trim();
  if (!s || /\s/.test(s)) return null;
  let ref = null;
  const url = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s#?]+)(?:\/(?:tree|blob|commits?)\/([^?#]+))?/i.exec(s);
  let owner;
  let repo;
  if (url) {
    owner = url[1];
    repo = url[2];
    if (url[3]) ref = decodeURIComponent(url[3]).split('/')[0]; // a branch named "a/b" needs the owner/repo@a/b form
  } else {
    const at = s.indexOf('@');
    if (at > 0) {
      ref = s.slice(at + 1);
      s = s.slice(0, at);
    }
    const parts = s.split('/');
    if (parts.length !== 2) return null;
    [owner, repo] = parts;
  }
  repo = repo.replace(/\.git$/i, '');
  if (!NAME.test(owner) || !REPO.test(repo) || repo === '.' || repo === '..') return null;
  if (ref != null && (!ref || !/^[\w./-]{1,200}$/.test(ref) || ref.includes('..'))) return null;
  return { owner, repo, ref };
}

/** Which of the files the engine asked for are worth a request first. Lower is sooner. */
export function priority(path) {
  const depth = path.split('/').length - 1;
  const base = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
  let p = 50;
  if (/^(package\.json|\.gitattributes|\.npmrc|\.yarnrc(\.yml)?|makefile|gnumakefile|dockerfile.*|.*\.dockerfile|(docker-)?compose.*\.ya?ml|pyproject\.toml|setup\.(py|cfg)|pipfile|requirements.*\.txt|environment\.ya?ml|justfile|taskfile\.ya?ml)$/.test(base)) p = 0;
  else if (/^\.github\/workflows\//.test(path)) p = 1;
  else if (/\.(sh|bash|zsh|bat|cmd|ps1|command)$/.test(base) || /^\.husky\//.test(path)) p = 2;
  else if (/(^|\/)(scripts?|bin|tools?|tasks?|build|ci|\.github)\//.test(path)) p = 5;
  else if (/\.([cm]?js|[cm]?ts|jsx|tsx|pyw?)$/.test(base)) p = depth === 0 ? 6 : 12;
  else if (/(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml)$/.test(path)) p = 8;
  else if (/\.(md|mdx|html?|css|scss|sass|less)$/.test(base)) p = 30;
  if (/(^|\/)(tests?|__tests__|spec|e2e|fixtures?|examples?|docs?|vendor|third_party)\//.test(path) && p > 2) p += 20;
  return p * 100 + depth;
}

async function getJson(url, fetchFn) {
  let res;
  try {
    res = await fetchFn(url, { headers: { Accept: 'application/vnd.github+json' } });
  } catch {
    throw new LoadError('Could not reach GitHub from this page.', 'If you opened this page as a preview or a local file, your browser may block the request. Check a folder instead, or run womm on the command line.');
  }
  return res;
}

/**
 * @param {{owner:string, repo:string, ref:string|null}} target
 * @param {{fetch?:typeof fetch, onProgress?:(p:{phase:string, done?:number, total?:number})=>void, scan:(repo:Repo)=>Promise<any>}} opts
 *   scan runs the engine. It is called several times: first to learn which files the checks
 *   want to read, then again once those files have arrived.
 */
export async function checkGithub(target, opts) {
  const fetchFn = opts.fetch || globalThis.fetch.bind(globalThis);
  const progress = opts.onProgress || (() => {});
  const { owner, repo } = target;
  const ref = target.ref || 'HEAD';
  const slug = `${owner}/${repo}`;

  progress({ phase: 'list' });
  const res = await getJson(`https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`, fetchFn);
  if (res.status === 404) {
    throw new LoadError(target.ref ? `GitHub has no public repo ${slug} with a branch or tag named "${target.ref}".` : `GitHub has no public repo named ${slug}.`, 'Private repos cannot be read from a web page. Run womm on the command line inside the project instead.');
  }
  if (res.status === 403 || res.status === 429) {
    const reset = Number(res.headers.get('x-ratelimit-reset')) || 0;
    const when = reset ? new Date(reset * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
    throw new LoadError('GitHub has stopped answering this address for now.', `It allows 60 lookups an hour without signing in.${when ? ` The limit resets at ${when}.` : ''} Checking a folder or using the command line has no limit.`);
  }
  if (res.status === 409) throw new LoadError(`${slug} is empty.`, 'There are no files to check yet.');
  if (!res.ok) throw new LoadError(`GitHub answered with an error (${res.status}).`, 'Try again in a minute.');
  const data = await res.json();
  // data.sha is the id of the tree, which raw.githubusercontent.com and /blob/ links do not accept.
  // They take a branch, tag or commit, so the ref goes into every later address.

  const files = [];
  for (const e of Array.isArray(data.tree) ? data.tree : []) {
    if (e.type !== 'blob' || typeof e.path !== 'string') continue; // folders and submodules
    files.push({ path: e.path, size: Number(e.size) || 0, mode: String(e.mode || ''), symlink: e.mode === '120000' });
  }
  let partial = data.truncated === true;
  const sizeOf = new Map(files.map((f) => [f.path, f.size]));

  const cache = new Map(); // path -> text | null
  let bytes = 0;
  let skipped = 0;
  const rawUrl = (p) => `https://raw.githubusercontent.com/${owner}/${repo}/${ref.split('/').map(encodeURIComponent).join('/')}/${p.split('/').map(encodeURIComponent).join('/')}`;

  const fetchOne = async (p) => {
    try {
      const r = await fetchFn(rawUrl(p));
      if (r.status === 429) return 'stop';
      if (!r.ok) {
        cache.set(p, null);
        return 'miss';
      }
      const text = await r.text();
      cache.set(p, text);
      return 'ok';
    } catch {
      cache.set(p, null);
      return 'miss';
    }
  };

  const info = { source: 'github', identities: [], hasModes: true, slug, ref };
  const repoWith = (onMiss) =>
    new Repo({
      files,
      read: (p) => (cache.has(p) ? cache.get(p) : onMiss(p)),
      info: { ...info, partial: partial || skipped > 0 },
    });

  let result = null;
  let stopped = false;
  let complete = false;
  let fetched = 0;
  let planned = 0;
  for (let pass = 0; pass < LIMITS.passes && !stopped; pass++) {
    // run the checks and note every file they ask for that has not been fetched yet
    const wanted = new Set();
    result = await opts.scan(
      repoWith((p) => {
        wanted.add(p);
        return null;
      }),
    );
    if (!wanted.size) {
      complete = true;
      break;
    }
    const batch = [];
    for (const p of [...wanted].sort((x, y) => priority(x) - priority(y))) {
      const size = sizeOf.get(p) || 0;
      if (size > LIMITS.fileBytes || planned >= LIMITS.files || bytes + size > LIMITS.bytes) {
        cache.set(p, null);
        skipped++;
        continue;
      }
      bytes += size;
      planned++;
      batch.push(p);
    }
    progress({ phase: 'read', done: fetched, total: planned });
    let next = 0;
    const worker = async () => {
      while (next < batch.length && !stopped) {
        const p = batch[next++];
        if ((await fetchOne(p)) === 'stop') {
          stopped = true; // GitHub asked us to slow down
          return;
        }
        fetched++;
        if (fetched % 4 === 0 || fetched === planned) progress({ phase: 'read', done: fetched, total: planned });
      }
    };
    await Promise.all(Array.from({ length: Math.min(LIMITS.parallel, batch.length) }, worker));
    if (stopped) {
      for (const p of batch) {
        if (!cache.has(p)) {
          cache.set(p, null);
          skipped++;
        }
      }
    }
  }
  if (!complete) {
    // out of passes, or told to stop: report on what was read
    let missing = 0;
    result = await opts.scan(
      repoWith(() => {
        missing++;
        return null;
      }),
    );
    skipped += missing;
  }
  if (skipped || stopped) partial = true;
  result.stats.partial = partial;
  const read = [...cache.values()].filter((v) => typeof v === 'string').length;
  return { result, files: files.length, read, skipped, partial, truncated: data.truncated === true, stopped, slug, ref };
}
