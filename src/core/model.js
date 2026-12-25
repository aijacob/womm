// The repo as womm sees it: a list of files (path, size, git mode) and a way to read them.
// The Node CLI builds one from disk, the web page builds one from the GitHub API or a dropped
// folder, and the tests build one from plain objects. Rules never touch the file system.

import { posix, lineIndex, looksBinary, isVendorPath } from './util.js';
import { maskJs } from './lex-js.js';
import { maskPy } from './lex-py.js';
import { maskSh } from './lex-sh.js';
import { ALL_OS } from './meta.js';

export const JS_EXT = /\.(?:[cm]?js|jsx|[cm]?ts|tsx)$/i;
export const PY_EXT = /\.pyw?$/i;
export const SH_EXT = /\.(?:sh|bash|zsh|ksh|dash|command)$/i;
const DEFAULT_MAX_BYTES = 1_500_000;
const BIG_OK = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml)$/;

export class Repo {
  /**
   * @param {{files:{path:string,size?:number,mode?:string|null,symlink?:boolean}[],
   *          read:(path:string)=>Promise<string|null>|string|null,
   *          info?:object}} input
   */
  constructor({ files, read, info = {} }) {
    this.files = files.map((f) => ({ size: 0, mode: null, symlink: false, ...f }));
    this._read = read;
    this.info = { source: 'memory', identities: [], partial: false, hasModes: this.files.some((f) => f.mode), ...info };
    this.byPath = new Map(this.files.map((f) => [f.path, f]));
    this.lower = new Map();
    this.dirs = new Set(['']);
    for (const f of this.files) {
      const key = f.path.toLowerCase();
      if (!this.lower.has(key)) this.lower.set(key, []);
      this.lower.get(key).push(f.path);
      let d = posix.dirname(f.path);
      while (d && !this.dirs.has(d)) {
        this.dirs.add(d);
        d = posix.dirname(d);
      }
    }
    this.lowerDirs = new Map();
    for (const d of this.dirs) {
      const key = d.toLowerCase();
      if (!this.lowerDirs.has(key)) this.lowerDirs.set(key, []);
      this.lowerDirs.get(key).push(d);
    }
    this._text = new Map();
    this._masked = new Map();
    this._json = new Map();
    this.unread = 0;
  }

  has(path) {
    return this.byPath.has(path);
  }

  hasDir(path) {
    return this.dirs.has(path);
  }

  /** Files worth opening for content rules (skips vendored and generated code). */
  sources(test) {
    return this.files.filter((f) => !f.symlink && !isVendorPath(f.path) && test(f.path, f));
  }

  /** File text, or null when missing, binary or too large. Cached. */
  async text(path, { max = DEFAULT_MAX_BYTES } = {}) {
    if (this._text.has(path)) return this._text.get(path);
    const f = this.byPath.get(path);
    let value = null;
    if (f && !f.symlink && (f.size <= max || BIG_OK.test(path))) {
      try {
        const t = await this._read(path);
        if (typeof t === 'string' && !looksBinary(t)) value = t;
        else if (t == null) this.unread++;
      } catch {
        this.unread++;
      }
    }
    this._text.set(path, value);
    return value;
  }

  async json(path) {
    if (this._json.has(path)) return this._json.get(path);
    const t = await this.text(path);
    let value = null;
    if (t != null) {
      try {
        value = JSON.parse(t.replace(/^\uFEFF/, ''));
      } catch {
        value = null;
      }
    }
    this._json.set(path, value);
    return value;
  }

  /**
   * Text plus a comment-free copy and a line index.
   * @param {'js'|'py'|'sh'|'plain'} kind
   */
  async source(path, kind) {
    const key = kind + ':' + path;
    if (this._masked.has(key)) return this._masked.get(key);
    const text = await this.text(path);
    let value = null;
    if (text != null) {
      let masked;
      if (kind === 'js') masked = maskJs(text);
      else if (kind === 'py') masked = maskPy(text);
      else if (kind === 'sh') masked = maskSh(text);
      else masked = { code: text, comments: [] };
      value = { text, code: masked.code, bare: masked.bare ?? masked.code, comments: masked.comments, idx: lineIndex(text) };
    }
    this._masked.set(key, value);
    return value;
  }

  /** package.json files that belong to the project itself. */
  packageJsonPaths() {
    return this.files.filter((f) => posix.basename(f.path) === 'package.json' && !isVendorPath(f.path)).map((f) => f.path);
  }

  /** First line of a file if it is a `#!` line, else null. */
  async shebang(path) {
    const t = await this.text(path);
    if (!t || !t.startsWith('#!')) return null;
    const e = t.indexOf('\n');
    return (e === -1 ? t : t.slice(0, e)).replace(/\r$/, '');
  }
}

/** Which shell family a script file is written for, from its extension or `#!` line. */
export async function shellKind(repo, file) {
  const she = await repo.shebang(file.path);
  if (she) {
    const m = /^#!\s*(?:\/usr\/bin\/env\s+(?:-\S+\s+)*)?(?:\S*\/)?(bash|sh|dash|zsh|ksh|ash)\b/.exec(she);
    if (m) return m[1];
    return null; // a script for some other interpreter
  }
  if (/\.(bash)$/i.test(file.path)) return 'bash';
  if (/\.(zsh)$/i.test(file.path)) return 'zsh';
  if (/\.(sh|command)$/i.test(file.path)) return 'sh-unknown';
  return null;
}

/**
 * Operating systems the project says it supports. An explicit `os` list in the root
 * package.json, or PyPI classifiers, narrow the default of all three.
 */
export async function declaredTargets(repo) {
  const notes = [];
  let targets = null;
  const pkg = repo.has('package.json') ? await repo.json('package.json') : null;
  if (pkg && Array.isArray(pkg.os) && pkg.os.length) {
    const map = { win32: 'windows', darwin: 'macos', linux: 'linux' };
    const allow = pkg.os.filter((o) => typeof o === 'string' && !o.startsWith('!')).map((o) => map[o]).filter(Boolean);
    const deny = pkg.os.filter((o) => typeof o === 'string' && o.startsWith('!')).map((o) => map[o.slice(1)]).filter(Boolean);
    const t = (allow.length ? allow : ALL_OS).filter((o) => !deny.includes(o));
    if (t.length && t.length < ALL_OS.length) {
      targets = t;
      notes.push(`package.json "os" limits this project to ${t.join(', ')}`);
    }
  }
  if (!targets) {
    for (const p of ['pyproject.toml', 'setup.cfg', 'setup.py']) {
      if (!repo.has(p)) continue;
      const t = await repo.text(p);
      if (!t) continue;
      const cls = [...t.matchAll(/Operating System :: ([^"'\n]+)/g)].map((m) => m[1].trim());
      if (!cls.length) continue;
      if (cls.some((c) => /OS Independent/i.test(c))) break;
      const set = new Set();
      for (const c of cls) {
        if (/Microsoft|Windows/i.test(c)) set.add('windows');
        if (/MacOS|Mac OS/i.test(c)) set.add('macos');
        if (/Linux/i.test(c)) set.add('linux');
        if (/^POSIX$|^Unix$|POSIX :: Other|POSIX :: BSD/i.test(c)) {
          set.add('macos');
          set.add('linux');
        }
      }
      if (set.size && set.size < ALL_OS.length) {
        targets = ALL_OS.filter((o) => set.has(o));
        notes.push(`${p} classifiers limit this project to ${targets.join(', ')}`);
      }
      break;
    }
  }
  return { targets: targets ?? [...ALL_OS], notes };
}
