// Builds a Repo from a folder the visitor picked or dropped. Everything is read with the
// browser's File API, in this tab. Nothing is sent anywhere.

import { Repo } from '../core/model.js';
import { SKIP_DIRS, globToRegExp } from '../core/util.js';

export const MAX_FILES = 50_000;

/** Decode the way the command line does: UTF-8, or UTF-16 when the file starts with that mark. */
async function readText(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf);
  return new TextDecoder('utf-8').decode(buf);
}

/** The root .gitignore, read the simple way: one pattern per line, the last match wins. */
export function ignoreFilter(text) {
  const rules = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const negated = line.startsWith('!');
    const pattern = negated ? line.slice(1) : line;
    try {
      rules.push({ re: globToRegExp(pattern), negated });
    } catch {
      /* a pattern we cannot read is skipped */
    }
  }
  return (path) => {
    let ignored = false;
    for (const r of rules) if (r.re.test(path)) ignored = !r.negated;
    return ignored;
  };
}

const skipped = (rel) => rel.split('/').some((part) => SKIP_DIRS.has(part));

/**
 * @param {{path:string, file:File}[]} entries   paths relative to the project root
 * @param {{name?:string, truncated?:boolean}} [meta]
 */
export async function repoFromFiles(entries, meta = {}) {
  let list = entries.filter((e) => e.path && !skipped(e.path));
  const gi = list.find((e) => e.path === '.gitignore');
  if (gi) {
    try {
      const ignored = ignoreFilter(await readText(gi.file));
      list = list.filter((e) => e.path === '.gitignore' || !ignored(e.path));
    } catch {
      /* unreadable .gitignore: keep everything */
    }
  }
  const byPath = new Map(list.map((e) => [e.path, e.file]));
  const files = list.map((e) => ({ path: e.path, size: e.file.size, mode: null, symlink: false }));
  return new Repo({
    files,
    read: async (p) => {
      const f = byPath.get(p);
      return f ? readText(f) : null;
    },
    info: { source: 'folder', identities: [], hasModes: false, partial: !!meta.truncated, name: meta.name || 'folder' },
  });
}

/** Files from <input type="file" webkitdirectory>. */
export function entriesFromInput(fileList) {
  const out = [];
  let name = 'folder';
  for (const file of fileList) {
    const rel = file.webkitRelativePath || file.name;
    const cut = rel.indexOf('/');
    if (cut !== -1) name = rel.slice(0, cut);
    out.push({ path: cut === -1 ? rel : rel.slice(cut + 1), file });
  }
  return { entries: out.slice(0, MAX_FILES), name, truncated: out.length > MAX_FILES };
}

/** Files from window.showDirectoryPicker(). Skips node_modules and friends without walking them. */
export async function entriesFromHandle(dirHandle) {
  const out = [];
  let truncated = false;
  const walk = async (handle, rel) => {
    for await (const [name, child] of handle.entries()) {
      if (out.length >= MAX_FILES) {
        truncated = true;
        return;
      }
      const path = rel ? `${rel}/${name}` : name;
      if (child.kind === 'directory') {
        if (!SKIP_DIRS.has(name)) await walk(child, path);
      } else {
        try {
          out.push({ path, file: await child.getFile() });
        } catch {
          /* a file we are not allowed to read */
        }
      }
    }
  };
  await walk(dirHandle, '');
  return { entries: out, name: dirHandle.name || 'folder', truncated };
}

/** Files from a drop. Returns null when what was dropped holds no folder or file we can read. */
export async function entriesFromDrop(dataTransfer) {
  const roots = [];
  for (const item of dataTransfer.items || []) {
    if (item.kind !== 'file') continue;
    const entry = item.webkitGetAsEntry ? item.webkitGetAsEntry() : null;
    if (entry) roots.push(entry);
  }
  if (!roots.length) return null;
  const out = [];
  let truncated = false;
  const readAll = (reader) =>
    new Promise((resolve) => {
      const all = [];
      const next = () =>
        reader.readEntries(
          (batch) => {
            if (!batch.length) resolve(all);
            else {
              all.push(...batch);
              next();
            }
          },
          () => resolve(all),
        );
      next();
    });
  const fileOf = (entry) => new Promise((resolve) => entry.file(resolve, () => resolve(null)));
  const walk = async (entry, rel) => {
    if (out.length >= MAX_FILES) {
      truncated = true;
      return;
    }
    if (entry.isFile) {
      const file = await fileOf(entry);
      if (file) out.push({ path: rel, file });
    } else if (entry.isDirectory) {
      if (rel && SKIP_DIRS.has(entry.name)) return;
      for (const child of await readAll(entry.createReader())) await walk(child, rel ? `${rel}/${child.name}` : child.name);
    }
  };
  // one dropped folder is the project root; several dropped items sit side by side in it
  const single = roots.length === 1 && roots[0].isDirectory;
  for (const root of roots) await walk(root, single ? '' : root.name);
  return { entries: out, name: single ? roots[0].name : 'dropped files', truncated };
}
