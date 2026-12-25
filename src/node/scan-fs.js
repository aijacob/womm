// Builds a Repo from a folder on disk. Inside a git repository it asks git for the file list,
// which gives the file modes git has stored (the only reliable source for the executable bit,
// because Windows has none) and respects .gitignore. Elsewhere it walks the folder.

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Repo } from '../core/model.js';
import { SKIP_DIRS } from '../core/util.js';

const MAX_FILES = 200_000;

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1024 * 1024 * 512, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
}

function toPosix(p) {
  return path.sep === '/' ? p : p.split(path.sep).join('/');
}

export function identities() {
  const out = new Set();
  try {
    out.add(os.userInfo().username);
  } catch {
    /* no user database entry, e.g. in some containers */
  }
  const home = os.homedir();
  if (home) out.add(path.basename(home));
  return [...out].filter((s) => s && s.length > 1);
}

/**
 * @param {string} dir
 * @param {{git?:boolean}} [opts]
 */
export async function repoFromDir(dir, opts = {}) {
  const root = path.resolve(dir);
  const st = await fsp.stat(root).catch(() => null);
  if (!st || !st.isDirectory()) throw new Error(`Not a folder: ${dir}`);

  /** @type {{path:string, mode:string|null, symlink:boolean, size:number}[]} */
  let files = null;
  let source = 'folder';

  if (opts.git !== false) {
    try {
      const inside = git(root, ['rev-parse', '--is-inside-work-tree']).trim() === 'true';
      if (inside) {
        const tracked = git(root, ['ls-files', '-s', '-z']).split('\0').filter(Boolean);
        const list = [];
        const seen = new Set();
        for (const entry of tracked) {
          const tab = entry.indexOf('\t');
          if (tab === -1) continue;
          const [mode, , stage] = entry.slice(0, tab).split(' ');
          const p = entry.slice(tab + 1);
          if (mode === '160000' || seen.has(p)) continue; // submodule, or a second stage during a merge
          if (stage !== '0' && stage !== '2') continue;
          seen.add(p);
          list.push({ path: p, mode, symlink: mode === '120000', size: 0 });
        }
        const untracked = git(root, ['ls-files', '-o', '--exclude-standard', '-z']).split('\0').filter(Boolean);
        for (const p of untracked) {
          if (!seen.has(p)) list.push({ path: p, mode: null, symlink: false, size: 0, untracked: true });
        }
        files = list;
        source = 'git';
      }
    } catch {
      files = null; // git missing, or not a repository
    }
  }

  if (!files) {
    files = [];
    const walk = async (rel) => {
      let entries;
      try {
        entries = await fsp.readdir(path.join(root, rel), { withFileTypes: true });
      } catch {
        return;
      }
      for (const e of entries) {
        if (files.length >= MAX_FILES) return;
        const childRel = rel ? rel + '/' + e.name : e.name;
        if (e.isSymbolicLink()) files.push({ path: childRel, mode: null, symlink: true, size: 0 });
        else if (e.isDirectory()) {
          if (!SKIP_DIRS.has(e.name)) await walk(childRel);
        } else if (e.isFile()) files.push({ path: childRel, mode: null, symlink: false, size: 0 });
      }
    };
    await walk('');
  }

  // sizes (and, for files git does not track yet, the mode on disk where the OS has one)
  const BATCH = 256;
  const present = [];
  for (let i = 0; i < files.length; i += BATCH) {
    const chunk = files.slice(i, i + BATCH);
    const stats = await Promise.all(chunk.map((f) => fsp.lstat(path.join(root, f.path)).catch(() => null)));
    chunk.forEach((f, k) => {
      const s = stats[k];
      if (!s) return; // tracked but deleted from disk
      f.size = s.size;
      if (s.isSymbolicLink()) f.symlink = true;
      if (f.untracked && process.platform !== 'win32' && s.isFile()) f.mode = s.mode & 0o111 ? '100755' : '100644';
      present.push(f);
    });
  }

  const read = async (p) => {
    const buf = await fsp.readFile(path.join(root, p));
    // UTF-16 with a BOM (common for files saved by Windows tools): decode it properly
    if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return buf.toString('utf16le');
    return buf.toString('utf8');
  };

  return new Repo({ files: present, read, info: { source, root, identities: identities(), hasModes: source === 'git' } });
}

/** Files changed compared with a git ref (for --changed). Returns null outside git. */
export function changedFiles(dir, ref) {
  const root = path.resolve(dir);
  try {
    const a = git(root, ['diff', '--name-only', '--relative', '-z', ref || 'HEAD']).split('\0');
    const b = git(root, ['ls-files', '-o', '--exclude-standard', '-z']).split('\0');
    return new Set([...a, ...b].filter(Boolean).map(toPosix));
  } catch {
    return null;
  }
}

export function isGitRepo(dir) {
  try {
    return git(path.resolve(dir), ['rev-parse', '--is-inside-work-tree']).trim() === 'true';
  } catch {
    return false;
  }
}

export { fs };
