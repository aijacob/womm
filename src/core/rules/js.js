// JavaScript and TypeScript that runs under Node. Every rule here is a pattern with a known
// failure on a specific OS. The scanner stays out of comments, and a nearby process.platform
// check silences a finding, because that author already handled it.

import { defineRule, WINDOWS, MACOS, LINUX, JS_PLATFORM_GUARD, classifyTaskCommand } from '../meta.js';
import { dict } from '../util.js';
import { matchBracket, splitArgs, literalValue, isTestPath, isFixturePath, truncate, guardedNearby, skipString, enclosing, OS_WORDS } from '../util.js';
import { JS_EXT } from '../model.js';
import { parseGitattributes, attrsFor } from './git.js';
import { shellSyntaxProblems } from '../shellsyntax.js';

export const rules = [
  defineRule({
    id: 'js/file-url-path',
    title: 'File URL used as a file path',
    breaks: [WINDOWS],
    summary: '`new URL(import.meta.url).pathname` is "/C:/Users/me/app/x.js" on Windows, with a leading slash, and percent-encodes spaces on every OS. Passed to fs, the file is not found.',
    symptoms: ["ENOENT: no such file or directory, open 'C:\\C:\\", "ENOENT: no such file or directory, open '/C:/", "no such file or directory, open 'C:\\C:"],
    fix: 'Use `fileURLToPath(import.meta.url)` from node:url, or `import.meta.dirname` and `import.meta.filename` (Node 20.11+).',
    refs: ['https://nodejs.org/api/url.html#urlfileurltopathurl-options', 'https://nodejs.org/api/esm.html#importmetadirname'],
  }),
  defineRule({
    id: 'js/esm-import-path',
    title: 'Dynamic import of an absolute file path',
    breaks: [WINDOWS],
    summary: 'import() takes a URL. On Windows an absolute path starts with a drive letter, which Node reads as a URL scheme named "c:".',
    symptoms: ['ERR_UNSUPPORTED_ESM_URL_SCHEME', "Only URLs with a scheme in: file, data, and node are supported by the default ESM loader. On Windows, absolute paths must be valid file:// URLs. Received protocol 'c:'", "Received protocol 'd:'"],
    fix: 'Convert first: `await import(pathToFileURL(file).href)` (pathToFileURL comes from node:url).',
    refs: ['https://nodejs.org/api/esm.html#file-urls', 'https://nodejs.org/api/url.html#urlpathtofileurlpath-options'],
  }),
  defineRule({
    id: 'js/spawn-shim',
    title: 'spawn() of npm, npx, yarn or another .cmd launcher without a shell',
    breaks: [WINDOWS],
    summary: 'On Windows npm, npx, yarn, pnpm and every node_modules/.bin tool are .cmd files, not programs. spawn("npm") fails with ENOENT, and since the April 2024 Node security release spawning a .cmd or .bat without `shell: true` fails with EINVAL.',
    patterns: [/spawn(?:Sync)? [\w.@/-]+ ENOENT/],
    symptoms: ['spawn npm ENOENT', 'spawn npx ENOENT', 'spawn yarn ENOENT', 'spawn pnpm ENOENT', 'spawn EINVAL', 'Error: spawn EINVAL', 'spawnSync npm ENOENT', 'spawn tsc ENOENT'],
    fix: 'Pass `{ shell: true }` (and quote arguments yourself), or use a package that handles this, such as cross-spawn, execa or tinyexec.',
    refs: ['https://nodejs.org/en/blog/vulnerability/april-2024-security-releases-2', 'https://nodejs.org/api/child_process.html#spawning-bat-and-cmd-files-on-windows'],
  }),
  defineRule({
    id: 'js/shell-command',
    title: 'Child process runs a command that exists on one OS only',
    breaks: [WINDOWS, MACOS, LINUX],
    summary: 'exec("rm -rf dist"), exec("cp ..."), exec("open ...") and exec("cls") each exist on some operating systems and not on others.',
    symptoms: ["'rm' is not recognized as an internal or external command", "'cp' is not recognized", "'which' is not recognized", 'spawn rm ENOENT', 'spawn open ENOENT', 'spawn xdg-open ENOENT', '/bin/sh: 1: cls: not found', '/bin/sh: taskkill: command not found', 'spawn which ENOENT'],
    fix: 'Use the Node API instead: fs.rmSync(p, { recursive: true, force: true }), fs.cpSync, fs.mkdirSync(p, { recursive: true }), the `open` or `which` packages. Or branch on process.platform.',
    refs: ['https://nodejs.org/api/fs.html#fsrmsyncpath-options', 'https://nodejs.org/api/fs.html#fscpsyncsrc-dest-options'],
  }),
  defineRule({
    id: 'js/exec-shell-syntax',
    title: 'exec() command string uses Unix shell syntax',
    breaks: [WINDOWS],
    summary: 'exec and execSync hand the string to /bin/sh on macOS and Linux and to cmd.exe on Windows. cmd.exe does not understand single quotes, $VAR, $(command), NAME=value prefixes or /dev/null.',
    symptoms: ["error: pathspec '", "did not match any file(s) known to git", "'NODE_ENV' is not recognized as an internal or external command", 'The system cannot find the path specified.', "fatal: invalid object name ''"],
    fix: 'Use execFile or spawn with an argument array, so no shell is involved: execFileSync("git", ["commit", "-m", message]).',
    refs: ['https://nodejs.org/api/child_process.html#child_processexeccommand-options-callback', 'https://nodejs.org/api/child_process.html#default-windows-shell'],
  }),
  defineRule({
    id: 'js/env-var',
    title: 'Environment variable that only exists on some operating systems',
    breaks: [WINDOWS, MACOS, LINUX],
    severity: 'warn',
    summary: 'HOME, USER, TMPDIR, PWD and SHELL are not set in cmd.exe or PowerShell. USERPROFILE, APPDATA, TEMP and USERNAME are not set on macOS or Linux. The value is undefined on the other side.',
    symptoms: ['The "path" argument must be of type string. Received undefined', 'TypeError [ERR_INVALID_ARG_TYPE]: The "path" argument must be of type string. Received undefined', 'undefined/.config', 'undefined\\.config'],
    fix: 'Use os.homedir(), os.tmpdir(), os.userInfo().username and process.cwd().',
    refs: ['https://nodejs.org/api/os.html#oshomedir', 'https://nodejs.org/api/os.html#ostmpdir', 'https://nodejs.org/api/os.html#osuserinfooptions'],
  }),
  defineRule({
    id: 'js/hardcoded-path',
    title: 'Unix-only path is hard-coded',
    breaks: [WINDOWS],
    severity: 'warn',
    summary: '/tmp and /dev/null do not exist on Windows.',
    symptoms: ["ENOENT: no such file or directory, open '/tmp/", "ENOENT: no such file or directory, mkdir '/tmp", "ENOENT: no such file or directory, open '/dev/null'", "ENOENT: no such file or directory, open 'C:\\tmp\\"],
    fix: 'Use os.tmpdir() with fs.mkdtemp for temp files, and os.devNull instead of /dev/null.',
    refs: ['https://nodejs.org/api/os.html#ostmpdir', 'https://nodejs.org/api/os.html#osdevnull', 'https://nodejs.org/api/fs.html#fsmkdtempprefix-options-callback'],
  }),
  defineRule({
    id: 'js/path-separator',
    title: 'Real file path is split or matched on "/"',
    breaks: [WINDOWS],
    severity: 'warn',
    summary: '__dirname, process.cwd(), path.join() and path.resolve() return backslash paths on Windows. Splitting them on "/" or testing for "/node_modules/" silently matches nothing there.',
    symptoms: [],
    fix: 'Use path.sep, path.basename, path.dirname, path.relative and path.parse. To compare, normalise first: p.split(path.sep).join("/").',
    refs: ['https://nodejs.org/api/path.html#pathsep', 'https://nodejs.org/api/path.html#windows-vs-posix'],
  }),
  defineRule({
    id: 'js/backslash-path',
    title: 'Path is written with backslashes',
    breaks: [MACOS, LINUX],
    summary: 'A backslash is a path separator on Windows only. On macOS and Linux "src\\\\data\\\\x.json" is one file name that contains backslashes.',
    symptoms: ["ENOENT: no such file or directory, open 'src\\data\\", "Cannot find module '.\\", "Error: Cannot find module '..\\"],
    fix: 'Write the path with forward slashes, which Windows accepts too, or build it with path.join.',
    refs: ['https://nodejs.org/api/path.html#windows-vs-posix'],
  }),
  defineRule({
    id: 'js/posix-only-api',
    title: 'process.getuid() and friends do not exist on Windows',
    breaks: [WINDOWS],
    summary: 'process.getuid, geteuid, getgid, getegid, getgroups and the matching setters are undefined on Windows. Calling one throws.',
    symptoms: ['TypeError: process.getuid is not a function', 'TypeError: process.geteuid is not a function', 'TypeError: process.getgid is not a function'],
    fix: 'Call it optionally: `process.getuid?.()`, and decide what the Windows answer should be.',
    refs: ['https://nodejs.org/api/process.html#processgetuid'],
  }),
  defineRule({
    id: 'js/timestamp-filename',
    title: 'File name is built from a timestamp that contains colons',
    breaks: [WINDOWS],
    summary: 'toISOString() gives "2026-01-05T09:30:00.000Z". A colon is not allowed in a Windows file name. On NTFS the write can even "succeed" into a hidden alternate data stream, leaving an empty file.',
    symptoms: ["ENOENT: no such file or directory, open '", "EINVAL: invalid argument, open '", 'empty file created on Windows', 'file is 0 bytes on Windows'],
    fix: 'Replace the colons: `new Date().toISOString().replace(/[:.]/g, "-")`.',
    refs: ['https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file#naming-conventions', 'https://learn.microsoft.com/en-us/windows/win32/fileio/file-streams'],
  }),
  defineRule({
    id: 'js/path-delimiter',
    title: 'PATH is split or joined with ":"',
    breaks: [WINDOWS],
    summary: 'The PATH separator is ":" on macOS and Linux and ";" on Windows, where ":" also appears inside every entry (C:\\...).',
    symptoms: [],
    fix: 'Use path.delimiter.',
    refs: ['https://nodejs.org/api/path.html#pathdelimiter'],
  }),
  defineRule({
    id: 'js/eol-split',
    title: 'File content is split on "\\n" only',
    breaks: [WINDOWS],
    severity: 'info',
    summary: 'A file checked out or saved on Windows often has CRLF line endings. Splitting on "\\n" leaves a "\\r" at the end of every line, and string comparisons then fail. os.EOL is wrong in the other direction: it never matches an LF file on Windows.',
    symptoms: [],
    fix: 'Split on /\\r?\\n/. In tests, compare after normalising: text.replace(/\\r\\n/g, "\\n").',
    refs: ['https://git-scm.com/docs/gitattributes#_text', 'https://nodejs.org/api/os.html#oseol'],
  }),
];

const CP_FUNCS = ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork'];
const SHIMS = new Set(`npm npx yarn yarnpkg pnpm pnpx corepack node-gyp tsc eslint prettier jest mocha vitest webpack vite rollup tsx ts-node nodemon pm2 gulp grunt ng nx lerna turbo babel next nuxt serve http-server rimraf cross-env firebase vercel netlify wrangler cdk serverless sls expo playwright cypress code electron-builder electron-forge react-scripts react-native cap ionic tsup esbuild-register nyc c8 husky lint-staged changeset semantic-release typedoc storybook sb astro svelte-kit remix gatsby parcel webpack-cli webpack-dev-server stylelint commitlint concurrently wait-on patch-package prisma drizzle-kit sequelize knex typeorm ncu depcheck madge size-limit bower cordova`.split(/\s+/));
const NODE_HINT = /\brequire\s*\(\s*['"](?:node:)?(?:fs|path|os|child_process|url|process|module|worker_threads|fs\/promises)['"]|\bfrom\s*['"](?:node:[\w/]+|fs|path|os|child_process|url|fs\/promises|fs-extra|execa|globby|fast-glob|chokidar)['"]|\bprocess\.(?:argv|cwd|exit|env|platform|stdout|stdin)\b|\b__dirname\b|\bimport\.meta\.(?:dirname|filename)\b/;
const PATH_SOURCE = /^(?:await\s+)?(?:(?:path|nodePath|pathModule|upath)\.(?:join|resolve|relative|dirname|normalize|format)\s*\(|(?:join|resolve|relative|dirname|normalize)\s*\(|__dirname\b|__filename\b|process\.cwd\s*\(\s*\)|fileURLToPath\s*\(|url\.fileURLToPath\s*\(|require\.resolve\s*\(|import\.meta\.(?:dirname|filename)\b|os\.(?:homedir|tmpdir)\s*\(\s*\)|(?:fs\.)?(?:realpathSync|mkdtempSync)\s*\()/;
const NORMALISED = /replace\s*\(\s*\/\\\\\/g|replaceAll\s*\(\s*['"`]\\\\['"`]|split\s*\(\s*(?:path|nodePath)?\.?sep\s*\)|\.posix\b|normalizePath|toPosix|slash\s*\(|unixify|toUnix|pathToFileURL|\.href\b|forwardSlash|convertPath|normalizeSlash/;

function childProcessBindings(code) {
  /** local function name -> child_process function */
  const fns = new Map();
  const namespaces = new Set();
  const addList = (list) => {
    for (const part of list.split(',')) {
      const m = /^\s*(?:type\s+)?(\w+)(?:\s*(?::|\bas\b)\s*(\w+))?\s*$/.exec(part);
      if (m && CP_FUNCS.includes(m[1])) fns.set(m[2] || m[1], m[1]);
    }
  };
  for (const m of code.matchAll(/\bimport\s*\{([^}]*)\}\s*from\s*['"](?:node:)?child_process['"]/g)) addList(m[1]);
  for (const m of code.matchAll(/\b(?:const|let|var)\s*\{([^}]*)\}\s*=\s*(?:await\s+import|require)\s*\(\s*['"](?:node:)?child_process['"]\s*\)/g)) addList(m[1]);
  for (const m of code.matchAll(/\bimport\s+(?:\*\s+as\s+)?(\w+)\s*(?:,\s*\{([^}]*)\})?\s*from\s*['"](?:node:)?child_process['"]/g)) {
    namespaces.add(m[1]);
    if (m[2]) addList(m[2]);
  }
  for (const m of code.matchAll(/\b(?:const|let|var)\s+(\w+)\s*=\s*require\s*\(\s*['"](?:node:)?child_process['"]\s*\)/g)) namespaces.add(m[1]);
  for (const m of code.matchAll(/\b(?:const|let|var)\s+(\w+)\s*=\s*(?:util\.)?promisify\s*\(\s*(?:(\w+)\.)?(\w+)\s*\)/g)) {
    const orig = m[2] ? (namespaces.has(m[2]) && CP_FUNCS.includes(m[3]) ? m[3] : null) : fns.get(m[3]);
    if (orig) fns.set(m[1], orig);
  }
  return { fns, namespaces };
}

function* childProcessCalls(code, bare) {
  const { fns, namespaces } = childProcessBindings(code);
  const seen = new Set();
  const emit = function* (orig, openParen, start) {
    if (seen.has(openParen) || bare[start] !== code[start]) return; // already seen, or inside a string
    seen.add(openParen);
    const close = matchBracket(code, openParen);
    if (close === -1) return;
    yield { fn: orig, start, args: splitArgs(code.slice(openParen + 1, close)), text: code.slice(openParen + 1, close) };
  };
  for (const [local, orig] of fns) {
    const re = new RegExp('(?<![\\w.$])' + local.replace(/\$/g, '\\$') + '\\s*\\(', 'g');
    for (const m of code.matchAll(re)) yield* emit(orig, m.index + m[0].length - 1, m.index);
  }
  for (const ns of namespaces) {
    const re = new RegExp('(?<![\\w.$])' + ns.replace(/\$/g, '\\$') + '\\.(' + CP_FUNCS.join('|') + ')\\s*\\(', 'g');
    for (const m of code.matchAll(re)) yield* emit(m[1], m.index + m[0].length - 1, m.index);
  }
  for (const m of code.matchAll(/\brequire\s*\(\s*['"](?:node:)?child_process['"]\s*\)\s*\.\s*(\w+)\s*\(/g)) {
    if (CP_FUNCS.includes(m[1])) yield* emit(m[1], m.index + m[0].length - 1, m.index);
  }
}

/** First program named in a shell command string. */
function leadingCommand(cmd) {
  let s = cmd.trim();
  // skip `cd x &&`, env assignments and sudo
  for (let guard = 0; guard < 4; guard++) {
    const m = /^(?:cd\s+\S+\s*(?:&&|;)\s*|[A-Za-z_]\w*=\S*\s+|sudo\s+(?:-\S+\s+)*|"\s*|'\s*)/.exec(s);
    if (!m) break;
    s = s.slice(m[0].length);
  }
  const m = /^([A-Za-z0-9_.+-]+)(?=\s|$|["'])/.exec(s);
  return m ? m[1] : null;
}

/** The literal text an expression starts with: 'open ' + url  ->  "open ",  `open ${url}`  ->  "open ". */
function leadingLiteral(arg) {
  const a = arg.trim();
  const q = a[0];
  if (q !== "'" && q !== '"' && q !== '`') return null;
  const end = skipString(a, 0);
  if (end <= 0) return null;
  const body = a.slice(1, end);
  return q === '`' ? body.split('${')[0] : body;
}

const classifyCommand = classifyTaskCommand;

const NODE_FIX = Object.assign(Object.create(null), {
  rm: 'fs.rmSync(path, { recursive: true, force: true })',
  cp: 'fs.cpSync(src, dest, { recursive: true })',
  mv: 'fs.renameSync(from, to)',
  mkdir: 'fs.mkdirSync(path, { recursive: true })',
  cat: 'fs.readFileSync(path, "utf8")',
  touch: 'fs.closeSync(fs.openSync(path, "a"))',
  ls: 'fs.readdirSync(path)',
  chmod: 'fs.chmodSync(path, mode)',
  ln: 'fs.symlinkSync(target, path)',
  which: 'the `which` package',
  open: 'the `open` package',
  'xdg-open': 'the `open` package',
  start: 'the `open` package',
  kill: 'process.kill(pid)',
  pkill: 'the `tree-kill` or `fkill` package',
  taskkill: 'process.kill(pid), or the `tree-kill` package',
  clear: 'console.clear()',
  cls: 'console.clear()',
  pwd: 'process.cwd()',
  uname: 'os.platform() and os.release()',
  sleep: 'await new Promise((r) => setTimeout(r, ms))',
  unzip: 'a zip library such as `fflate` or `yauzl`',
  grep: 'reading the file and using a RegExp',
  sed: 'reading, replacing and writing the file in Node',
  pbcopy: 'the `clipboardy` package',
  clip: 'the `clipboardy` package',
});

export async function run(ctx) {
  const { repo } = ctx;
  const ga = repo.has('.gitattributes') ? parseGitattributes((await repo.text('.gitattributes')) || '') : null;

  for (const f of repo.sources((p) => JS_EXT.test(p) && !/\.d\.[cm]?ts$/.test(p) && !isFixturePath(p))) {
    const src = await repo.source(f.path, 'js');
    if (!src) continue;
    const { code, idx } = src;
    if (code.length > 600_000) continue;
    const isTest = isTestPath(f.path);
    const nodeSide = NODE_HINT.test(code) || src.text.startsWith('#!');
    const lineOf = (o) => idx.pos(o).line;
    // quiet when a platform check sits close by, or an enclosing if / function / try already deals with it
    const guarded = (line, radius = 5) => guardedNearby(idx, line, radius, JS_PLATFORM_GUARD) || enclosing(idx, line, OS_WORDS) !== null;
    const mentions = (re) => re.test(code);
    const inString = (offset) => src.bare[offset] !== code[offset];
    const statementAt = (line) => idx.span(line - 1, line + 1);

    // ---- file URL used as a path
    for (const m of code.matchAll(/new\s+URL\s*\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\bimport\.meta\.url\s*\)\s*\.\s*pathname\b|\bimport\.meta\.url\s*\.\s*(?:replace\s*\(\s*(?:(['"`])file:\/\/\/?\1|\/\^?file:)|(?:slice|substring|substr)\s*\(\s*[78]\s*\)|split\s*\(\s*(['"`])file:\/\/\/?\2\s*\))|\burl\.parse\s*\(\s*import\.meta\.url\s*\)\s*\.\s*(?:pathname|path)\b/g)) {
      if (!nodeSide) break;
      if (inString(m.index)) continue; // quoted in a message or in documentation, not code
      const line = lineOf(m.index);
      const after = code.slice(m.index + m[0].length, m.index + m[0].length + 60);
      if (/^\s*\.\s*(?:replace|slice|substring)\s*\(\s*(?:\/\^\\?\/|1\b)/.test(after) && guarded(line, 3)) continue;
      ctx.report({
        rule: 'js/file-url-path',
        file: f.path,
        line,
        severity: isTest ? 'warn' : 'error',
        message: `${truncate(m[0], 70)} turns a file URL into text. On Windows the result starts with "/C:/", and spaces become %20 on every OS, so fs cannot find the file.`,
        snippet: idx.lineText(line).trim(),
      });
    }

    // ---- import(absolute path)
    // Every `const x = ...` in the file, so a use of x can be traced to the declaration just
    // before it. A value counts as a real file system path when it comes from path.join and friends.
    const decls = new Map(); // name -> [{ index, path }]
    for (const m of code.matchAll(/\b(?:const|let|var)\s+(\w+)\s*(?::\s*[\w<>[\]|. ]+?\s*)?=\s*([^;\n]+)/g)) {
      const init = m[2].trim();
      if (!decls.has(m[1])) decls.set(m[1], []);
      decls.get(m[1]).push({ index: m.index, path: PATH_SOURCE.test(init) && !NORMALISED.test(init) });
    }
    /** The declaration of `name` that is in effect at `offset`, if that declaration is a path. */
    const pathDecl = (name, offset) => {
      const list = decls.get(name);
      if (!list) return null;
      let best = null;
      for (const d of list) if (d.index < offset) best = d;
      return best && best.path ? best : null;
    };
    for (const m of isTest ? [] : code.matchAll(/(?<![\w.$])import\s*\(/g)) {
      const open = m.index + m[0].length - 1;
      const close = matchBracket(code, open);
      if (close === -1) continue;
      const arg = code.slice(open + 1, close).trim();
      if (!arg || /^['"]/.test(arg) || /^`[^$]*`$/.test(arg)) continue;
      if (/pathToFileURL|\.href\b|file:\/\/|new\s+URL\s*\(|import\.meta\.resolve\s*\(|toFileUrl|fileUrl|pathToFileUrl/i.test(arg)) continue;
      const direct = /\b(?:path|nodePath)\.(?:resolve|join|normalize)\s*\(|(?<![\w.])(?:resolve|join)\s*\(\s*(?:process\.cwd\(\)|__dirname|import\.meta\.dirname)|\b__dirname\b|\b__filename\b|process\.cwd\s*\(\s*\)|require\.resolve\s*\(|\bimport\.meta\.(?:dirname|filename)\b|os\.(?:homedir|tmpdir)\s*\(/.test(arg);
      const decl = /^\w+$/.test(arg) ? pathDecl(arg, m.index) : null;
      const viaVar = !!decl;
      if (!direct && !viaVar) continue;
      if (viaVar) {
        // the variable may have been converted between its declaration and this import
        const between = code.slice(decl.index + 4, m.index);
        if (new RegExp('\\b' + arg + '\\s*=\\s*[^=][^;\\n]*(?:pathToFileURL|\\.href|file:)').test(between)) continue;
      }
      const line = lineOf(m.index);
      ctx.report({
        rule: 'js/esm-import-path',
        file: f.path,
        line,
        message: `import(${truncate(arg, 60)}) is given a file system path. On Windows that is "C:\\..." and Node throws ERR_UNSUPPORTED_ESM_URL_SCHEME.`,
        fix: 'Convert the path first: await import(pathToFileURL(file).href)',
        snippet: idx.lineText(line).trim(),
        severity: direct ? 'error' : 'warn',
      });
    }

    // ---- child processes
    if (/child_process/.test(code)) {
      const usesCrossSpawn = /['"](?:cross-spawn|execa|nano-spawn|tinyexec|cross-spawn-async|@npmcli\/promise-spawn|spawn-command|foreground-child)['"]/.test(code);
      const cmdVars = new Set();
      for (const m of code.matchAll(/\b(?:const|let|var)\s+(\w+)\s*=\s*[^;\n]*['"`][\w.\\/-]+\.(?:cmd|bat)['"`]/g)) cmdVars.add(m[1]);
      for (const call of childProcessCalls(code, src.bare)) {
        const line = lineOf(call.start);
        const first = call.args[0] ? literalValue(call.args[0]) : null;
        const tpl = first == null && call.args[0] ? leadingLiteral(call.args[0]) : null;
        const isShellFn = call.fn === 'exec' || call.fn === 'execSync';
        const hasShellOpt = /\bshell\s*:/.test(call.text) || /\bshell\b\s*[,}]/.test(call.text);

        if (!isShellFn && call.fn !== 'fork' && first != null) {
          const base = first.replace(/^.*[\\/]/, '');
          const lower = base.toLowerCase();
          const isCmdFile = /\.(cmd|bat)$/i.test(base);
          if ((SHIMS.has(lower) || isCmdFile) && !hasShellOpt && !usesCrossSpawn) {
            ctx.report({
              rule: 'js/spawn-shim',
              file: f.path,
              line,
              severity: isTest ? 'warn' : 'error',
              message: isCmdFile
                ? `${call.fn}("${first}") starts a ${/\.bat$/i.test(base) ? '.bat' : '.cmd'} file without { shell: true }. Current Node versions refuse that on Windows with "spawn EINVAL".`
                : `${call.fn}("${first}") has no { shell: true }. On Windows "${first}" is ${/^(?:npm|npx)$/.test(lower) ? '' : 'normally '}${first}.cmd, a script and not a program, so this fails with "spawn ${first} ENOENT".`,
              snippet: idx.lineText(line).trim(),
            });
            continue;
          }
        }

        if (isShellFn && call.args[0] && !guarded(line, 6) && !/\bshell\s*:\s*['"`][^'"`\n]*(?:bash|sh|zsh)\b/.test(call.text)) {
          let cmdText = first;
          const rawArg = call.args[0];
          if (cmdText == null && /^`[\s\S]*`$/.test(rawArg)) cmdText = rawArg.slice(1, -1).replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, 'X');
          if (cmdText != null) {
            const { reasons, severe } = shellSyntaxProblems(cmdText);
            if (reasons.length) {
              ctx.report({
                rule: 'js/exec-shell-syntax',
                file: f.path,
                line,
                severity: severe && !isTest ? 'error' : 'warn',
                message: `${call.fn}() runs this string through cmd.exe on Windows: ${reasons.slice(0, 2).join('; ')}.`,
                snippet: idx.lineText(line).trim(),
              });
            }
          }
        }

        if (!isShellFn && call.fn !== 'fork' && first == null && call.args[0] && !hasShellOpt && !usesCrossSpawn) {
          const inline = /['"`]([\w.\\/-]+\.(?:cmd|bat))['"`]/.exec(call.args[0]);
          const viaVar = /^\w+$/.test(call.args[0]) && cmdVars.has(call.args[0]);
          if (inline || viaVar) {
            ctx.report({
              rule: 'js/spawn-shim',
              file: f.path,
              line,
              severity: isTest ? 'warn' : 'error',
              message: `${call.fn}() is given ${inline ? `"${inline[1]}"` : `"${call.args[0]}", a .cmd file,`} without { shell: true }. This used to work. Since the April 2024 Node security releases it fails on Windows with "spawn EINVAL".`,
              snippet: idx.lineText(line).trim(),
            });
            continue;
          }
        }

        const cmdName = isShellFn ? leadingCommand(first ?? tpl ?? '') : first != null && !/[\\/\s]/.test(first) ? first : null;
        const cls = classifyCommand(cmdName);
        // a Windows command in a file that checks for win32 somewhere is a branch we cannot see
        const branched = cls && ((cls.only === 'Windows' && mentions(/win32|isWindows|isWin\b/)) || (cls.only === 'macOS' && mentions(/darwin|isMac/)) || (cls.only === 'Linux' && mentions(/['"`]linux['"`]|isLinux/)));
        if (cls && !branched && !guarded(line, 6)) {
          // exec("mkdir -p") style: mkdir exists on Windows but the flag does not
          const fix = NODE_FIX[cmdName.toLowerCase()];
          ctx.report({
            rule: 'js/shell-command',
            file: f.path,
            line,
            breaks: cls.breaks,
            severity: isTest ? 'warn' : 'error',
            message: `${call.fn}(${truncate(JSON.stringify(first ?? tpl ?? cmdName), 50)}) runs "${cmdName}", which exists on ${cls.only} only.`,
            fix: fix ? `Use ${fix}.` : undefined,
            snippet: idx.lineText(line).trim(),
          });
        } else if (cmdName && /^(?:python3?|pip3?)$/.test(cmdName) && !guarded(line, 6)) {
          const three = cmdName.endsWith('3');
          ctx.report({
            rule: 'js/shell-command',
            file: f.path,
            line,
            breaks: three ? [WINDOWS] : [MACOS, LINUX],
            severity: 'warn',
            message: three ? `${call.fn}() starts "${cmdName}" by name. A python.org install on Windows has "python" and "py", but no "${cmdName}".` : `${call.fn}() starts "${cmdName}" by name. macOS and most Linux systems only have "${cmdName}3".`,
            fix: 'Try both names (python3, then python), or let the user set the interpreter in an environment variable.',
            snippet: idx.lineText(line).trim(),
          });
        } else if (isShellFn && cmdName === 'mkdir' && /\bmkdir\s+-[a-z]*p\b/.test(first ?? tpl ?? '') && !guarded(line, 6)) {
          ctx.report({ rule: 'js/shell-command', file: f.path, line, breaks: [WINDOWS], severity: isTest ? 'warn' : 'error', message: `${call.fn}("mkdir -p ...") relies on a Unix flag. In cmd.exe it creates a folder named "-p".`, fix: 'Use fs.mkdirSync(path, { recursive: true }).', snippet: idx.lineText(line).trim() });
        }
      }
    }

    if (nodeSide) {
      // ---- environment variables
      const UNIX_ENV = dict({ HOME: ['os.homedir()', /USERPROFILE|homedir|HOMEPATH/], USER: ['os.userInfo().username', /USERNAME|userInfo|LNAME/], LOGNAME: ['os.userInfo().username', /USERNAME|userInfo/], TMPDIR: ['os.tmpdir()', /\bTEMP\b|\bTMP\b|tmpdir/], PWD: ['process.cwd()', /cwd\s*\(|\bCD\b/] });
      // only the ones people reach for as "the home folder" or "the config folder"; SystemRoot and friends are Windows-only code by nature
      const WIN_ENV = dict({ USERPROFILE: ['os.homedir()', /\bHOME\b|homedir/], APPDATA: ['an OS-aware helper such as the `env-paths` package', /XDG_|\bHOME\b|homedir|Library/], LOCALAPPDATA: ['an OS-aware helper such as the `env-paths` package', /XDG_|\bHOME\b|homedir|Library/], USERNAME: ['os.userInfo().username', /\bUSER\b|userInfo|LOGNAME/], TEMP: ['os.tmpdir()', /TMPDIR|tmpdir/] });
      const seenVar = new Set();
      for (const m of code.matchAll(/\bprocess\.env(?:\.([A-Za-z_]\w*)|\[\s*(['"])([A-Za-z_]\w*)\2\s*\])/g)) {
        if (inString(m.index)) continue;
        const name = m[1] || m[3];
        const unix = UNIX_ENV[name];
        const win = WIN_ENV[name];
        if (!unix && !win) continue;
        const line = lineOf(m.index);
        const stmt = statementAt(line);
        const after = code.slice(m.index + m[0].length, m.index + m[0].length + 12);
        if (/^\s*(\|\||\?\?|=(?!=))/.test(after)) continue; // has a fallback, or is being assigned
        if (/^\s*(?:&&|\?(?!\.)|[!=]==?|\)\s*(?:\{|&&|\|\|)|\s+in\b)/.test(after)) continue; // a test for its presence, not a use
        if (isTest) continue;
        if (win && mentions(/win32|isWindows|isWin\b/)) continue;
        const before = code.slice(Math.max(0, m.index - 14), m.index);
        if (/(\|\||\?\?|&&|!|if\s*\()\s*$/.test(before)) continue; // is itself the fallback, or a presence test
        if (/\b(?:delete|in)\s+$/.test(before) || /['"]\s*in\s+$/.test(before)) continue;
        const [use, peer] = unix || win;
        if (peer.test(stmt.replace(m[0], '')) || guarded(line, 4)) continue;
        if (seenVar.has(name)) continue;
        seenVar.add(name);
        ctx.report({
          rule: 'js/env-var',
          file: f.path,
          line,
          breaks: unix ? [WINDOWS] : [MACOS, LINUX],
          severity: isTest ? 'info' : 'warn',
          message: unix ? `process.env.${name} is not set in cmd.exe or PowerShell, so this is undefined on Windows.` : `process.env.${name} only exists on Windows. On macOS and Linux this is undefined.`,
          fix: `Use ${use}.`,
          snippet: idx.lineText(line).trim(),
        });
      }
      for (const m of code.matchAll(/\b(?:const|let|var)\s*\{([^}]*)\}\s*=\s*process\.env\b/g)) {
        const names = m[1].split(',').map((s) => s.trim().split(/[\s:=]/)[0]);
        const line = lineOf(m.index);
        if (guarded(line, 4)) continue;
        for (const name of names) {
          if (!UNIX_ENV[name] || seenVar.has(name)) continue;
          if (/=/.test(m[1].split(',').find((s) => s.trim().startsWith(name)) || '')) continue;
          if (UNIX_ENV[name][1].test(m[1])) continue;
          seenVar.add(name);
          ctx.report({ rule: 'js/env-var', file: f.path, line, breaks: [WINDOWS], severity: isTest ? 'info' : 'warn', message: `${name} from process.env is not set in cmd.exe or PowerShell, so it is undefined on Windows.`, fix: `Use ${UNIX_ENV[name][0]}.`, snippet: idx.lineText(line).trim() });
        }
      }

      // ---- hard-coded /tmp, /dev/null, /proc
      const seenPath = new Set();
      for (const m of code.matchAll(/(['"`])(\/tmp(?:\/[^'"`\n]*)?|\/var\/tmp(?:\/[^'"`\n]*)?|\/dev\/null)\1/g)) {
        const p = m[2];
        const kind = p === '/dev/null' ? 'null' : 'tmp';
        const line = lineOf(m.index);
        if (inString(m.index)) continue; // a quote inside a longer string, such as an error message
        // compared with, not opened: `p === '/dev/null'`, `case '/tmp':`, `x.startsWith('/tmp/')`
        const before = code.slice(Math.max(0, m.index - 24), m.index);
        const afterLit = code.slice(m.index + m[0].length, m.index + m[0].length + 6);
        if (/(?:[!=]==?|\bcase|\.(?:includes|startsWith|endsWith|indexOf|has)\s*\()\s*$/.test(before) || /^\s*[!=]==?/.test(afterLit)) continue;
        if (isTest || seenPath.has(kind) || guarded(line, 6)) continue;
        if (/existsSync\s*\(|\.access(?:Sync)?\s*\(|\.stat(?:Sync)?\s*\(/.test(idx.lineText(line))) continue; // a check for whether it is there
        // a URL path, route or CLI example rather than a file
        const lt = idx.lineText(line);
        if (/https?:\/\/|\.(?:get|post|put|use|route|all)\s*\(|(?:^|\s)(?:\*|\/\/)/.test(lt.slice(0, 200)) && kind === 'tmp' && !/fs\.|path\.|write|read|mkdir|open|stream|spawn|exec/i.test(lt)) continue;
        seenPath.add(kind);
        ctx.report({
          rule: 'js/hardcoded-path',
          file: f.path,
          line,
          severity: isTest ? 'info' : 'warn',
          message: kind === 'null' ? '"/dev/null" does not exist on Windows.' : `"${truncate(p, 40)}" does not exist on Windows (Node resolves it to C:\\tmp, which is usually missing).`,
          fix: kind === 'null' ? 'Use os.devNull, or stdio: "ignore" for child processes.' : 'Use fs.mkdtempSync(path.join(os.tmpdir(), "name-")).',
          snippet: lt.trim(),
        });
      }

      // ---- real paths split or matched on "/"
      const posixOnly = /['"](?:node:)?path\/posix['"]|['"](?:pathe|upath|path-browserify|pathe\/utils|slash|normalize-path)['"]|\bposix\b|normalizePath|toPosixPath|toUnixPath/.test(code);
      if (!posixOnly) {
        const seenSep = new Set();
        const sepHit = (offset, recv, method, lit) => {
          const line = lineOf(offset);
          const key = recv + method;
          if (seenSep.has(key) || guarded(line, 4)) return;
          const lt = idx.lineText(line);
          if (NORMALISED.test(lt)) return;
          seenSep.add(key);
          ctx.report({
            rule: 'js/path-separator',
            file: f.path,
            line,
            severity: isTest ? 'info' : 'warn',
            message: `${recv}.${method}(${JSON.stringify(lit)}) assumes "/" separators, but ${recv.length > 24 ? 'this value' : recv} is a real path with backslashes on Windows.`,
            fix: method === 'split' ? 'Split on path.sep, or use path.basename / path.dirname / path.parse.' : 'Normalise first (p.split(path.sep).join("/")) or use path.relative.',
            snippet: lt.trim(),
          });
        };
        const METHODS = 'split|includes|indexOf|lastIndexOf|endsWith|startsWith|replace|replaceAll';
        // the quote is capture group q, so the closing quote must refer back to that group
        const lit = (q) => '(?:(["\'`])([^"\'`\\n]*\\/[^"\'`\\n]*)\\' + q + ')';
        const directRe = new RegExp('(__dirname|__filename|process\\.cwd\\(\\)|import\\.meta\\.(?:dirname|filename))\\s*\\.\\s*(' + METHODS + ')\\s*\\(\\s*' + lit(3), 'g');
        for (const m of code.matchAll(directRe)) sepHit(m.index, m[1], m[2], m[4]);
        for (const [name, list] of decls) {
          if (!list.some((d) => d.path)) continue;
          const re = new RegExp('(?<![\\w.$])' + name.replace(/\$/g, '\\$') + '\\s*\\.\\s*(' + METHODS + ')\\s*\\(\\s*' + lit(2), 'g');
          for (const m of code.matchAll(re)) {
            if (m[1] === 'startsWith' && m[3] === '/') continue;
            const decl = pathDecl(name, m.index);
            if (!decl) continue;
            // converted to forward slashes somewhere between where it was made and here?
            const between = code.slice(decl.index + 4, m.index);
            if (new RegExp('(?<![\\w.$])' + name.replace(/\$/g, '\\$') + '\\s*=\\s*[^=][^;\\n]*(?:replace(?:All)?\\s*\\(|normalize|slash|posix|split\\s*\\()').test(between)) continue;
            sepHit(m.index, name, m[1], m[3]);
          }
        }
      }

      // ---- PATH split or joined with ":"
      for (const m of code.matchAll(/process\.env\.(?:PATH|NODE_PATH)\b[^;\n]{0,40}?\.split\s*\(\s*(['"`]):\1\s*\)|\.join\s*\(\s*(['"`]):\2\s*\)\s*;?[^\n]{0,0}(?=[^\n]*)|(['"`])[^'"`\n]*\$\{[^}]+\}:\$\{process\.env\.(?:PATH|NODE_PATH)\}|\+\s*(['"`]):\4\s*\+\s*process\.env\.(?:PATH|NODE_PATH)\b|process\.env\.(?:PATH|NODE_PATH)\s*\+\s*(['"`]):/g)) {
        const line = lineOf(m.index);
        const lt = idx.lineText(line);
        // the match starts at process.env or at .join / + ; text inside a string is just text
        if (/^[p.+]/.test(m[0]) && inString(m.index)) continue;
        if (!/PATH/.test(lt) || /delimiter/.test(lt) || guarded(line, 3)) continue;
        ctx.report({ rule: 'js/path-delimiter', file: f.path, line, severity: isTest ? 'warn' : 'error', message: 'PATH entries are separated with ":" here. On Windows the separator is ";" and ":" is part of every entry (C:\\...).', fix: 'Use path.delimiter.', snippet: lt.trim() });
        break;
      }
    }

    // ---- backslash paths
    if (nodeSide) {
      for (const m of code.matchAll(/\b(?:require|readFileSync|readFile|writeFileSync|writeFile|existsSync|readdirSync|readdir|join|resolve|createReadStream|createWriteStream|mkdirSync|mkdir|statSync|stat|accessSync|access|copyFileSync|copyFile|rmSync|unlinkSync|import)\s*\(\s*(['"])((?:\.{1,2}\\\\|[\w-]+\\\\)(?:[\w .-]+\\\\)*[\w .-]+)\1/g)) {
        const line = lineOf(m.index);
        if (guarded(line, 4)) continue;
        ctx.report({ rule: 'js/backslash-path', file: f.path, line, message: `"${truncate(m[2], 50)}" uses backslashes as separators. On macOS and Linux that is a single file name, and it is not found.`, fix: `"${m[2].replace(/\\\\/g, '/')}"`, snippet: idx.lineText(line).trim() });
      }
    }

    // ---- process.getuid() and friends (one finding per file)
    {
      const hits = [];
      for (const m of code.matchAll(/\bprocess\.(getuid|geteuid|getgid|getegid|getgroups|setuid|seteuid|setgid|setegid|setgroups|initgroups)\s*\(/g)) {
        if (inString(m.index)) continue;
        const line = lineOf(m.index);
        const around = idx.span(line - 4, line + 1);
        if (new RegExp('process\\.' + m[1] + '\\s*(?:&&|\\?|\\)|!==|!=|===|==)|typeof\\s+process\\.' + m[1] + "|['\"]" + m[1] + "['\"]\\s+in\\s+process").test(around) || guarded(line, 5)) continue;
        hits.push({ line, api: m[1] });
      }
      if (hits.length) {
        const apis = [...new Set(hits.map((h) => h.api))];
        ctx.report({
          rule: 'js/posix-only-api',
          file: f.path,
          line: hits[0].line,
          severity: isTest ? 'warn' : 'error',
          message: `process.${hits[0].api}() does not exist on Windows. The call throws "process.${hits[0].api} is not a function".${hits.length > 1 ? ` (${hits.length} such calls in this file${apis.length > 1 ? ': ' + apis.join(', ') : ''})` : ''}`,
          fix: `process.${hits[0].api}?.()`,
          snippet: idx.lineText(hits[0].line).trim(),
        });
      }
    }

    // ---- timestamps in file names
    for (const m of code.matchAll(/\.\s*(toISOString|toLocaleString|toLocaleTimeString|toTimeString|toUTCString|toJSON)\s*\(\s*[^()]*\)|\bnew\s+Date\s*\(\s*\)\s*(?=[}+])|\bDate\s*\(\s*\)\s*(?=[}+])/g)) {
      const end = m.index + m[0].length;
      const after = code.slice(end, end + 50);
      if (/^\s*\.\s*(?:replace|replaceAll|slice|substring|substr|split|match)\s*\(/.test(after)) continue;
      const line = lineOf(m.index);
      const stmt = idx.span(line, line + 1);
      if (/\.replace(?:All)?\s*\(\s*(?:\/[^/]*:|['"]:)/.test(stmt)) continue;
      // must be embedded in a string that looks like a file name, and reach a file API
      const lt = idx.lineText(line);
      const inName = /\$\{[^}]*\}[^`'"\n]*\.(?:json|log|txt|csv|md|html|png|jpe?g|zip|tar|gz|sql|bak|db|xml|ya?ml|pdf|webm|mp4|har|dump|out|err|tmp)\b|\+\s*['"`]\.(?:json|log|txt|csv|md|html|png|jpe?g|zip|tar|gz|sql|bak|db|xml|ya?ml|pdf|webm|mp4|har|dump|out|err|tmp)['"`]/.test(lt);
      const sink = /\b(?:writeFile|writeFileSync|appendFile|appendFileSync|createWriteStream|mkdir|mkdirSync|copyFile|copyFileSync|rename|renameSync|open|openSync|path\.join|path\.resolve|join\(|resolve\(|screenshot|saveAs|download)\b/.test(stmt) || /\b(?:const|let|var)\s+\w*(?:file|path|name|dir|dest|output|out|log|backup|report|snapshot|dump|archive)\w*\s*=/i.test(lt);
      if (!inName || !sink) continue;
      if (m[1] === 'toJSON' && !/Date/.test(lt)) continue;
      ctx.report({ rule: 'js/timestamp-filename', file: f.path, line, severity: isTest ? 'warn' : 'error', message: `A file name is built from ${m[1] ? m[1] + '()' : 'a Date'}, which contains ":"${/^toLocale/.test(m[1] || '') ? ' (and "/" in many locales)' : ''}. Windows cannot create that file.`, fix: 'new Date().toISOString().replace(/[:.]/g, "-")', snippet: lt.trim() });
    }

    // ---- file content split on "\n" only
    if (nodeSide && !isTest) {
      const pinned = ga && attrsFor(ga, 'x.txt').eol === 'lf';
      if (!pinned) {
        const textVars = new Set();
        for (const m of code.matchAll(/\b(?:const|let|var)\s+(\w+)\s*=\s*(?:await\s+)?(?:fs\.|fsp\.|fs\.promises\.|promises\.)?(?:readFileSync|readFile)\s*\(/g)) {
          const open = m.index + m[0].length - 1;
          const close = matchBracket(code, open);
          if (close === -1) continue;
          const args = code.slice(open + 1, close);
          const tail = code.slice(close + 1, close + 40);
          if (/['"`]utf-?8['"`]|encoding/i.test(args) || /^\s*\.\s*toString\s*\(/.test(tail)) textVars.add(m[1]);
        }
        let hit = null;
        const chain = /(?:readFileSync|readFile)\s*\((?:[^()]|\([^()]*\))*\)\s*(?:\.\s*toString\s*\(\s*\)\s*)?\.\s*split\s*\(\s*(?:(['"`])\\n\1|(os\.EOL|EOL))\s*\)/.exec(code);
        if (chain) hit = { index: chain.index, what: chain[2] || 'newline' };
        if (!hit) {
          for (const v of textVars) {
            const m = new RegExp('(?<![\\w.$])' + v + '\\s*\\.\\s*split\\s*\\(\\s*(["\'`]\\\\n["\'`]|os\\.EOL|EOL)\\s*\\)').exec(code);
            if (m) {
              hit = { index: m.index, what: m[1] };
              break;
            }
          }
        }
        if (hit) {
          const line = lineOf(hit.index);
          const eol = /EOL/.test(hit.what);
          ctx.report({
            rule: 'js/eol-split',
            file: f.path,
            line,
            message: eol ? 'File content is split on os.EOL. On Windows that is "\\r\\n", which never matches a file saved with LF endings.' : 'File content is split on "\\n". A file with CRLF endings (common on a Windows checkout) leaves "\\r" at the end of each line.',
            fix: '.split(/\\r?\\n/)',
            snippet: idx.lineText(line).trim(),
          });
        }
      }
    }
  }
}
