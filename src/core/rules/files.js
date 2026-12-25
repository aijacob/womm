// File and folder names. These are the cheapest checks and the most brutal failures:
// a single bad name means `git clone` fails for every Windows user.

import { defineRule, WINDOWS, MACOS, LINUX } from '../meta.js';
import { posix, plural, isVendorPath } from '../util.js';

export const rules = [
  defineRule({
    id: 'files/reserved-name',
    title: 'File name is reserved on Windows',
    breaks: [WINDOWS],
    summary: 'CON, PRN, AUX, NUL, COM0-9 and LPT0-9 are device names on Windows. Git for Windows refuses to check out a path that uses one, with or without an extension, so the clone fails.',
    symptoms: ["error: invalid path '", 'unable to create file', 'fatal: unable to checkout working tree'],
    fix: 'Rename the file (aux.js to auxiliary.js, con.ts to connection.ts).',
    refs: ['https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file#naming-conventions'],
  }),
  defineRule({
    id: 'files/illegal-chars',
    title: 'File name has characters Windows does not allow',
    breaks: [WINDOWS],
    summary: 'Windows file names cannot contain < > : " | ? * a backslash or control characters. The clone fails on Windows.',
    symptoms: ["error: invalid path '", 'Filename, directory name, or volume label syntax is incorrect'],
    fix: 'Rename the file. For timestamps, replace the colons (2026-01-01T12-00-00).',
    refs: ['https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file#naming-conventions'],
  }),
  defineRule({
    id: 'files/trailing-dot-space',
    title: 'File or folder name ends with a dot or a space',
    breaks: [WINDOWS],
    summary: 'Windows silently strips a trailing dot or space from names, so the file cannot be checked out as named.',
    symptoms: ["error: invalid path '"],
    fix: 'Rename it without the trailing dot or space.',
    refs: ['https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file#naming-conventions'],
  }),
  defineRule({
    id: 'files/case-collision',
    title: 'Two paths differ only by upper and lower case',
    breaks: [WINDOWS, MACOS],
    summary: 'Windows and macOS use case-insensitive file systems by default. Only one of the two files can exist there, and git shows the other as permanently modified.',
    symptoms: ['the following paths have collided', 'warning: the following paths have collided (e.g. case-sensitive paths on a case-insensitive filesystem)'],
    fix: 'Rename or delete one of them with `git mv`.',
    refs: ['https://git-scm.com/docs/git-config#Documentation/git-config.txt-coreignoreCase'],
  }),
  defineRule({
    id: 'files/unicode-collision',
    title: 'Two paths are the same text in different Unicode forms',
    breaks: [MACOS],
    summary: 'An accented name can be stored composed (NFC) or decomposed (NFD). macOS treats both as the same file, so the two paths collide there.',
    symptoms: ['the following paths have collided'],
    fix: 'Keep one copy and normalise the name to NFC.',
    refs: ['https://git-scm.com/docs/git-config#Documentation/git-config.txt-coreprecomposeUnicode'],
  }),
  defineRule({
    id: 'files/long-path',
    title: 'Path is long enough to hit the Windows 260 character limit',
    breaks: [WINDOWS],
    severity: 'warn',
    summary: 'Windows limits a full path to 260 characters unless long paths are switched on. The limit includes the folder the repo is cloned into.',
    symptoms: ['Filename too long', 'error: unable to create file', 'The specified path, file name, or both are too long'],
    fix: 'Shorten the folders or file name. Asking every user to run `git config core.longpaths true` is not a fix.',
    refs: ['https://learn.microsoft.com/en-us/windows/win32/fileio/maximum-file-path-limitation'],
  }),
  defineRule({
    id: 'files/symlink',
    title: 'Repository contains symbolic links',
    breaks: [WINDOWS],
    severity: 'warn',
    summary: 'Git for Windows only creates real symlinks with Developer Mode or admin rights. Otherwise each link becomes a small text file holding the target path, and anything reading through it breaks.',
    symptoms: ['EPERM: operation not permitted, symlink', 'unable to create symlink'],
    fix: 'Replace the link with the real file or a build step that copies it, or document that Windows users need Developer Mode and `git config core.symlinks true`.',
    refs: ['https://github.com/git-for-windows/git/wiki/Symbolic-Links'],
  }),
  defineRule({
    id: 'files/committed-binaries',
    title: 'Installed dependencies are committed',
    breaks: [WINDOWS, MACOS, LINUX],
    severity: 'warn',
    summary: 'A committed node_modules or Python virtualenv contains binaries and absolute paths from the machine that created it. It only works on that operating system and CPU.',
    symptoms: ['invalid ELF header', 'is not a valid Win32 application', 'Mach-O', 'was compiled against a different Node.js version', 'bad interpreter'],
    fix: 'Remove it from git, add it to .gitignore, and let each machine install its own.',
    refs: ['https://docs.npmjs.com/cli/v11/configuring-npm/package-json#optionaldependencies'],
  }),
  defineRule({
    id: 'files/os-junk',
    title: 'Operating system leftovers are committed',
    breaks: [],
    severity: 'info',
    summary: 'Files like .DS_Store and Thumbs.db are written by Finder and Explorer. They are harmless but leak folder listings and add noise to every diff.',
    fix: 'Delete them from git and add them to .gitignore.',
    refs: ['https://github.com/github/gitignore/tree/main/Global'],
  }),
];

const RESERVED = /^(?:con|prn|aux|nul|com[0-9\u00b9\u00b2\u00b3]|lpt[0-9\u00b9\u00b2\u00b3]|conin\$|conout\$)(?:\..*)?$/i;
// eslint-disable-next-line no-control-regex
const ILLEGAL = /[<>:"|?*\\\u0000-\u001f]/;
const JUNK = /^(?:\.DS_Store|Thumbs\.db|ehthumbs\.db|desktop\.ini|\.Spotlight-V100|\.Trashes|\$RECYCLE\.BIN|\.AppleDouble|\._.+)$/;
const LONG_PATH = 200;

export function run(ctx) {
  const { repo } = ctx;
  const seenDirSeg = new Set();
  const long = [];
  const links = [];
  const junk = [];

  for (const f of repo.files) {
    const segs = f.path.split('/');
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      const isLast = i === segs.length - 1;
      const where = segs.slice(0, i + 1).join('/');
      if (!isLast) {
        if (seenDirSeg.has(where)) continue;
        seenDirSeg.add(where);
      }
      const kind = isLast ? 'file' : 'folder';
      if (RESERVED.test(seg)) {
        const dev = seg.split('.')[0].toUpperCase();
        ctx.report({ rule: 'files/reserved-name', file: f.path, message: `The ${kind} "${seg}" cannot be checked out on Windows: ${dev} is a reserved device name, even with an extension.` });
      }
      const bad = ILLEGAL.exec(seg);
      if (bad) {
        const ch = bad[0].charCodeAt(0) < 32 ? `control character 0x${bad[0].charCodeAt(0).toString(16)}` : `"${bad[0]}"`;
        ctx.report({ rule: 'files/illegal-chars', file: f.path, message: `The ${kind} "${seg}" contains ${ch}, which Windows does not allow in names.` });
      }
      if (/[. ]$/.test(seg)) {
        ctx.report({ rule: 'files/trailing-dot-space', file: f.path, message: `The ${kind} "${seg}" ends with a ${seg.endsWith('.') ? 'dot' : 'space'}. Windows strips it, so this path cannot be checked out.` });
      }
    }
    if (f.path.length > LONG_PATH) long.push(f.path);
    if (f.symlink || f.mode === '120000') links.push(f.path);
    if (JUNK.test(posix.basename(f.path))) junk.push(f.path);
  }

  // case collisions: files, then folders
  for (const [, paths] of repo.lower) {
    if (paths.length > 1) {
      ctx.report({ rule: 'files/case-collision', file: paths[0], message: `${paths.map((p) => `"${p}"`).join(' and ')} differ only by case. On Windows and macOS only one of them can exist.`, related: paths.slice(1) });
    }
  }
  for (const [, dirs] of repo.lowerDirs) {
    if (dirs.length > 1) {
      const sample = repo.files.find((f) => f.path.startsWith(dirs[0] + '/'));
      ctx.report({ rule: 'files/case-collision', file: sample ? sample.path : dirs[0], message: `The folders ${dirs.map((p) => `"${p}"`).join(' and ')} differ only by case. On Windows and macOS they merge into one folder.` });
    }
  }

  // unicode normalisation collisions
  const nfc = new Map();
  for (const f of repo.files) {
    // eslint-disable-next-line no-control-regex
    if (/^[\u0000-\u007f]*$/.test(f.path)) continue;
    const key = f.path.normalize('NFC');
    if (!nfc.has(key)) nfc.set(key, []);
    nfc.get(key).push(f.path);
  }
  for (const [key, paths] of nfc) {
    if (paths.length > 1) ctx.report({ rule: 'files/unicode-collision', file: paths[0], message: `"${key}" is committed ${paths.length} times in different Unicode forms. macOS treats them as one file.` });
  }

  if (long.length) {
    long.sort((a, b) => b.length - a.length);
    ctx.report({
      rule: 'files/long-path',
      file: long[0],
      message: `${plural(long.length, 'path is', 'paths are')} longer than ${LONG_PATH} characters (longest: ${long[0].length}). Cloned into a normal folder, that passes the 260 character limit on Windows.`,
      related: long.slice(1, 6),
    });
  }
  if (links.length) {
    ctx.report({
      rule: 'files/symlink',
      file: links[0],
      message: `${plural(links.length, 'symbolic link')} in the repo (${links.slice(0, 3).join(', ')}${links.length > 3 ? ', ...' : ''}). On Windows without Developer Mode each becomes a text file containing the target path.`,
      related: links.slice(1, 6),
    });
  }

  // committed node_modules with native code, or a virtualenv
  const nativeRoots = new Map();
  for (const f of repo.files) {
    const m = /^(.*?(?:^|\/)node_modules)\//.exec(f.path);
    if (m && (/\.node$/.test(f.path) || /(?:^|\/)node_modules\/(?:@esbuild\/|@rollup\/rollup-|@swc\/core-|@img\/sharp-|@next\/swc-|lightningcss-|@parcel\/watcher-|@tailwindcss\/oxide-|@biomejs\/cli-|fsevents\/)/.test(f.path))) {
      if (!nativeRoots.has(m[1])) nativeRoots.set(m[1], f.path);
    }
    if (/(^|\/)pyvenv\.cfg$/.test(f.path)) {
      const root = posix.dirname(f.path) || '.';
      ctx.report({ rule: 'files/committed-binaries', file: f.path, message: `A Python virtualenv is committed at "${root}". It holds absolute paths and interpreter binaries from one machine and will not run anywhere else.` });
    }
  }
  for (const [root, sample] of nativeRoots) {
    ctx.report({ rule: 'files/committed-binaries', file: sample, message: `"${root}" is committed and contains native binaries (for example ${posix.basename(sample)}). They only load on the operating system and CPU that installed them.` });
  }

  const realJunk = junk.filter((p) => !isVendorPath(p));
  if (realJunk.length) {
    ctx.report({ rule: 'files/os-junk', file: realJunk[0], message: `${plural(realJunk.length, 'operating system leftover')} committed (${uniqNames(realJunk).join(', ')}).`, related: realJunk.slice(1, 6) });
  }
}

function uniqNames(paths) {
  return [...new Set(paths.map((p) => posix.basename(p)))].slice(0, 4);
}
