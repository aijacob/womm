#!/usr/bin/env node
// womm 1.0.0, the whole command line tool in one file. Built from https://github.com/aijacob/womm by scripts/build.mjs.
// It reads files and prints a report. It makes no network requests.
var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// src/node/cli.js
import fs from "node:fs";
import fsp3 from "node:fs/promises";
import path3 from "node:path";

// src/core/rules/files.js
var files_exports = {};
__export(files_exports, {
  rules: () => rules,
  run: () => run
});

// src/core/meta.js
var WINDOWS = "windows";
var MACOS = "macos";
var LINUX = "linux";
var ALL_OS = [WINDOWS, MACOS, LINUX];
var OS_LABEL = { windows: "Windows", macos: "macOS", linux: "Linux" };
var SEVERITIES = ["error", "warn", "info"];
function defineRule(rule) {
  if (!rule.id || !rule.title || !rule.breaks) throw new Error("rule needs id, title and breaks: " + JSON.stringify(rule.id));
  return Object.freeze({ severity: "error", symptoms: [], patterns: [], refs: [], ...rule });
}
var POSIX_ONLY_COMMANDS = /* @__PURE__ */ new Set([
  "rm",
  "cp",
  "mv",
  "cat",
  "ls",
  "grep",
  "egrep",
  "fgrep",
  "sed",
  "awk",
  "gawk",
  "touch",
  "chmod",
  "chown",
  "chgrp",
  "ln",
  "which",
  "export",
  "source",
  ".",
  "sh",
  "bash",
  "zsh",
  "dash",
  "ksh",
  "sleep",
  "kill",
  "pkill",
  "killall",
  "xargs",
  "tee",
  "head",
  "tail",
  "wc",
  "tr",
  "cut",
  "pwd",
  "printenv",
  "env",
  "test",
  "[",
  "[[",
  "true",
  "false",
  ":",
  "clear",
  "open",
  "xdg-open",
  "sudo",
  "make",
  "nohup",
  "time",
  "uname",
  "tput",
  "read",
  "unset",
  "alias",
  "basename",
  "dirname",
  "realpath",
  "readlink",
  "mktemp",
  "unzip",
  "zip",
  "gzip",
  "gunzip",
  "md5sum",
  "sha1sum",
  "sha256sum",
  "shasum",
  "wget",
  "rsync",
  "printf",
  "seq",
  "uniq",
  "diff",
  "patch",
  "date",
  "df",
  "du",
  "ps",
  "lsof",
  "pgrep",
  "stat",
  "file",
  "id",
  "yes",
  "trap",
  "eval",
  "exec",
  "wait",
  "jq",
  "envsubst",
  "nproc",
  "pbcopy",
  "pbpaste",
  "osascript",
  "say",
  "defaults"
]);
var POSIX_ALTERNATIVES = {
  rm: 'rimraf, or node -e "fs.rmSync(p,{recursive:true,force:true})"',
  cp: "cpy-cli, shx cp, or fs.cpSync in a small Node script",
  mv: "shx mv, or fs.renameSync in a small Node script",
  mkdir: 'mkdirp, or node -e "fs.mkdirSync(p,{recursive:true})"',
  cat: "shx cat, or a small Node script",
  ls: "shx ls",
  touch: "shx touch",
  chmod: "a Node script with fs.chmodSync (and it is a no-op on Windows anyway)",
  which: "the `which` package from npm",
  export: "cross-env",
  sleep: 'node -e "setTimeout(()=>{},1000)"',
  open: "the `open-cli` package",
  "xdg-open": "the `open-cli` package",
  sh: "a Node script, so nobody needs a Unix shell",
  bash: "a Node script, so nobody needs a Unix shell",
  make: "npm scripts or a Node script (make is not installed on Windows)",
  kill: "the `kill-port` or `tree-kill` package",
  true: "exit 0 in a Node script, or run-s/concurrently flags that ignore failures",
  grep: "a Node script",
  sed: "a Node script, or the `replace-in-file` package"
};
var BUN_BUILTINS = /* @__PURE__ */ new Set(["cd", "ls", "rm", "echo", "pwd", "bun", "cat", "touch", "mkdir", "which", "mv", "exit", "true", "false", "yes", "seq", "dirname", "basename"]);
var YARN_BUILTINS = /* @__PURE__ */ new Set(["cd", "pwd", "true", "false", "exit", "echo", "test", "[", "sleep", "unset", ":", "export"]);
var MISSING_ON_MACOS = {
  timeout: 'macOS has no timeout command. Use `perl -e "alarm shift; exec @ARGV" 10 cmd`, or install coreutils (gtimeout).',
  nproc: "macOS has no nproc. `getconf _NPROCESSORS_ONLN` works on both.",
  tac: "macOS has no tac. `tail -r` is the BSD equivalent; `awk '{a[NR]=$0} END{for(i=NR;i>0;i--)print a[i]}'` works on both.",
  shuf: "macOS has no shuf. `sort -R` works on both.",
  flock: "macOS has no flock command. Use mkdir as a lock, or shlock.",
  setsid: "macOS has no setsid command.",
  pidof: "macOS has no pidof. `pgrep -x name` works on both.",
  free: "macOS has no free. Use vm_stat on macOS.",
  wget: "macOS does not ship wget. `curl -fsSLO url` works on both.",
  watch: "macOS does not ship watch.",
  envsubst: "macOS does not ship envsubst (it is part of gettext).",
  lscpu: "macOS has no lscpu. Use sysctl on macOS.",
  ip: "macOS has no ip command. Use ifconfig or route on macOS.",
  "xdg-open": "xdg-open is Linux only. macOS uses `open`.",
  systemctl: "systemctl is Linux only.",
  "apt-get": "apt-get is Debian and Ubuntu only.",
  apt: "apt is Debian and Ubuntu only.",
  lsb_release: "lsb_release is Linux only. `uname -s` works on both."
};
var JS_PLATFORM_GUARD = /process\.platform|os\.platform\s*\(|os\.type\s*\(|\bisWindows\b|\bisWin\b|\bisWin32\b|\bIS_WINDOWS\b|\bisMac\b|\bisMacOS\b|\bisLinux\b|\bisDarwin\b|['"`]win32['"`]|['"`]darwin['"`]|navigator\.platform|\bIS_WIN\b|\bisPosix\b|\bisUnix\b/;
var PY_PLATFORM_GUARD = /sys\.platform|os\.name\b|platform\.system\s*\(|platform\.platform\s*\(|\bIS_WINDOWS\b|\bis_windows\b|\bisWindows\b|\bWINDOWS\b|\bis_win\b|\bIS_WIN\b|\bis_posix\b|\bIS_POSIX\b|\bis_linux\b|\bis_mac\b|\bis_darwin\b|\bIS_MAC\b|\bIS_LINUX\b|sys\.getwindowsversion|['"]nt['"]|['"]win32['"]|['"]Windows['"]|['"]Darwin['"]|['"]posix['"]|\bhasattr\s*\(\s*(os|signal|socket|select|time)\b/;
var SH_PLATFORM_GUARD = /\buname\b|\$OSTYPE|\$\{OSTYPE|\$MACHTYPE|\bdarwin\b|\bDarwin\b|\bLinux\b|\blinux-gnu\b|command -v|\btype -[pP]?\b|\bhash \w|\bwhich \w|runner\.os|RUNNER_OS|\bIS_MAC\b|\bIS_LINUX\b|\bbrew\b|\bgsed\b|\bggrep\b|\bgdate\b|\bgstat\b|--version/;
var TASK_WINDOWS = /* @__PURE__ */ new Set(["cls", "del", "copy", "xcopy", "robocopy", "move", "ren", "rd", "where", "start", "pause", "clip", "explorer", "notepad"]);
var TASK_MACOS = /* @__PURE__ */ new Set(["open", "pbcopy", "pbpaste", "say"]);
var TASK_LINUX = /* @__PURE__ */ new Set(["xdg-open", "xclip", "xsel", "notify-send"]);
var TASK_POSIX = /* @__PURE__ */ new Set([
  "rm",
  "cp",
  "mv",
  "cat",
  "ls",
  "grep",
  "egrep",
  "sed",
  "awk",
  "touch",
  "chmod",
  "chown",
  "ln",
  "which",
  "sh",
  "bash",
  "zsh",
  "sleep",
  "kill",
  "pkill",
  "killall",
  "xargs",
  "tee",
  "head",
  "tail",
  "wc",
  "tr",
  "cut",
  "pwd",
  "clear",
  "make",
  "unzip",
  "zip",
  "gzip",
  "gunzip",
  "wget",
  "rsync",
  "mktemp",
  "realpath",
  "readlink",
  "basename",
  "dirname",
  "df",
  "du",
  "ps",
  "lsof",
  "pgrep",
  "md5sum",
  "sha1sum",
  "sha256sum",
  "shasum",
  "sudo",
  "nohup",
  "printenv",
  "export",
  "source",
  "nproc"
]);
function classifyTaskCommand(name) {
  if (!name) return null;
  const n = String(name).toLowerCase();
  if (TASK_WINDOWS.has(n)) return { only: "Windows", breaks: [MACOS, LINUX] };
  if (TASK_MACOS.has(n)) return { only: "macOS", breaks: [WINDOWS, LINUX] };
  if (TASK_LINUX.has(n)) return { only: "Linux", breaks: [WINDOWS, MACOS] };
  if (TASK_POSIX.has(n)) return { only: "macOS and Linux", breaks: [WINDOWS] };
  return null;
}

// src/core/util.js
var posix = {
  normalize(p) {
    const abs = p.startsWith("/");
    const out = [];
    for (const seg of p.split("/")) {
      if (seg === "" || seg === ".") continue;
      if (seg === "..") {
        if (out.length && out[out.length - 1] !== "..") out.pop();
        else if (!abs) out.push("..");
        continue;
      }
      out.push(seg);
    }
    return (abs ? "/" : "") + out.join("/");
  },
  join(...parts) {
    return posix.normalize(parts.filter((p) => p !== "" && p != null).join("/"));
  },
  dirname(p) {
    const i = p.lastIndexOf("/");
    return i === -1 ? "" : p.slice(0, i);
  },
  basename(p) {
    const i = p.lastIndexOf("/");
    return i === -1 ? p : p.slice(i + 1);
  },
  extname(p) {
    const b = posix.basename(p);
    const i = b.lastIndexOf(".");
    return i <= 0 ? "" : b.slice(i);
  }
};
function lineIndex(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return {
    starts,
    count: starts.length,
    pos(offset) {
      let lo = 0;
      let hi = starts.length - 1;
      while (lo < hi) {
        const mid = lo + hi + 1 >> 1;
        if (starts[mid] <= offset) lo = mid;
        else hi = mid - 1;
      }
      return { line: lo + 1, col: offset - starts[lo] + 1 };
    },
    lineText(line) {
      const s = starts[line - 1];
      if (s === void 0) return "";
      const e = line < starts.length ? starts[line] - 1 : text.length;
      return text.slice(s, e).replace(/\r$/, "");
    },
    /** Text of lines [from, to], clamped. */
    span(from, to) {
      const a = starts[Math.max(1, from) - 1] ?? 0;
      const b = to >= starts.length ? text.length : starts[to];
      return text.slice(a, b);
    }
  };
}
function globToRegExp(glob) {
  let g = glob.trim();
  let anchored = false;
  if (g.startsWith("/")) {
    anchored = true;
    g = g.slice(1);
  }
  const dirOnly = g.endsWith("/");
  if (dirOnly) g = g.slice(0, -1);
  const hasSlash = g.includes("/");
  let re = "";
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === "*") {
      if (g[i + 1] === "*") {
        if (g[i + 2] === "/") {
          re += "(?:.*/)?";
          i += 2;
        } else {
          re += ".*";
          i += 1;
        }
      } else re += "[^/]*";
    } else if (c === "?") re += "[^/]";
    else if (c === "{") {
      const end = g.indexOf("}", i);
      if (end === -1) re += "\\{";
      else {
        re += "(?:" + g.slice(i + 1, end).split(",").map(escapeRe).join("|") + ")";
        i = end;
      }
    } else re += escapeRe(c);
  }
  const prefix = anchored || hasSlash ? "^" : "^(?:.*/)?";
  return new RegExp(prefix + re + (dirOnly ? "(?:/.*)$" : "(?:/.*)?$"));
}
function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}
function makeMatcher(globs) {
  const res = (globs || []).map(globToRegExp);
  return (p) => res.some((r) => r.test(p));
}
function matchBracket(text, open) {
  const pairs = { "(": ")", "[": "]", "{": "}" };
  const want = pairs[text[open]];
  if (!want) return -1;
  const stack = [want];
  const limit = Math.min(text.length, open + 2e4);
  for (let i = open + 1; i < limit; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === "`") {
      i = skipString(text, i);
      if (i === -1) return -1;
      continue;
    }
    if (pairs[c]) stack.push(pairs[c]);
    else if (c === ")" || c === "]" || c === "}") {
      if (stack[stack.length - 1] !== c) return -1;
      stack.pop();
      if (!stack.length) return i;
    }
  }
  return -1;
}
function skipString(text, i) {
  const q = text[i];
  if ((q === '"' || q === "'") && text[i + 1] === q && text[i + 2] === q) {
    const end = text.indexOf(q + q + q, i + 3);
    return end === -1 ? -1 : end + 2;
  }
  for (let j = i + 1; j < text.length; j++) {
    const c = text[j];
    if (c === "\\") {
      j++;
      continue;
    }
    if (c === q) return j;
    if (c === "\n" && q !== "`") return j - 1;
  }
  return -1;
}
function splitArgs(argText) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < argText.length; i++) {
    const c = argText[i];
    if (c === '"' || c === "'" || c === "`") {
      const e = skipString(argText, i);
      if (e === -1) break;
      i = e;
    } else if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") depth--;
    else if (c === "," && depth === 0) {
      out.push(argText.slice(start, i).trim());
      start = i + 1;
    }
  }
  const last = argText.slice(start).trim();
  if (last) out.push(last);
  return out;
}
function literalValue(s) {
  const t = s.trim();
  const m = /^(?:[rRbBuUfF]{0,2})?(['"`])([\s\S]*)\1$/.exec(t);
  if (!m) return null;
  const body = m[2];
  if (m[1] === "`" && body.includes("${")) return null;
  for (let i = 0; i < body.length; i++) {
    if (body[i] === "\\") {
      i++;
      continue;
    }
    if (body[i] === m[1]) return null;
  }
  return body;
}
var TEST_PATH = /(^|\/)(tests?|__tests__|__mocks__|spec|specs|e2e|fixtures?|__fixtures__|testdata|test-data|mocks?|stubs?|cypress|playwright|testing|integration-tests?|tests-[\w-]+|test-[\w-]+|playground)(\/|$)|\.(test|spec|e2e|stories|bench|tst)\.[cm]?[jt]sx?$|(^|\/)(test_[^/]*|[^/]*_tests?|conftest|tests?)\.(py|rs|go|rb|php)$|(^|\/)[^/]*Tests?\.(java|kt|cs|swift)$|_spec\.rb$/i;
function isTestPath(p) {
  return TEST_PATH.test(p);
}
var FIXTURE_PATH = /(^|\/)(\.?fixtures?|__fixtures__|testdata|test-data|test_data|__snapshots__|snapshots?|golden|goldens|cassettes|samples|testcases|test-cases|test_cases|cases|[a-z]+Cases|expected|corpus|vectors)(\/|$)/;
function isFixturePath(p) {
  return FIXTURE_PATH.test(p);
}
var VENDOR_PATH = /(^|\/)(node_modules|vendor|vendors|third_party|third-party|bower_components|dist|build|out|coverage|\.next|\.nuxt|\.svelte-kit|\.output|\.cache|\.turbo|\.venv|venv|site-packages|__pycache__|\.tox|\.mypy_cache|target|Pods|\.gradle|\.yarn|\.pnpm-store|\.git)(\/|$)|\.min\.(js|css)$|[.-]bundle\.js$|\.map$/i;
function isVendorPath(p) {
  return VENDOR_PATH.test(p);
}
function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many ?? one + "s"}`;
}
function uniq(arr) {
  return [...new Set(arr)];
}
function guardedNearby(idx, line, radius, re) {
  const text = idx.span(line - radius, line + radius);
  return re.test(text);
}
function truncate(s, n = 120) {
  const one = String(s).replace(/\s+/g, " ").trim();
  return one.length > n ? one.slice(0, n - 3) + "..." : one;
}
function looksBinary(text) {
  const n = Math.min(text.length, 4096);
  for (let i = 0; i < n; i++) if (text.charCodeAt(i) === 0) return true;
  return false;
}
function dict(obj) {
  return Object.assign(/* @__PURE__ */ Object.create(null), obj);
}
function indentOf(line) {
  let w = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === " ") w++;
    else if (line[i] === "	") w += 8 - w % 8;
    else break;
  }
  return w;
}
function enclosing(idx, line, guardRe, maxLines = 400) {
  let cur = indentOf(idx.lineText(line));
  const stop = Math.max(1, line - maxLines);
  for (let l = line - 1; l >= stop; l--) {
    const text = idx.lineText(l);
    if (!text.trim()) continue;
    const ind = indentOf(text);
    if (ind >= cur) continue;
    cur = ind;
    const t = text.trim();
    if (/^(?:try\b|\}?\s*try\s*\{|try:)/.test(t)) return "try";
    if (guardRe.test(t)) return "guard";
    if (/^(?:async\s+)?(?:def|class)\s/.test(t)) {
      for (let d = l - 1; d >= stop; d--) {
        const dt = idx.lineText(d);
        if (!dt.trim()) continue;
        if (indentOf(dt) !== ind || !dt.trim().startsWith("@")) break;
        if (guardRe.test(dt)) return "guard";
      }
    }
    if (ind === 0) break;
  }
  return null;
}
var OS_WORDS_ANY_CASE = /win32|windows|iswin|\bwin\b|_win\b|\bnt\b|darwin|macos|\bmac\b|ismac|\bosx\b|linux|posix|unix|cygwin|msys|mingw|\bbsd\b|platform|ostype|uname|runner_os|runner\.os/i;
var OS_WORDS_CAMEL = /(?:^|[a-z0-9_])(?:Win|Mac|Osx|OSX)(?![a-z])/;
var OS_WORDS = { test: (s) => OS_WORDS_ANY_CASE.test(s) || OS_WORDS_CAMEL.test(s) };
var SKIP_DIRS = /* @__PURE__ */ new Set([".git", "node_modules", ".venv", "venv", "__pycache__", ".tox", ".mypy_cache", ".pytest_cache", "dist", "build", "target", ".next", ".nuxt", ".svelte-kit", ".turbo", ".cache", ".gradle", "Pods", ".idea", ".yarn", "coverage", ".pnpm-store", "bower_components"]);

// src/core/rules/files.js
var rules = [
  defineRule({
    id: "files/reserved-name",
    title: "File name is reserved on Windows",
    breaks: [WINDOWS],
    summary: "CON, PRN, AUX, NUL, COM0-9 and LPT0-9 are device names on Windows. Git for Windows refuses to check out a path that uses one, with or without an extension, so the clone fails.",
    symptoms: ["error: invalid path '", "unable to create file", "fatal: unable to checkout working tree"],
    fix: "Rename the file (aux.js to auxiliary.js, con.ts to connection.ts).",
    refs: ["https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file#naming-conventions"]
  }),
  defineRule({
    id: "files/illegal-chars",
    title: "File name has characters Windows does not allow",
    breaks: [WINDOWS],
    summary: 'Windows file names cannot contain < > : " | ? * a backslash or control characters. The clone fails on Windows.',
    symptoms: ["error: invalid path '", "Filename, directory name, or volume label syntax is incorrect"],
    fix: "Rename the file. For timestamps, replace the colons (2026-01-01T12-00-00).",
    refs: ["https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file#naming-conventions"]
  }),
  defineRule({
    id: "files/trailing-dot-space",
    title: "File or folder name ends with a dot or a space",
    breaks: [WINDOWS],
    summary: "Windows silently strips a trailing dot or space from names, so the file cannot be checked out as named.",
    symptoms: ["error: invalid path '"],
    fix: "Rename it without the trailing dot or space.",
    refs: ["https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file#naming-conventions"]
  }),
  defineRule({
    id: "files/case-collision",
    title: "Two paths differ only by upper and lower case",
    breaks: [WINDOWS, MACOS],
    summary: "Windows and macOS use case-insensitive file systems by default. Only one of the two files can exist there, and git shows the other as permanently modified.",
    symptoms: ["the following paths have collided", "warning: the following paths have collided (e.g. case-sensitive paths on a case-insensitive filesystem)"],
    fix: "Rename or delete one of them with `git mv`.",
    refs: ["https://git-scm.com/docs/git-config#Documentation/git-config.txt-coreignoreCase"]
  }),
  defineRule({
    id: "files/unicode-collision",
    title: "Two paths are the same text in different Unicode forms",
    breaks: [MACOS],
    summary: "An accented name can be stored composed (NFC) or decomposed (NFD). macOS treats both as the same file, so the two paths collide there.",
    symptoms: ["the following paths have collided"],
    fix: "Keep one copy and normalise the name to NFC.",
    refs: ["https://git-scm.com/docs/git-config#Documentation/git-config.txt-coreprecomposeUnicode"]
  }),
  defineRule({
    id: "files/long-path",
    title: "Path is long enough to hit the Windows 260 character limit",
    breaks: [WINDOWS],
    severity: "warn",
    summary: "Windows limits a full path to 260 characters unless long paths are switched on. The limit includes the folder the repo is cloned into.",
    symptoms: ["Filename too long", "error: unable to create file", "The specified path, file name, or both are too long"],
    fix: "Shorten the folders or file name. Asking every user to run `git config core.longpaths true` is not a fix.",
    refs: ["https://learn.microsoft.com/en-us/windows/win32/fileio/maximum-file-path-limitation"]
  }),
  defineRule({
    id: "files/symlink",
    title: "Repository contains symbolic links",
    breaks: [WINDOWS],
    severity: "warn",
    summary: "Git for Windows only creates real symlinks with Developer Mode or admin rights. Otherwise each link becomes a small text file holding the target path, and anything reading through it breaks.",
    symptoms: ["EPERM: operation not permitted, symlink", "unable to create symlink"],
    fix: "Replace the link with the real file or a build step that copies it, or document that Windows users need Developer Mode and `git config core.symlinks true`.",
    refs: ["https://github.com/git-for-windows/git/wiki/Symbolic-Links"]
  }),
  defineRule({
    id: "files/committed-binaries",
    title: "Installed dependencies are committed",
    breaks: [WINDOWS, MACOS, LINUX],
    severity: "warn",
    summary: "A committed node_modules or Python virtualenv contains binaries and absolute paths from the machine that created it. It only works on that operating system and CPU.",
    symptoms: ["invalid ELF header", "is not a valid Win32 application", "Mach-O", "was compiled against a different Node.js version", "bad interpreter"],
    fix: "Remove it from git, add it to .gitignore, and let each machine install its own.",
    refs: ["https://docs.npmjs.com/cli/v11/configuring-npm/package-json#optionaldependencies"]
  }),
  defineRule({
    id: "files/os-junk",
    title: "Operating system leftovers are committed",
    breaks: [],
    severity: "info",
    summary: "Files like .DS_Store and Thumbs.db are written by Finder and Explorer. They are harmless but leak folder listings and add noise to every diff.",
    fix: "Delete them from git and add them to .gitignore.",
    refs: ["https://github.com/github/gitignore/tree/main/Global"]
  })
];
var RESERVED = /^(?:con|prn|aux|nul|com[0-9\u00b9\u00b2\u00b3]|lpt[0-9\u00b9\u00b2\u00b3]|conin\$|conout\$)(?:\..*)?$/i;
var ILLEGAL = /[<>:"|?*\\\u0000-\u001f]/;
var JUNK = /^(?:\.DS_Store|Thumbs\.db|ehthumbs\.db|desktop\.ini|\.Spotlight-V100|\.Trashes|\$RECYCLE\.BIN|\.AppleDouble|\._.+)$/;
var LONG_PATH = 200;
function run(ctx) {
  const { repo } = ctx;
  const seenDirSeg = /* @__PURE__ */ new Set();
  const long = [];
  const links = [];
  const junk = [];
  for (const f of repo.files) {
    const segs = f.path.split("/");
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      const isLast = i === segs.length - 1;
      const where = segs.slice(0, i + 1).join("/");
      if (!isLast) {
        if (seenDirSeg.has(where)) continue;
        seenDirSeg.add(where);
      }
      const kind = isLast ? "file" : "folder";
      if (RESERVED.test(seg)) {
        const dev = seg.split(".")[0].toUpperCase();
        ctx.report({ rule: "files/reserved-name", file: f.path, message: `The ${kind} "${seg}" cannot be checked out on Windows: ${dev} is a reserved device name, even with an extension.` });
      }
      const bad = ILLEGAL.exec(seg);
      if (bad) {
        const ch = bad[0].charCodeAt(0) < 32 ? `control character 0x${bad[0].charCodeAt(0).toString(16)}` : `"${bad[0]}"`;
        ctx.report({ rule: "files/illegal-chars", file: f.path, message: `The ${kind} "${seg}" contains ${ch}, which Windows does not allow in names.` });
      }
      if (/[. ]$/.test(seg)) {
        ctx.report({ rule: "files/trailing-dot-space", file: f.path, message: `The ${kind} "${seg}" ends with a ${seg.endsWith(".") ? "dot" : "space"}. Windows strips it, so this path cannot be checked out.` });
      }
    }
    if (f.path.length > LONG_PATH) long.push(f.path);
    if (f.symlink || f.mode === "120000") links.push(f.path);
    if (JUNK.test(posix.basename(f.path))) junk.push(f.path);
  }
  for (const [, paths] of repo.lower) {
    if (paths.length > 1) {
      ctx.report({ rule: "files/case-collision", file: paths[0], message: `${paths.map((p) => `"${p}"`).join(" and ")} differ only by case. On Windows and macOS only one of them can exist.`, related: paths.slice(1) });
    }
  }
  for (const [, dirs] of repo.lowerDirs) {
    if (dirs.length > 1) {
      const sample = repo.files.find((f) => f.path.startsWith(dirs[0] + "/"));
      ctx.report({ rule: "files/case-collision", file: sample ? sample.path : dirs[0], message: `The folders ${dirs.map((p) => `"${p}"`).join(" and ")} differ only by case. On Windows and macOS they merge into one folder.` });
    }
  }
  const nfc = /* @__PURE__ */ new Map();
  for (const f of repo.files) {
    if (/^[\u0000-\u007f]*$/.test(f.path)) continue;
    const key = f.path.normalize("NFC");
    if (!nfc.has(key)) nfc.set(key, []);
    nfc.get(key).push(f.path);
  }
  for (const [key, paths] of nfc) {
    if (paths.length > 1) ctx.report({ rule: "files/unicode-collision", file: paths[0], message: `"${key}" is committed ${paths.length} times in different Unicode forms. macOS treats them as one file.` });
  }
  if (long.length) {
    long.sort((a, b) => b.length - a.length);
    ctx.report({
      rule: "files/long-path",
      file: long[0],
      message: `${plural(long.length, "path is", "paths are")} longer than ${LONG_PATH} characters (longest: ${long[0].length}). Cloned into a normal folder, that passes the 260 character limit on Windows.`,
      related: long.slice(1, 6)
    });
  }
  if (links.length) {
    ctx.report({
      rule: "files/symlink",
      file: links[0],
      message: `${plural(links.length, "symbolic link")} in the repo (${links.slice(0, 3).join(", ")}${links.length > 3 ? ", ..." : ""}). On Windows without Developer Mode each becomes a text file containing the target path.`,
      related: links.slice(1, 6)
    });
  }
  const nativeRoots = /* @__PURE__ */ new Map();
  for (const f of repo.files) {
    const m = /^(.*?(?:^|\/)node_modules)\//.exec(f.path);
    if (m && (/\.node$/.test(f.path) || /(?:^|\/)node_modules\/(?:@esbuild\/|@rollup\/rollup-|@swc\/core-|@img\/sharp-|@next\/swc-|lightningcss-|@parcel\/watcher-|@tailwindcss\/oxide-|@biomejs\/cli-|fsevents\/)/.test(f.path))) {
      if (!nativeRoots.has(m[1])) nativeRoots.set(m[1], f.path);
    }
    if (/(^|\/)pyvenv\.cfg$/.test(f.path)) {
      const root = posix.dirname(f.path) || ".";
      ctx.report({ rule: "files/committed-binaries", file: f.path, message: `A Python virtualenv is committed at "${root}". It holds absolute paths and interpreter binaries from one machine and will not run anywhere else.` });
    }
  }
  for (const [root, sample] of nativeRoots) {
    ctx.report({ rule: "files/committed-binaries", file: sample, message: `"${root}" is committed and contains native binaries (for example ${posix.basename(sample)}). They only load on the operating system and CPU that installed them.` });
  }
  const realJunk = junk.filter((p) => !isVendorPath(p));
  if (realJunk.length) {
    ctx.report({ rule: "files/os-junk", file: realJunk[0], message: `${plural(realJunk.length, "operating system leftover")} committed (${uniqNames(realJunk).join(", ")}).`, related: realJunk.slice(1, 6) });
  }
}
function uniqNames(paths) {
  return [...new Set(paths.map((p) => posix.basename(p)))].slice(0, 4);
}

// src/core/rules/git.js
var git_exports = {};
__export(git_exports, {
  GITATTRIBUTES_BLOCK: () => GITATTRIBUTES_BLOCK,
  attrsFor: () => attrsFor,
  parseGitattributes: () => parseGitattributes,
  rules: () => rules2,
  run: () => run2
});

// src/core/lex-sh.js
function maskSh(src) {
  const n = src.length;
  const out = src.split("");
  const comments = [];
  const blank = (a, b) => {
    for (let k = a; k < b; k++) if (out[k] !== "\n" && out[k] !== "\r") out[k] = " ";
  };
  let i = 0;
  const pendingHeredocs = [];
  let wordStart = true;
  while (i < n) {
    const c = src[i];
    if (c === "\\") {
      i += 2;
      wordStart = false;
      continue;
    }
    if (c === "'") {
      const e = src.indexOf("'", i + 1);
      i = e === -1 ? n : e + 1;
      wordStart = false;
      continue;
    }
    if (c === '"') {
      let j = i + 1;
      while (j < n && src[j] !== '"') j += src[j] === "\\" ? 2 : 1;
      i = Math.min(j + 1, n);
      wordStart = false;
      continue;
    }
    if (c === "#" && wordStart) {
      let e = src.indexOf("\n", i);
      if (e === -1) e = n;
      comments.push({ start: i, end: e, text: src.slice(i, e) });
      blank(i, e);
      i = e;
      continue;
    }
    if (c === "<" && src[i + 1] === "<" && src[i + 2] !== "<") {
      const m = /^<<(-?)\s*(?:(['"])([^'"\n]+)\2|\\?([A-Za-z_][\w.-]*))/.exec(src.slice(i, i + 200));
      if (m) {
        pendingHeredocs.push({ strip: m[1] === "-", tag: m[3] || m[4] });
        i += m[0].length;
        wordStart = false;
        continue;
      }
    }
    if (c === "\n") {
      if (pendingHeredocs.length) {
        let pos = i + 1;
        for (const h of pendingHeredocs) {
          const bodyStart = pos;
          let end = -1;
          while (pos <= n) {
            let le = src.indexOf("\n", pos);
            if (le === -1) le = n;
            let line = src.slice(pos, le).replace(/\r$/, "");
            if (h.strip) line = line.replace(/^\t+/, "");
            if (line === h.tag) {
              end = pos;
              pos = le;
              break;
            }
            if (le === n) {
              pos = n;
              break;
            }
            pos = le + 1;
          }
          blank(bodyStart, end === -1 ? pos : end);
        }
        pendingHeredocs.length = 0;
        i = pos;
        wordStart = true;
        continue;
      }
      wordStart = true;
      i++;
      continue;
    }
    wordStart = c === " " || c === "	" || c === ";" || c === "(" || c === "&" || c === "|";
    i++;
  }
  return { code: out.join(""), comments };
}
function parseCommands(code, base = 0, out = []) {
  const n = code.length;
  let i = 0;
  let cur = null;
  let lastOp = null;
  const startCmd = (at) => {
    if (!cur) cur = { start: base + at, end: base + at, words: [], op: lastOp, nextOp: null };
  };
  const endCmd = (op, at) => {
    if (cur) {
      cur.end = base + at;
      cur.nextOp = op;
      if (cur.words.length) out.push(cur);
      cur = null;
    }
    lastOp = op;
  };
  while (i < n) {
    const c = code[i];
    if (c === " " || c === "	" || c === "\r") {
      i++;
      continue;
    }
    if (c === "\\" && (code[i + 1] === "\n" || code[i + 1] === "\r" && code[i + 2] === "\n")) {
      i += code[i + 1] === "\r" ? 3 : 2;
      continue;
    }
    if (c === "\n") {
      endCmd("\n", i);
      i++;
      continue;
    }
    if (c === "&" && code[i + 1] === "&") {
      endCmd("&&", i);
      i += 2;
      continue;
    }
    if (c === "|" && code[i + 1] === "|") {
      endCmd("||", i);
      i += 2;
      continue;
    }
    if (c === "|") {
      endCmd("|", i);
      i += code[i + 1] === "&" ? 2 : 1;
      continue;
    }
    if (c === ";") {
      endCmd(";", i);
      i += code[i + 1] === ";" ? 2 : 1;
      continue;
    }
    if (c === "&" && code[i + 1] !== ">") {
      endCmd("&", i);
      i++;
      continue;
    }
    if (c === "(" || c === ")") {
      endCmd(c, i);
      i++;
      continue;
    }
    startCmd(i);
    const wStart = i;
    let text = "";
    let bare = "";
    let sq = false;
    let dq = false;
    let subst = false;
    while (i < n) {
      const ch = code[i];
      if (ch === " " || ch === "	" || ch === "\n" || ch === "\r" || ch === ";" || ch === "|" || ch === ")") break;
      if (ch === "(" && !(i > wStart && code[i - 1] === "$")) break;
      if (ch === "&") {
        const prev = code[i - 1];
        const next = code[i + 1];
        if (!(prev === ">" || prev === "<" || next === ">")) break;
        text += ch;
        bare += ch;
        i++;
        continue;
      }
      if (ch === "\\") {
        if (code[i + 1] === "\n") {
          i += 2;
          continue;
        }
        if (i + 1 < n) {
          text += code[i + 1];
          bare += "\\" + code[i + 1];
        }
        i += 2;
        continue;
      }
      if (ch === "'") {
        const e = code.indexOf("'", i + 1);
        const end = e === -1 ? n : e;
        text += code.slice(i + 1, end);
        sq = true;
        i = end + 1;
        continue;
      }
      if (ch === '"') {
        let j = i + 1;
        let s = "";
        while (j < n && code[j] !== '"') {
          if (code[j] === "\\" && j + 1 < n) {
            s += code[j + 1];
            j += 2;
          } else if (code[j] === "$" && code[j + 1] === "(" && code[j + 2] !== "(") {
            const close = matchParen(code, j + 1);
            if (close === -1) {
              s += code[j];
              j++;
            } else {
              parseCommands(code.slice(j + 2, close), base + j + 2, out);
              s += code.slice(j, close + 1);
              subst = true;
              j = close + 1;
            }
          } else {
            s += code[j];
            j++;
          }
        }
        text += s;
        dq = true;
        i = Math.min(j + 1, n);
        continue;
      }
      if (ch === "$" && code[i + 1] === "(" && code[i + 2] !== "(") {
        const close = matchParen(code, i + 1);
        if (close !== -1) {
          parseCommands(code.slice(i + 2, close), base + i + 2, out);
          const s = code.slice(i, close + 1);
          text += s;
          bare += s;
          subst = true;
          i = close + 1;
          continue;
        }
      }
      if (ch === "$" && code[i + 1] === "(" && code[i + 2] === "(") {
        const close = code.indexOf("))", i + 3);
        const end = close === -1 ? n : close + 2;
        const s = code.slice(i, end);
        text += s;
        bare += s;
        i = end;
        continue;
      }
      if (ch === "$" && code[i + 1] === "{") {
        const close = code.indexOf("}", i + 2);
        const end = close === -1 ? n : close + 1;
        const s = code.slice(i, end);
        text += s;
        bare += s;
        i = end;
        continue;
      }
      if (ch === "`") {
        const e = code.indexOf("`", i + 1);
        const end = e === -1 ? n : e;
        parseCommands(code.slice(i + 1, end), base + i + 1, out);
        const s = code.slice(i, end + 1);
        text += s;
        bare += s;
        subst = true;
        i = end + 1;
        continue;
      }
      text += ch;
      bare += ch;
      i++;
    }
    if (i === wStart) {
      i++;
      continue;
    }
    cur.words.push({ text, raw: code.slice(wStart, i), start: base + wStart, sq, dq, bare, subst });
  }
  endCmd(null, n);
  return out;
}
function matchParen(code, open) {
  let depth = 0;
  for (let i = open; i < code.length; i++) {
    const c = code[i];
    if (c === "\\") {
      i++;
      continue;
    }
    if (c === "'") {
      const e = code.indexOf("'", i + 1);
      if (e === -1) return -1;
      i = e;
      continue;
    }
    if (c === '"') {
      let j = i + 1;
      while (j < code.length && code[j] !== '"') j += code[j] === "\\" ? 2 : 1;
      i = j;
      continue;
    }
    if (c === "(") depth++;
    else if (c === ")") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}
var KEYWORDS = /* @__PURE__ */ new Set(["if", "then", "elif", "else", "fi", "while", "until", "do", "done", "for", "case", "esac", "!", "{", "}", "time", "function", "select", "in"]);
var WRAPPERS = /* @__PURE__ */ new Set(["exec", "command", "builtin", "nohup", "sudo", "doas", "env", "nice", "ionice", "stdbuf", "setsid"]);
var ASSIGN = /^[A-Za-z_][A-Za-z0-9_]*\+?=/;
function resolveCommand(cmd) {
  const words = cmd.words;
  const assigns = [];
  const wrappers = [];
  let i = 0;
  while (i < words.length) {
    const w = words[i];
    if (!w.sq && !w.dq && ASSIGN.test(w.bare)) {
      assigns.push(w);
      i++;
      continue;
    }
    if (!w.sq && !w.dq && KEYWORDS.has(w.text)) {
      if (w.text === "for" || w.text === "case" || w.text === "select" || w.text === "function") return null;
      i++;
      continue;
    }
    if (!w.sq && !w.dq && WRAPPERS.has(w.text)) {
      wrappers.push(w.text);
      i++;
      while (i < words.length && (/^-/.test(words[i].text) || w.text === "env" && ASSIGN.test(words[i].bare))) {
        const flag = words[i].text;
        i++;
        if (w.text === "sudo" && /^-[ugCDhpRrTt]$/.test(flag)) i++;
      }
      continue;
    }
    break;
  }
  if (i >= words.length) return assigns.length ? { name: "", word: assigns[0], args: [], assigns, wrappers } : null;
  const word = words[i];
  if (/^\[\[?$/.test(word.text) && !word.sq && !word.dq) return { name: word.text, word, args: words.slice(i + 1), assigns, wrappers };
  let name = word.text;
  if (!name.startsWith(".") && !name.startsWith("$") && name.includes("/")) name = name.slice(name.lastIndexOf("/") + 1);
  return { name, word, args: words.slice(i + 1), assigns, wrappers };
}
function nestedCommands(resolved) {
  const out = [];
  if (!resolved) return out;
  const { name, args } = resolved;
  const pseudo = (words) => {
    if (words.length) out.push({ start: words[0].start, end: words[words.length - 1].start, words, op: null, nextOp: null });
  };
  if (name === "xargs") {
    let i = 0;
    while (i < args.length && args[i].text.startsWith("-")) {
      const f = args[i].text;
      i++;
      if (/^-(I|n|P|d|L|s|E|a)$/.test(f)) i++;
    }
    pseudo(args.slice(i));
  } else if (name === "find") {
    for (let i = 0; i < args.length; i++) {
      if (/^-(exec|execdir|ok|okdir)$/.test(args[i].text)) {
        let j = i + 1;
        while (j < args.length && args[j].text !== ";" && args[j].text !== "+" && args[j].raw !== "\\;") j++;
        pseudo(args.slice(i + 1, j));
        i = j;
      }
    }
  } else if (name === "timeout" || name === "watch") {
    let i = 0;
    while (i < args.length && args[i].text.startsWith("-")) i++;
    if (name === "timeout") i++;
    pseudo(args.slice(i));
  } else if ((name === "sh" || name === "bash" || name === "zsh" || name === "dash") && args.length) {
    const ci = args.findIndex((a) => /^-[a-z]*c$/.test(a.text));
    if (ci !== -1 && args[ci + 1] && (args[ci + 1].sq || args[ci + 1].dq)) {
      for (const c of parseCommands(args[ci + 1].text, args[ci + 1].start + 1)) out.push(c);
    }
  }
  return out;
}
function allCommands(code, base = 0) {
  const result = [];
  const queue = parseCommands(code, base);
  while (queue.length) {
    const cmd = queue.shift();
    const r = resolveCommand(cmd);
    if (!r) continue;
    result.push({ cmd, ...r });
    for (const nested of nestedCommands(r)) queue.push(nested);
  }
  return result;
}
function blankQuoted(code, { double = true } = {}) {
  const out = code.split("");
  const n = code.length;
  const stack = [];
  let i = 0;
  while (i < n) {
    const c = code[i];
    const top = stack.length ? stack[stack.length - 1] : null;
    if (top === "dq") {
      if (c === "\\") {
        if (double) {
          out[i] = " ";
          if (i + 1 < n && code[i + 1] !== "\n") out[i + 1] = " ";
        }
        i += 2;
      } else if (c === '"') {
        stack.pop();
        i++;
      } else if (c === "$" && code[i + 1] === "(" && code[i + 2] !== "(") {
        stack.push(0);
        i += 2;
      } else {
        if (double && c !== "\n" && c !== "$" && c !== "{" && c !== "}") out[i] = " ";
        i++;
      }
      continue;
    }
    if (c === "\\") {
      i += 2;
    } else if (c === "'") {
      const e = code.indexOf("'", i + 1);
      const end = e === -1 ? n : e;
      for (let k = i + 1; k < end; k++) if (out[k] !== "\n") out[k] = " ";
      i = end + 1;
    } else if (c === '"') {
      stack.push("dq");
      i++;
    } else if (c === "$" && code[i + 1] === "(" && code[i + 2] !== "(") {
      stack.push(0);
      i += 2;
    } else if (c === "(" && typeof top === "number") {
      stack[stack.length - 1]++;
      i++;
    } else if (c === ")" && typeof top === "number") {
      if (top === 0) stack.pop();
      else stack[stack.length - 1]--;
      i++;
    } else i++;
  }
  return out.join("");
}

// src/core/yaml.js
function parseYaml(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const anchors = /* @__PURE__ */ new Map();
  let pos = 0;
  const indentOf2 = (line) => {
    let i = 0;
    while (i < line.length && line[i] === " ") i++;
    return i;
  };
  const isBlank = (line) => {
    const t = line.trim();
    return t === "" || t[0] === "#" || t === "---" || t === "..." || /^%[A-Z]/.test(t);
  };
  const skipBlank = () => {
    while (pos < lines.length && isBlank(lines[pos])) pos++;
  };
  function parseNode(minIndent) {
    skipBlank();
    if (pos >= lines.length) return null;
    const line = lines[pos];
    const ind = indentOf2(line);
    if (ind < minIndent) return null;
    const content = line.slice(ind);
    if (content === "-" || content.startsWith("- ")) return parseSeq(ind);
    if (findKeySplit(content) !== -1) return parseMap(ind);
    const lineNo = pos + 1;
    pos++;
    return parseValue(stripComment(content).trim(), ind - 1, lineNo);
  }
  function parseMap(indent) {
    const node = { t: "map", line: pos + 1, entries: [] };
    while (true) {
      skipBlank();
      if (pos >= lines.length) break;
      const line = lines[pos];
      if (indentOf2(line) !== indent) break;
      const content = line.slice(indent);
      if (content === "-" || content.startsWith("- ")) break;
      const ks = findKeySplit(content);
      if (ks === -1) break;
      const key = unquote(content.slice(0, ks).trim());
      const rest = stripComment(content.slice(ks + 1)).trim();
      const lineNo = pos + 1;
      pos++;
      node.entries.push({ key, line: lineNo, value: parseValue(rest, indent, lineNo) });
    }
    return node;
  }
  function parseSeq(indent) {
    const node = { t: "seq", line: pos + 1, items: [] };
    while (true) {
      skipBlank();
      if (pos >= lines.length) break;
      const line = lines[pos];
      if (indentOf2(line) !== indent) break;
      const content = line.slice(indent);
      if (!(content === "-" || content.startsWith("- "))) break;
      const after = content.slice(1);
      const rest = after.trimStart();
      const itemIndent = indent + 1 + (after.length - rest.length);
      const restNoComment = stripComment(rest).trim();
      if (restNoComment === "") {
        pos++;
        node.items.push(parseNode(indent + 1));
      } else if (rest === "-" || rest.startsWith("- ")) {
        lines[pos] = " ".repeat(itemIndent) + rest;
        node.items.push(parseSeq(itemIndent));
      } else if (!/^[[{|>&*!]/.test(rest) && findKeySplit(rest) !== -1) {
        lines[pos] = " ".repeat(itemIndent) + rest;
        node.items.push(parseMap(itemIndent));
      } else {
        const lineNo = pos + 1;
        pos++;
        node.items.push(parseValue(restNoComment, indent, lineNo));
      }
    }
    return node;
  }
  function parseValue(rest, parentIndent, lineNo) {
    let m = /^&([^\s,\]}]+)\s*/.exec(rest);
    if (m) {
      const v = parseValue(rest.slice(m[0].length), parentIndent, lineNo);
      anchors.set(m[1], v);
      return v;
    }
    m = /^\*([^\s,\]}]+)\s*$/.exec(rest);
    if (m) return anchors.get(m[1]) ?? null;
    m = /^!{1,2}[\w./<>:-]*\s+/.exec(rest);
    if (m) rest = rest.slice(m[0].length);
    if (rest === "") {
      skipBlank();
      if (pos >= lines.length) return scalar(null, lineNo);
      const next = lines[pos];
      const ind = indentOf2(next);
      if (ind > parentIndent) return parseNode(parentIndent + 1);
      const c = next.slice(ind);
      if (ind === parentIndent && (c === "-" || c.startsWith("- "))) return parseSeq(ind);
      return scalar(null, lineNo);
    }
    if (rest[0] === "|" || rest[0] === ">") {
      const hm = /^([|>])([+-]?)(\d?)([+-]?)\s*$/.exec(rest);
      if (hm) return parseBlockScalar(hm[1], hm[2] || hm[4], hm[3] ? Number(hm[3]) : 0, parentIndent, lineNo);
    }
    if (rest[0] === "[" || rest[0] === "{") {
      let buf2 = rest;
      while (!flowBalanced(buf2) && pos < lines.length) {
        buf2 += " " + stripComment(lines[pos]).trim();
        pos++;
      }
      const fp = { s: buf2, i: 0 };
      const node = parseFlow(fp, lineNo);
      return node;
    }
    if (rest[0] === '"' || rest[0] === "'") {
      let buf2 = rest;
      let guard = 0;
      while (closingQuote(buf2) === -1 && pos < lines.length && guard++ < 200) {
        buf2 += " " + lines[pos].trim();
        pos++;
      }
      const end = closingQuote(buf2);
      if (end !== -1) {
        const node = scalar(unquote(buf2.slice(0, end + 1)), lineNo);
        node.quoted = true;
        return node;
      }
      return scalar(buf2, lineNo);
    }
    let buf = rest;
    while (pos < lines.length) {
      const next = lines[pos];
      if (next.trim() === "") {
        let look = pos;
        while (look < lines.length && lines[look].trim() === "") look++;
        if (look < lines.length && indentOf2(lines[look]) > parentIndent && !isBlank(lines[look]) && parentIndent >= 0) {
          pos = look;
          continue;
        }
        break;
      }
      if (indentOf2(next) <= parentIndent || parentIndent < 0) break;
      if (next.trim()[0] === "#") {
        pos++;
        continue;
      }
      buf += " " + stripComment(next).trim();
      pos++;
    }
    return scalar(typed(buf), lineNo);
  }
  function parseBlockScalar(style, chomp, explicit, parentIndent, lineNo) {
    const body = [];
    const bodyLine = pos + 1;
    let blockIndent = explicit ? parentIndent + explicit : -1;
    while (pos < lines.length) {
      const line = lines[pos];
      if (line.trim() === "") {
        body.push("");
        pos++;
        continue;
      }
      const ind = indentOf2(line);
      if (blockIndent === -1) {
        if (ind <= parentIndent) break;
        blockIndent = ind;
      }
      if (ind < blockIndent) break;
      body.push(line.slice(blockIndent));
      pos++;
    }
    let trailing = 0;
    while (body.length && body[body.length - 1] === "") {
      body.pop();
      trailing++;
    }
    pos -= trailing;
    let v;
    if (style === "|") v = body.join("\n");
    else {
      v = "";
      for (let i = 0; i < body.length; i++) {
        const cur = body[i];
        if (i === 0) v = cur;
        else if (cur === "") v += "\n";
        else if (body[i - 1] === "" || /^\s/.test(cur) || /^\s/.test(body[i - 1])) v += (body[i - 1] === "" ? "" : "\n") + cur;
        else v += " " + cur;
      }
    }
    if (chomp !== "-" && body.length) v += "\n";
    if (chomp === "+") v += "\n".repeat(trailing);
    const node = scalar(v, lineNo);
    node.block = true;
    node.bodyLine = bodyLine;
    node.literal = style === "|";
    return node;
  }
  function parseFlow(fp, lineNo) {
    skipWs(fp);
    const c = fp.s[fp.i];
    if (c === "[") {
      fp.i++;
      const node = { t: "seq", line: lineNo, items: [] };
      while (fp.i < fp.s.length) {
        skipWs(fp);
        if (fp.s[fp.i] === "]") {
          fp.i++;
          break;
        }
        node.items.push(parseFlow(fp, lineNo));
        skipWs(fp);
        if (fp.s[fp.i] === ",") fp.i++;
        else if (fp.s[fp.i] === "]") {
          fp.i++;
          break;
        } else if (fp.i >= fp.s.length) break;
      }
      return node;
    }
    if (c === "{") {
      fp.i++;
      const node = { t: "map", line: lineNo, entries: [] };
      while (fp.i < fp.s.length) {
        skipWs(fp);
        if (fp.s[fp.i] === "}") {
          fp.i++;
          break;
        }
        const key = flowScalar(fp, true);
        skipWs(fp);
        let value = scalar(null, lineNo);
        if (fp.s[fp.i] === ":") {
          fp.i++;
          value = parseFlow(fp, lineNo);
        }
        node.entries.push({ key: String(key.v), line: lineNo, value });
        skipWs(fp);
        if (fp.s[fp.i] === ",") fp.i++;
        else if (fp.s[fp.i] === "}") {
          fp.i++;
          break;
        } else if (fp.i >= fp.s.length) break;
      }
      return node;
    }
    if (c === "*") {
      const m = /^\*([^\s,\]}]+)/.exec(fp.s.slice(fp.i));
      if (m) {
        fp.i += m[0].length;
        return anchors.get(m[1]) ?? scalar(null, lineNo);
      }
    }
    const s = flowScalar(fp, false);
    s.line = lineNo;
    return s;
  }
  function flowScalar(fp, isKey) {
    skipWs(fp);
    const c = fp.s[fp.i];
    if (c === '"' || c === "'") {
      const rest = fp.s.slice(fp.i);
      const end = closingQuote(rest);
      if (end !== -1) {
        fp.i += end + 1;
        const node = scalar(unquote(rest.slice(0, end + 1)), 0);
        node.quoted = true;
        return node;
      }
    }
    let j = fp.i;
    let depth = 0;
    while (j < fp.s.length) {
      const ch = fp.s[j];
      if (ch === "$" && fp.s[j + 1] === "{" && fp.s[j + 2] === "{") {
        const e = fp.s.indexOf("}}", j);
        j = e === -1 ? fp.s.length : e + 2;
        continue;
      }
      if (ch === "{" || ch === "[") depth++;
      if ((ch === "}" || ch === "]") && depth > 0) {
        depth--;
        j++;
        continue;
      }
      if (depth === 0 && (ch === "," || ch === "]" || ch === "}")) break;
      if (depth === 0 && isKey && ch === ":" && (fp.s[j + 1] === " " || j + 1 >= fp.s.length)) break;
      j++;
    }
    const raw = fp.s.slice(fp.i, j).trim();
    fp.i = j;
    return scalar(typed(raw), 0);
  }
  skipBlank();
  let root = null;
  try {
    root = parseNode(0);
  } catch {
    root = null;
  }
  return root;
}
function scalar(v, line) {
  return { t: "scalar", line, v };
}
function skipWs(fp) {
  while (fp.i < fp.s.length && /\s/.test(fp.s[fp.i])) fp.i++;
}
function typed(s) {
  if (s === "" || s === "~" || s === "null" || s === "Null" || s === "NULL") return null;
  if (s === "true" || s === "True" || s === "TRUE") return true;
  if (s === "false" || s === "False" || s === "FALSE") return false;
  if (/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/.test(s)) return Number(s);
  if (/^0x[0-9a-fA-F]+$/.test(s)) return parseInt(s.slice(2), 16);
  if (/^0o[0-7]+$/.test(s)) return parseInt(s.slice(2), 8);
  if (/^[-+]?\.(?:inf|Inf|INF)$/.test(s)) return s[0] === "-" ? -Infinity : Infinity;
  if (/^\.(?:nan|NaN|NAN)$/.test(s)) return NaN;
  return s;
}
function flowBalanced(s) {
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"' || c === "'") {
      const e = closingQuote(s.slice(i));
      if (e === -1) return false;
      i += e;
    } else if (c === "[" || c === "{") depth++;
    else if (c === "]" || c === "}") depth--;
  }
  return depth <= 0;
}
function closingQuote(s) {
  const q = s[0];
  for (let i = 1; i < s.length; i++) {
    if (q === '"' && s[i] === "\\") {
      i++;
      continue;
    }
    if (s[i] === q) {
      if (q === "'" && s[i + 1] === "'") {
        i++;
        continue;
      }
      return i;
    }
  }
  return -1;
}
var DQ_ESCAPES = { 0: "\0", a: "\x07", b: "\b", t: "	", n: "\n", v: "\v", f: "\f", r: "\r", e: "\x1B", N: "", _: " ", L: "\u2028", P: "\u2029" };
function unquote(s) {
  if (s.length >= 2 && s[0] === '"' && s[s.length - 1] === '"') {
    return s.slice(1, -1).replace(/\\(x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|[\s\S])/g, (whole, c) => {
      if (c.length > 1) {
        const code = parseInt(c.slice(1), 16);
        return code <= 1114111 ? String.fromCodePoint(code) : whole;
      }
      return DQ_ESCAPES[c] ?? c;
    });
  }
  if (s.length >= 2 && s[0] === "'" && s[s.length - 1] === "'") return s.slice(1, -1).replace(/''/g, "'");
  return s;
}
function findKeySplit(content) {
  let i = 0;
  const c0 = content[0];
  if (c0 === '"' || c0 === "'") {
    const e = closingQuote(content);
    if (e === -1) return -1;
    i = e + 1;
    while (content[i] === " ") i++;
    return content[i] === ":" && (i + 1 >= content.length || content[i + 1] === " ") ? i : -1;
  }
  if (c0 === "[" || c0 === "{" || c0 === "|" || c0 === ">" || c0 === "#" || c0 === "&" || c0 === "*" || c0 === "!" || c0 === "%" || c0 === "@" || c0 === "`") {
    if (c0 !== "&" && c0 !== "*" && c0 !== "!") return -1;
  }
  for (; i < content.length; i++) {
    const c = content[i];
    if (c === "#" && i > 0 && content[i - 1] === " ") return -1;
    if (c === ":" && (i + 1 >= content.length || content[i + 1] === " ")) return i;
    if (c === "$" && content[i + 1] === "{" && content[i + 2] === "{") {
      const e = content.indexOf("}}", i);
      if (e === -1) return -1;
      i = e + 1;
    }
  }
  return -1;
}
function stripComment(s) {
  let inS = false;
  let inD = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inD) {
      if (c === "\\") i++;
      else if (c === '"') inD = false;
    } else if (inS) {
      if (c === "'") inS = false;
    } else if (c === '"' && (i === 0 || /[\s[{,:]/.test(s[i - 1]))) inD = true;
    else if (c === "'" && (i === 0 || /[\s[{,:]/.test(s[i - 1]))) inS = true;
    else if (c === "#" && (i === 0 || s[i - 1] === " " || s[i - 1] === "	")) return s.slice(0, i);
  }
  return s;
}
function toJS(node) {
  if (!node) return null;
  if (node.t === "scalar") return node.v;
  if (node.t === "seq") return node.items.map(toJS);
  const out = {};
  for (const e of node.entries) {
    if (e.key === "<<") {
      const merged = toJS(e.value);
      for (const part of Array.isArray(merged) ? merged : [merged]) {
        if (part && typeof part === "object") {
          for (const k of Object.keys(part)) if (!(k in out)) out[k] = part[k];
        }
      }
    } else out[e.key] = toJS(e.value);
  }
  return out;
}
function yget(node, ...keys) {
  let cur = node;
  for (const k of keys) {
    if (!cur || cur.t !== "map") return null;
    const e = cur.entries.find((x) => x.key === k);
    if (!e) return null;
    cur = e.value;
  }
  return cur;
}
function yentries(node) {
  return node && node.t === "map" ? node.entries : [];
}
function yitems(node) {
  return node && node.t === "seq" ? node.items.filter(Boolean) : [];
}

// src/core/lex-js.js
var REGEX_AFTER_CHAR = /* @__PURE__ */ new Set(["(", ",", "=", ":", "[", "!", "&", "|", "?", "{", "}", ";", "+", "-", "*", "%", "<", ">", "~", "^"]);
var REGEX_AFTER_WORD = /* @__PURE__ */ new Set(["return", "typeof", "instanceof", "in", "of", "new", "delete", "void", "throw", "case", "do", "else", "yield", "await"]);
function isIdent(c) {
  return c >= "a" && c <= "z" || c >= "A" && c <= "Z" || c >= "0" && c <= "9" || c === "_" || c === "$";
}
function maskJs(src) {
  const n = src.length;
  const code = src.split("");
  const bare = src.split("");
  const comments = [];
  const blank = (arr, a, b) => {
    for (let k = a; k < b; k++) if (arr[k] !== "\n" && arr[k] !== "\r") arr[k] = " ";
  };
  let i = 0;
  let lastSig = "";
  let lastWord = "";
  const tpl = [];
  if (src.startsWith("#!")) {
    const e = src.indexOf("\n");
    const end = e === -1 ? n : e;
    comments.push({ start: 0, end, text: src.slice(0, end) });
    blank(code, 0, end);
    blank(bare, 0, end);
    i = end;
  }
  const readTemplate = (start) => {
    let j = start;
    while (j < n) {
      const c = src[j];
      if (c === "\\") {
        j += 2;
        continue;
      }
      if (c === "`") {
        blank(bare, start, j);
        return { end: j + 1, expr: false };
      }
      if (c === "$" && src[j + 1] === "{") {
        blank(bare, start, j);
        return { end: j + 2, expr: true };
      }
      j++;
    }
    blank(bare, start, n);
    return { end: n, expr: false };
  };
  while (i < n) {
    const c = src[i];
    const d = src[i + 1];
    if (c === "/" && d === "/") {
      let e = src.indexOf("\n", i);
      if (e === -1) e = n;
      comments.push({ start: i, end: e, text: src.slice(i, e) });
      blank(code, i, e);
      blank(bare, i, e);
      i = e;
      continue;
    }
    if (c === "/" && d === "*") {
      let e = src.indexOf("*/", i + 2);
      e = e === -1 ? n : e + 2;
      comments.push({ start: i, end: e, text: src.slice(i, e) });
      blank(code, i, e);
      blank(bare, i, e);
      i = e;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n) {
        const ch = src[j];
        if (ch === "\\") {
          j += 2;
          continue;
        }
        if (ch === c || ch === "\n") break;
        j++;
      }
      blank(bare, i + 1, Math.min(j, n));
      i = Math.min(j + 1, n);
      lastSig = '"';
      lastWord = "";
      continue;
    }
    if (c === "`") {
      const r = readTemplate(i + 1);
      i = r.end;
      if (r.expr) tpl.push(0);
      lastSig = r.expr ? "{" : '"';
      lastWord = "";
      continue;
    }
    if (tpl.length) {
      if (c === "{") tpl[tpl.length - 1]++;
      else if (c === "}") {
        if (tpl[tpl.length - 1] === 0) {
          tpl.pop();
          const r = readTemplate(i + 1);
          i = r.end;
          if (r.expr) tpl.push(0);
          lastSig = r.expr ? "{" : '"';
          lastWord = "";
          continue;
        }
        tpl[tpl.length - 1]--;
      }
    }
    if (c === "/") {
      const regexOk = lastSig === "" || REGEX_AFTER_CHAR.has(lastSig) || lastWord && REGEX_AFTER_WORD.has(lastWord);
      if (regexOk) {
        let j = i + 1;
        let inClass = false;
        let ok = false;
        while (j < n) {
          const ch = src[j];
          if (ch === "\\") {
            j += 2;
            continue;
          }
          if (ch === "\n") break;
          if (ch === "[") inClass = true;
          else if (ch === "]") inClass = false;
          else if (ch === "/" && !inClass) {
            ok = true;
            break;
          }
          j++;
        }
        if (ok) {
          j++;
          while (j < n && isIdent(src[j])) j++;
          i = j;
          lastSig = '"';
          lastWord = "";
          continue;
        }
      }
    }
    if (isIdent(c)) {
      let j = i + 1;
      while (j < n && isIdent(src[j])) j++;
      lastWord = src.slice(i, j);
      lastSig = "a";
      i = j;
      continue;
    }
    if (c !== " " && c !== "	" && c !== "\n" && c !== "\r") {
      lastSig = c;
      lastWord = "";
    }
    i++;
  }
  return { code: code.join(""), bare: bare.join(""), comments };
}

// src/core/lex-py.js
function maskPy(src) {
  const n = src.length;
  const out = src.split("");
  const comments = [];
  const blank = (a, b) => {
    for (let k = a; k < b; k++) if (out[k] !== "\n" && out[k] !== "\r") out[k] = " ";
  };
  let i = 0;
  while (i < n) {
    const c = src[i];
    if (c === "#") {
      let e = src.indexOf("\n", i);
      if (e === -1) e = n;
      comments.push({ start: i, end: e, text: src.slice(i, e) });
      blank(i, e);
      i = e;
      continue;
    }
    if (c === '"' || c === "'") {
      if (src[i + 1] === c && src[i + 2] === c) {
        let e = i + 3;
        while (e < n) {
          if (src[e] === "\\") {
            e += 2;
            continue;
          }
          if (src[e] === c && src[e + 1] === c && src[e + 2] === c) break;
          e++;
        }
        blank(i + 3, Math.min(e, n));
        i = Math.min(e + 3, n);
        continue;
      }
      let j = i + 1;
      while (j < n) {
        const ch = src[j];
        if (ch === "\\") {
          j += 2;
          continue;
        }
        if (ch === c || ch === "\n") break;
        j++;
      }
      i = Math.min(j + 1, n);
      continue;
    }
    i++;
  }
  return { code: out.join(""), comments };
}
function indentAt(text, lineStart) {
  let w = 0;
  for (let i = lineStart; i < text.length; i++) {
    const c = text[i];
    if (c === " ") w++;
    else if (c === "	") w += 8 - w % 8;
    else break;
  }
  return w;
}

// src/core/model.js
var JS_EXT = /\.(?:[cm]?js|jsx|[cm]?ts|tsx)$/i;
var PY_EXT = /\.pyw?$/i;
var SH_EXT = /\.(?:sh|bash|zsh|ksh|dash|command)$/i;
var DEFAULT_MAX_BYTES = 15e5;
var BIG_OK = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml)$/;
var Repo = class {
  /**
   * @param {{files:{path:string,size?:number,mode?:string|null,symlink?:boolean}[],
   *          read:(path:string)=>Promise<string|null>|string|null,
   *          info?:object}} input
   */
  constructor({ files, read, info = {} }) {
    this.files = files.map((f) => ({ size: 0, mode: null, symlink: false, ...f }));
    this._read = read;
    this.info = { source: "memory", identities: [], partial: false, hasModes: this.files.some((f) => f.mode), ...info };
    this.byPath = new Map(this.files.map((f) => [f.path, f]));
    this.lower = /* @__PURE__ */ new Map();
    this.dirs = /* @__PURE__ */ new Set([""]);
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
    this.lowerDirs = /* @__PURE__ */ new Map();
    for (const d of this.dirs) {
      const key = d.toLowerCase();
      if (!this.lowerDirs.has(key)) this.lowerDirs.set(key, []);
      this.lowerDirs.get(key).push(d);
    }
    this._text = /* @__PURE__ */ new Map();
    this._masked = /* @__PURE__ */ new Map();
    this._json = /* @__PURE__ */ new Map();
    this.unread = 0;
  }
  has(path4) {
    return this.byPath.has(path4);
  }
  hasDir(path4) {
    return this.dirs.has(path4);
  }
  /** Files worth opening for content rules (skips vendored and generated code). */
  sources(test) {
    return this.files.filter((f) => !f.symlink && !isVendorPath(f.path) && test(f.path, f));
  }
  /** File text, or null when missing, binary or too large. Cached. */
  async text(path4, { max = DEFAULT_MAX_BYTES } = {}) {
    if (this._text.has(path4)) return this._text.get(path4);
    const f = this.byPath.get(path4);
    let value = null;
    if (f && !f.symlink && (f.size <= max || BIG_OK.test(path4))) {
      try {
        const t = await this._read(path4);
        if (typeof t === "string" && !looksBinary(t)) value = t;
        else if (t == null) this.unread++;
      } catch {
        this.unread++;
      }
    }
    this._text.set(path4, value);
    return value;
  }
  async json(path4) {
    if (this._json.has(path4)) return this._json.get(path4);
    const t = await this.text(path4);
    let value = null;
    if (t != null) {
      try {
        value = JSON.parse(t.replace(/^\uFEFF/, ""));
      } catch {
        value = null;
      }
    }
    this._json.set(path4, value);
    return value;
  }
  /**
   * Text plus a comment-free copy and a line index.
   * @param {'js'|'py'|'sh'|'plain'} kind
   */
  async source(path4, kind) {
    const key = kind + ":" + path4;
    if (this._masked.has(key)) return this._masked.get(key);
    const text = await this.text(path4);
    let value = null;
    if (text != null) {
      let masked;
      if (kind === "js") masked = maskJs(text);
      else if (kind === "py") masked = maskPy(text);
      else if (kind === "sh") masked = maskSh(text);
      else masked = { code: text, comments: [] };
      value = { text, code: masked.code, bare: masked.bare ?? masked.code, comments: masked.comments, idx: lineIndex(text) };
    }
    this._masked.set(key, value);
    return value;
  }
  /** package.json files that belong to the project itself. */
  packageJsonPaths() {
    return this.files.filter((f) => posix.basename(f.path) === "package.json" && !isVendorPath(f.path)).map((f) => f.path);
  }
  /** First line of a file if it is a `#!` line, else null. */
  async shebang(path4) {
    const t = await this.text(path4);
    if (!t || !t.startsWith("#!")) return null;
    const e = t.indexOf("\n");
    return (e === -1 ? t : t.slice(0, e)).replace(/\r$/, "");
  }
};
async function shellKind(repo, file) {
  const she = await repo.shebang(file.path);
  if (she) {
    const m = /^#!\s*(?:\/usr\/bin\/env\s+(?:-\S+\s+)*)?(?:\S*\/)?(bash|sh|dash|zsh|ksh|ash)\b/.exec(she);
    if (m) return m[1];
    return null;
  }
  if (/\.(bash)$/i.test(file.path)) return "bash";
  if (/\.(zsh)$/i.test(file.path)) return "zsh";
  if (/\.(sh|command)$/i.test(file.path)) return "sh-unknown";
  return null;
}
async function declaredTargets(repo) {
  const notes = [];
  let targets = null;
  const pkg = repo.has("package.json") ? await repo.json("package.json") : null;
  if (pkg && Array.isArray(pkg.os) && pkg.os.length) {
    const map = { win32: "windows", darwin: "macos", linux: "linux" };
    const allow = pkg.os.filter((o) => typeof o === "string" && !o.startsWith("!")).map((o) => map[o]).filter(Boolean);
    const deny = pkg.os.filter((o) => typeof o === "string" && o.startsWith("!")).map((o) => map[o.slice(1)]).filter(Boolean);
    const t = (allow.length ? allow : ALL_OS).filter((o) => !deny.includes(o));
    if (t.length && t.length < ALL_OS.length) {
      targets = t;
      notes.push(`package.json "os" limits this project to ${t.join(", ")}`);
    }
  }
  if (!targets) {
    for (const p of ["pyproject.toml", "setup.cfg", "setup.py"]) {
      if (!repo.has(p)) continue;
      const t = await repo.text(p);
      if (!t) continue;
      const cls = [...t.matchAll(/Operating System :: ([^"'\n]+)/g)].map((m) => m[1].trim());
      if (!cls.length) continue;
      if (cls.some((c) => /OS Independent/i.test(c))) break;
      const set = /* @__PURE__ */ new Set();
      for (const c of cls) {
        if (/Microsoft|Windows/i.test(c)) set.add("windows");
        if (/MacOS|Mac OS/i.test(c)) set.add("macos");
        if (/Linux/i.test(c)) set.add("linux");
        if (/^POSIX$|^Unix$|POSIX :: Other|POSIX :: BSD/i.test(c)) {
          set.add("macos");
          set.add("linux");
        }
      }
      if (set.size && set.size < ALL_OS.length) {
        targets = ALL_OS.filter((o) => set.has(o));
        notes.push(`${p} classifiers limit this project to ${targets.join(", ")}`);
      }
      break;
    }
  }
  return { targets: targets ?? [...ALL_OS], notes };
}

// src/core/gha.js
var UNKNOWN = /* @__PURE__ */ Symbol("unknown");
var RUNNER_OS = { windows: "Windows", macos: "macOS", linux: "Linux" };
function osOfLabel(label) {
  const s = String(label);
  if (/windows/i.test(s)) return WINDOWS;
  if (/macos|mac-os|\bmac\b|darwin|\bosx\b/i.test(s)) return MACOS;
  if (/ubuntu|linux|debian|fedora|alpine|centos|\barch\b|buildjet|depot|blacksmith|namespace-profile|warp-|ubicloud/i.test(s)) return LINUX;
  return null;
}
function tokenize(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === "'") {
      let j = i + 1;
      let s = "";
      while (j < src.length) {
        if (src[j] === "'") {
          if (src[j + 1] === "'") {
            s += "'";
            j += 2;
            continue;
          }
          break;
        }
        s += src[j++];
      }
      out.push({ t: "str", v: s });
      i = j + 1;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (["==", "!=", "&&", "||", "<=", ">="].includes(two)) {
      out.push({ t: "op", v: two });
      i += 2;
      continue;
    }
    if ("()!,<>[].".includes(c)) {
      out.push({ t: "op", v: c });
      i++;
      continue;
    }
    let m = /^-?\d+(?:\.\d+)?/.exec(src.slice(i));
    if (m) {
      out.push({ t: "num", v: Number(m[0]) });
      i += m[0].length;
      continue;
    }
    m = /^[A-Za-z_][\w-]*/.exec(src.slice(i));
    if (m) {
      out.push({ t: "id", v: m[0] });
      i += m[0].length;
      continue;
    }
    throw new Error("unexpected character " + c);
  }
  return out;
}
function truthy(v) {
  if (v === UNKNOWN) return UNKNOWN;
  return !(v === false || v === null || v === void 0 || v === 0 || v === "" || typeof v === "number" && Number.isNaN(v));
}
function looseEq(a, b) {
  if (a === UNKNOWN || b === UNKNOWN) return UNKNOWN;
  if (typeof a === "string" && typeof b === "string") return a.toLowerCase() === b.toLowerCase();
  if (a == null && b == null) return true;
  if (typeof a === "object" || typeof b === "object") return a === b;
  const num = (v) => v === null || v === void 0 ? 0 : v === true ? 1 : v === false ? 0 : v === "" ? 0 : Number(v);
  if (typeof a !== typeof b) return num(a) === num(b);
  return a === b;
}
function evaluate(expr, scope = {}) {
  let src = String(expr).trim();
  const wrapped = /^\$\{\{([\s\S]*)\}\}$/.exec(src);
  if (wrapped) src = wrapped[1];
  let tokens;
  try {
    tokens = tokenize(src);
  } catch {
    return UNKNOWN;
  }
  let pos = 0;
  const peek = () => tokens[pos];
  const isOp = (v) => peek() && peek().t === "op" && peek().v === v;
  const eat = (v) => {
    if (!isOp(v)) throw new Error("expected " + v);
    pos++;
  };
  function parseOr() {
    let left = parseAnd();
    while (isOp("||")) {
      pos++;
      const right = parseAnd();
      const lt = truthy(left);
      if (lt === true) continue;
      if (lt === false) left = right;
      else left = truthy(right) === true ? right : UNKNOWN;
    }
    return left;
  }
  function parseAnd() {
    let left = parseEq();
    while (isOp("&&")) {
      pos++;
      const right = parseEq();
      const lt = truthy(left);
      if (lt === false) continue;
      if (lt === true) left = right;
      else left = truthy(right) === false ? right : UNKNOWN;
    }
    return left;
  }
  function parseEq() {
    let left = parseUnary();
    while (peek() && peek().t === "op" && ["==", "!=", "<", ">", "<=", ">="].includes(peek().v)) {
      const op = tokens[pos++].v;
      const right = parseUnary();
      if (op === "==") left = looseEq(left, right);
      else if (op === "!=") {
        const e = looseEq(left, right);
        left = e === UNKNOWN ? UNKNOWN : !e;
      } else if (left === UNKNOWN || right === UNKNOWN) left = UNKNOWN;
      else {
        const a = Number(left);
        const b = Number(right);
        left = op === "<" ? a < b : op === ">" ? a > b : op === "<=" ? a <= b : a >= b;
      }
    }
    return left;
  }
  function parseUnary() {
    if (isOp("!")) {
      pos++;
      const v = truthy(parseUnary());
      return v === UNKNOWN ? UNKNOWN : !v;
    }
    return parsePrimary();
  }
  function parsePrimary() {
    const t = tokens[pos++];
    if (!t) throw new Error("unexpected end");
    if (t.t === "str" || t.t === "num") return t.v;
    if (t.t === "op" && t.v === "(") {
      const v = parseOr();
      eat(")");
      return v;
    }
    if (t.t !== "id") throw new Error("unexpected token");
    if (t.v === "true") return true;
    if (t.v === "false") return false;
    if (t.v === "null") return null;
    if (isOp("(")) {
      pos++;
      const args = [];
      while (!isOp(")")) {
        args.push(parseOr());
        if (isOp(",")) pos++;
        else if (!isOp(")")) throw new Error("bad call");
      }
      pos++;
      return call(t.v.toLowerCase(), args);
    }
    let value = t.v === "matrix" ? scope.matrix ?? UNKNOWN : t.v === "runner" ? { os: scope.runnerOs ? RUNNER_OS[scope.runnerOs] : UNKNOWN } : UNKNOWN;
    let first = true;
    while (isOp(".") || isOp("[")) {
      let key;
      if (isOp(".")) {
        pos++;
        const k = tokens[pos++];
        if (!k || k.t !== "id" && k.t !== "op") throw new Error("bad property");
        key = k.v;
        if (key === "*") {
          value = UNKNOWN;
          continue;
        }
      } else {
        pos++;
        const k = parseOr();
        eat("]");
        key = k;
      }
      if (value === UNKNOWN || key === UNKNOWN) value = UNKNOWN;
      else if (value && typeof value === "object") {
        const has = Object.prototype.hasOwnProperty.call(value, key);
        value = has ? value[key] : t.v === "matrix" ? null : UNKNOWN;
      } else value = first && t.v !== "matrix" ? UNKNOWN : null;
      first = false;
    }
    return value;
  }
  function call(name, args) {
    const str = (v) => v === null || v === void 0 ? "" : String(v);
    if (name === "always") return true;
    if (name === "success") return true;
    if (name === "failure" || name === "cancelled") return UNKNOWN;
    if (args.includes(UNKNOWN)) return UNKNOWN;
    if (name === "contains") {
      if (Array.isArray(args[0])) return args[0].some((x) => looseEq(x, args[1]) === true);
      return str(args[0]).toLowerCase().includes(str(args[1]).toLowerCase());
    }
    if (name === "startswith") return str(args[0]).toLowerCase().startsWith(str(args[1]).toLowerCase());
    if (name === "endswith") return str(args[0]).toLowerCase().endsWith(str(args[1]).toLowerCase());
    if (name === "format") return str(args[0]).replace(/\{(\d+)\}/g, (_, n) => str(args[Number(n) + 1]));
    return UNKNOWN;
  }
  try {
    const v = parseOr();
    if (pos !== tokens.length) return UNKNOWN;
    return v;
  } catch {
    return UNKNOWN;
  }
}
function evalCondition(expr, scope) {
  if (expr == null || expr === "") return true;
  return truthy(evaluate(expr, scope));
}
function interpolate(text, scope) {
  let unknown = false;
  const out = String(text).replace(/\$\{\{([\s\S]*?)\}\}/g, (_, e) => {
    const v = evaluate(e, scope);
    if (v === UNKNOWN) {
      unknown = true;
      return "";
    }
    return v === null || v === void 0 ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  });
  return unknown ? UNKNOWN : out;
}
function sameValue(a, b) {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}
function expandMatrix(matrix) {
  if (matrix == null) return [{}];
  if (typeof matrix !== "object" || Array.isArray(matrix)) return null;
  const keys = Object.keys(matrix).filter((k) => k !== "include" && k !== "exclude");
  for (const k of keys) {
    if (!Array.isArray(matrix[k])) {
      if (typeof matrix[k] === "string" && matrix[k].includes("${{")) return null;
      matrix = { ...matrix, [k]: [matrix[k]] };
    }
  }
  if (typeof matrix.include === "string" && matrix.include.includes("${{") || typeof matrix.exclude === "string" && matrix.exclude.includes("${{")) return null;
  let combos = keys.length ? [{}] : [];
  for (const k of keys) combos = combos.flatMap((c) => matrix[k].map((v) => ({ ...c, [k]: v })));
  for (const ex of Array.isArray(matrix.exclude) ? matrix.exclude : []) {
    if (!ex || typeof ex !== "object") continue;
    combos = combos.filter((c) => !Object.keys(ex).every((k) => sameValue(c[k], ex[k])));
  }
  const added = [];
  for (const inc of Array.isArray(matrix.include) ? matrix.include : []) {
    if (!inc || typeof inc !== "object") continue;
    const original = Object.keys(inc).filter((k) => keys.includes(k));
    let matched = false;
    for (const c of combos) {
      if (original.every((k) => sameValue(c[k], inc[k]))) {
        for (const k of Object.keys(inc)) if (!keys.includes(k)) c[k] = inc[k];
        matched = true;
      }
    }
    if (!matched) added.push({ ...inc });
  }
  combos = combos.concat(added);
  return combos.length ? combos : [{}];
}
function runnerOs(runsOn, combo) {
  const labels = [];
  const walk = (v) => {
    if (v == null) return;
    if (Array.isArray(v)) v.forEach(walk);
    else if (typeof v === "object") walk(v.labels ?? v.group ?? Object.values(v));
    else labels.push(String(v));
  };
  walk(runsOn);
  let found = null;
  for (const raw of labels) {
    let label = raw;
    if (raw.includes("${{")) {
      const whole = /^\s*\$\{\{([\s\S]*)\}\}\s*$/.exec(raw);
      const v = whole ? evaluate(whole[1], { matrix: combo }) : interpolate(raw, { matrix: combo });
      if (v === UNKNOWN || v == null) continue;
      if (Array.isArray(v) || typeof v === "object") {
        const inner = runnerOs(v, combo);
        if (inner) found = found || inner;
        continue;
      }
      label = String(v);
    }
    const os2 = osOfLabel(label);
    if (os2) found = found || os2;
  }
  return found;
}

// src/core/contexts.js
var MAKEFILE = /(^|\/)(GNUmakefile|[Mm]akefile|[^/]+\.mk)$/;
var DOCKERFILE = /(^|\/)((?:[\w.-]+\.)?[Dd]ockerfile(?:\.[\w.-]+)?|Containerfile)$/;
var WORKFLOW = /^\.github\/workflows\/[^/]+\.ya?ml$/;
var CI_DIR = /^(?:\.github|\.circleci|\.gitlab|\.buildkite|\.ci|ci|\.azure-pipelines|\.devcontainer)\//;
async function collectContexts(repo) {
  if (repo._contexts) return repo._contexts;
  const out = { npm: [], make: [], workflow: [], docker: [], script: [], makefiles: [], dockerfiles: [], workflows: [], packages: [] };
  for (const path4 of repo.packageJsonPaths()) {
    if (isFixturePath(path4)) continue;
    const pkg = await repo.json(path4);
    if (!pkg || typeof pkg !== "object") continue;
    const text = await repo.text(path4);
    const idx = lineIndex(text);
    const dir = posix.dirname(path4);
    const pm = await packageManager(repo, dir, pkg);
    out.packages.push({ path: path4, dir, pkg, pm });
    const scripts = pkg.scripts && typeof pkg.scripts === "object" ? pkg.scripts : {};
    for (const [name, value] of Object.entries(scripts)) {
      if (typeof value !== "string" || !value.trim()) continue;
      const line = findJsonKeyLine(text, idx, "scripts", name);
      out.npm.push({ kind: "npm", file: path4, line, code: value, lineOf: () => line, dialect: "sh", runsOn: [WINDOWS, MACOS, LINUX], cwd: dir, name, meta: { pkg, pm } });
    }
  }
  for (const f of repo.sources((p) => MAKEFILE.test(p))) {
    const text = await repo.text(f.path);
    if (text == null) continue;
    const mk = parseMakefile(text);
    out.makefiles.push({ file: f.path, text, ...mk });
    for (const r of mk.recipes) {
      out.make.push({ kind: "make", file: f.path, line: r.line, code: r.code, lineOf: (o) => r.line + countNewlines(r.code, o), dialect: mk.shell, runsOn: [MACOS, LINUX], cwd: posix.dirname(f.path), name: r.target });
    }
  }
  for (const f of repo.files.filter((x) => WORKFLOW.test(x.path))) {
    const text = await repo.text(f.path);
    if (text == null) continue;
    const wf = parseWorkflow(text);
    if (!wf) continue;
    out.workflows.push({ file: f.path, text, ...wf });
    for (const step of wf.steps) {
      if (step.run == null) continue;
      out.workflow.push({
        kind: "workflow",
        file: f.path,
        line: step.runLine,
        code: step.run,
        lineOf: (o) => step.runLine + (step.literal ? countNewlines(step.run, o) : 0),
        dialect: step.shellName,
        runsOn: step.os,
        cwd: step.workdir && !step.workdir.includes("${{") ? posix.normalize(step.workdir) : "",
        name: step.name || step.jobId,
        meta: step
      });
    }
  }
  for (const f of repo.sources((p) => DOCKERFILE.test(p))) {
    const text = await repo.text(f.path);
    if (text == null) continue;
    const df = parseDockerfile(text);
    out.dockerfiles.push({ file: f.path, text, ...df });
    for (const stage of df.stages) {
      for (const ins of stage.instructions) {
        if (ins.op === "RUN" && !ins.exec) {
          out.docker.push({ kind: "docker", file: f.path, line: ins.line, code: ins.shellCode, lineOf: (o) => ins.line + countNewlines(ins.shellCode, o), dialect: stage.shell, runsOn: [LINUX], cwd: "", meta: { stage } });
        }
      }
    }
  }
  const tested = /* @__PURE__ */ new Set();
  for (const wf of out.workflows) for (const job of wf.jobs) for (const os2 of job.os) tested.add(os2);
  const callers = [...out.npm, ...out.make, ...out.workflow];
  const scriptFiles = repo.sources((p, f) => !isFixturePath(p) && (SH_EXT.test(p) || !posix.basename(p).includes(".") && f.size > 2 && f.size < 4e5 || /^\.husky\/[^/._][^/]*$/.test(p)));
  for (const f of scriptFiles) {
    const kind = await shellKind(repo, f);
    if (!kind) continue;
    const src = await repo.source(f.path, "sh");
    if (!src) continue;
    const dialect = kind === "bash" ? "bash" : kind === "zsh" ? "zsh" : kind === "sh-unknown" ? "unknown" : "sh";
    const she = await repo.shebang(f.path);
    const base = posix.basename(f.path);
    const refRe = new RegExp(`(?:^|[\\s/"'=(])` + base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + `(?:$|[\\s"'),;&|])`);
    const definiteOn = /* @__PURE__ */ new Set();
    for (const c of callers) {
      if (!c.code.includes(base) || !refRe.test(c.code)) continue;
      for (const os2 of c.runsOn) definiteOn.add(os2);
    }
    let runsOn = [MACOS, LINUX];
    if (CI_DIR.test(f.path)) {
      const ci = [...definiteOn.size ? definiteOn : tested.size ? tested : /* @__PURE__ */ new Set([LINUX])].filter((os2) => os2 !== WINDOWS);
      runsOn = ci;
    }
    out.script.push({ kind: "script", file: f.path, line: 1, code: src.code, lineOf: (o) => src.idx.pos(o).line, dialect, runsOn, cwd: posix.dirname(f.path), meta: { shebang: she, text: src.text, definiteOn, test: isTestPath(f.path) } });
  }
  repo._contexts = out;
  return out;
}
function countNewlines(s, upTo) {
  let n = 0;
  const end = Math.min(upTo, s.length);
  for (let i = 0; i < end; i++) if (s.charCodeAt(i) === 10) n++;
  return n;
}
function findJsonKeyLine(text, idx, section, key) {
  const sec = new RegExp('"' + escapeForRe(section) + '"\\s*:\\s*\\{').exec(text);
  const from = sec ? sec.index : 0;
  const re = new RegExp('"' + escapeForRe(key) + '"\\s*:', "g");
  re.lastIndex = from;
  const m = re.exec(text);
  return m ? idx.pos(m.index).line : sec ? idx.pos(sec.index).line : 1;
}
function escapeForRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
async function packageManager(repo, dir, pkg) {
  const up = [];
  let d = dir;
  while (true) {
    up.push(d);
    if (!d) break;
    d = posix.dirname(d);
  }
  const at = (name) => up.map((x) => x ? x + "/" + name : name).find((p) => repo.has(p));
  const field = typeof pkg.packageManager === "string" ? pkg.packageManager : "";
  let rootField = field;
  if (!rootField && repo.has("package.json") && dir) {
    const rootPkg = await repo.json("package.json");
    if (rootPkg && typeof rootPkg.packageManager === "string") rootField = rootPkg.packageManager;
  }
  const npmrc = at(".npmrc");
  const npmrcText = npmrc ? await repo.text(npmrc) || "" : "";
  const scriptShell = /^[^\S\r\n]*script-shell\s*=\s*(.+)$/m.exec(npmrcText);
  if (scriptShell) return { name: "npm", shell: "custom", detail: scriptShell[1].trim().replace(/^["']|["']$/g, "") };
  if (/^bun@/.test(rootField) || !rootField && (at("bun.lock") || at("bun.lockb")) && !at("package-lock.json") && !at("pnpm-lock.yaml") && !at("yarn.lock")) {
    return { name: "bun", shell: "bun" };
  }
  if (/^pnpm@/.test(rootField) || !rootField && at("pnpm-lock.yaml")) {
    let emu = /^[^\S\r\n]*shell-emulator\s*=\s*true\s*$/m.test(npmrcText);
    const ws = at("pnpm-workspace.yaml");
    if (!emu && ws) emu = /^[^\S\r\n]*shellEmulator\s*:\s*true\s*$/m.test(await repo.text(ws) || "");
    return { name: "pnpm", shell: emu ? "yarn" : "cmd" };
  }
  const yarnMajor = /^yarn@(\d+)/.exec(rootField);
  if (yarnMajor) return { name: "yarn", shell: Number(yarnMajor[1]) >= 2 ? "yarn" : "cmd" };
  if (!rootField && at("yarn.lock")) {
    if (at(".yarnrc.yml")) return { name: "yarn", shell: "yarn" };
    const lock = await repo.text(at("yarn.lock")) || "";
    return { name: "yarn", shell: /^__metadata:/m.test(lock.slice(0, 400)) ? "yarn" : "cmd" };
  }
  return { name: "npm", shell: "cmd" };
}
function parseMakefile(text) {
  const lines = text.split(/\r?\n/);
  const recipes = [];
  let shell = "sh";
  let inRule = false;
  let target = "";
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const sm = /^\s*(?:override\s+)?SHELL\s*[:?]?=\s*(\S+)/.exec(line);
    if (sm) shell = /bash/.test(sm[1]) ? "bash" : /zsh/.test(sm[1]) ? "zsh" : "sh";
    if (line.startsWith("	") && inRule) {
      const startLine = i + 1;
      let code = line.slice(1);
      while (/\\$/.test(lines[i]) && i + 1 < lines.length) {
        i++;
        code += "\n" + lines[i].replace(/^\t/, "");
      }
      code = code.replace(/^[@+-]+/, "");
      code = code.replace(/\$\$/g, "").replace(/\$\((?:[^()]|\([^()]*\))*\)/g, (m) => " ".repeat(0) + "MKVAR" + "_".repeat(Math.max(0, m.length - 5))).replace(/\$\{[^}]*\}/g, (m) => "MKVAR" + "_".repeat(Math.max(0, m.length - 5))).replace(/\$[@<^*?+|%]/g, "MK").replace(/\$[A-Za-z_]/g, "MK").replace(/\u0001/g, "$");
      if (code.trim() && !code.trim().startsWith("#")) recipes.push({ line: startLine, code, target });
      continue;
    }
    if (/^[^\s#][^=]*:(?!=)/.test(line) && !/^\s*(?:ifeq|ifneq|ifdef|ifndef|else|endif|include|-include|define|endef|export|unexport|vpath)\b/.test(line)) {
      inRule = true;
      target = line.slice(0, line.indexOf(":")).trim();
      const semi = /:[^;=]*;(.*)$/.exec(line);
      if (semi && semi[1].trim()) recipes.push({ line: i + 1, code: semi[1].replace(/\$\$/g, "$"), target });
      continue;
    }
    if (line.trim() === "" || line.trim().startsWith("#")) continue;
    if (!line.startsWith("	")) inRule = false;
  }
  return { recipes, shell, lines };
}
function parseDockerfile(text) {
  const raw = text.split(/\r?\n/);
  const stages = [];
  let stage = null;
  let escape = "\\";
  const em = /^#\s*escape\s*=\s*(\S)/im.exec(raw.slice(0, 5).join("\n"));
  if (em) escape = em[1];
  for (let i = 0; i < raw.length; i++) {
    let line = raw[i];
    if (/^\s*(#|$)/.test(line)) continue;
    const startLine = i + 1;
    const hd = /^\s*(RUN|COPY)\b[^\n]*<<-?\s*["']?(\w+)["']?/i.exec(line);
    let body = null;
    if (hd && /^\s*RUN/i.test(line)) {
      const tag = hd[2];
      const lines = [];
      i++;
      while (i < raw.length && raw[i].trim() !== tag) lines.push(raw[i++]);
      body = lines.join("\n");
    } else {
      while (line.trimEnd().endsWith(escape) && i + 1 < raw.length) {
        line = line.trimEnd().slice(0, -1);
        i++;
        while (i < raw.length && /^\s*#/.test(raw[i])) i++;
        if (i < raw.length) line += "\n" + raw[i];
      }
    }
    const m = /^\s*(\w+)\s*([\s\S]*)$/.exec(line);
    if (!m) continue;
    const op = m[1].toUpperCase();
    let args = m[2];
    if (op === "FROM") {
      const fm = /^(?:--\S+\s+)*(\S+)(?:\s+[Aa][Ss]\s+(\S+))?/.exec(args.trim());
      const image = fm ? fm[1] : "";
      const baseStage = stages.find((s) => s.name && s.name === image);
      stage = { from: image, line: startLine, name: fm && fm[2] ? fm[2] : null, instructions: [], shell: baseStage ? baseStage.shell : "sh", base: baseStage ? baseStage.base : image, parent: baseStage || null };
      stages.push(stage);
      continue;
    }
    if (!stage) {
      stage = { from: "", line: startLine, name: null, instructions: [], shell: "sh", base: "", parent: null };
      stages.push(stage);
    }
    const ins = { op, args, line: startLine, exec: false, shellCode: null, list: null };
    if (op === "RUN" || op === "CMD" || op === "ENTRYPOINT" || op === "SHELL") {
      const stripped = args.replace(/^(?:--\w+(?:=\S+)?\s+)+/, "");
      if (/^\s*\[/.test(stripped)) {
        try {
          ins.list = JSON.parse(stripped.trim());
          ins.exec = true;
        } catch {
          ins.list = null;
        }
      }
      if (!ins.exec) ins.shellCode = body != null ? body : stripped;
      if (op === "SHELL" && ins.list && ins.list.length) stage.shell = /bash/.test(ins.list[0]) ? "bash" : /pwsh|powershell/.test(ins.list[0]) ? "pwsh" : "sh";
    }
    stage.instructions.push(ins);
  }
  return { stages };
}
function parseWorkflow(text) {
  const root = parseYaml(text);
  if (!root || root.t !== "map") return null;
  const wfShell = scalarOf(yget(root, "defaults", "run", "shell"));
  const steps = [];
  const jobs = [];
  for (const j of yentries(yget(root, "jobs"))) {
    const job = j.value;
    if (!job || job.t !== "map") continue;
    const combos = expandMatrix(toJS(yget(job, "strategy", "matrix")));
    const runsOn = toJS(yget(job, "runs-on"));
    const jobShell = scalarOf(yget(job, "defaults", "run", "shell"));
    const jobIf = scalarOf(yget(job, "if"));
    const container = !!yget(job, "container");
    let slots = (combos || [void 0]).map((combo) => ({ combo, os: runnerOs(runsOn, combo) }));
    slots = slots.filter((s) => evalCondition(jobIf, { matrix: s.combo, runnerOs: s.os }) !== false);
    const jobOs = uniq2(slots.map((s) => s.os).filter(Boolean));
    jobs.push({ id: j.key, line: j.line, os: jobOs, unknown: slots.some((s) => !s.os) && !jobOs.length, uses: scalarOf(yget(job, "uses")), container });
    yitems(yget(job, "steps")).forEach((step, index) => {
      if (!step || step.t !== "map") return;
      const runNode = yget(step, "run");
      const ifText = scalarOf(yget(step, "if"));
      const explicit = scalarOf(yget(step, "shell")) || jobShell || wfShell || null;
      const live = slots.filter((s) => evalCondition(ifText, { matrix: s.combo, runnerOs: s.os }) !== false);
      let os2 = uniq2(live.map((s) => s.os).filter(Boolean));
      if (container) os2 = live.length ? [LINUX] : [];
      const shellName = explicit ? /^bash\b/.test(explicit) ? "bash" : /^sh\b/.test(explicit) ? "sh" : /pwsh|powershell/.test(explicit) ? "pwsh" : /^cmd/.test(explicit) ? "cmd" : "unknown" : "bash";
      steps.push({
        jobId: j.key,
        index,
        name: scalarOf(yget(step, "name")),
        uses: scalarOf(yget(step, "uses")),
        run: runNode && runNode.t === "scalar" && typeof runNode.v === "string" ? runNode.v : null,
        runLine: runNode ? runNode.block ? runNode.bodyLine : runNode.line : step.line,
        literal: !!(runNode && runNode.block && runNode.literal),
        explicitShell: explicit,
        shellName,
        if: ifText,
        workdir: scalarOf(yget(step, "working-directory")) || "",
        os: os2,
        osUnknown: !os2.length && live.some((s) => !s.os),
        line: step.line
      });
    });
  }
  return { root, jobs, steps, wfShell };
}
function uniq2(a) {
  return [...new Set(a)];
}
function scalarOf(node) {
  return node && node.t === "scalar" && node.v != null ? String(node.v) : null;
}

// src/core/rules/git.js
var rules2 = [
  defineRule({
    id: "git/crlf-script",
    title: "Script is committed with Windows line endings",
    breaks: [MACOS, LINUX],
    patterns: [/env: [\u2018'"]?[\w.-]+\\r[\u2019'"]?: No such file or directory/, /\/bin\/(?:ba)?sh\^M: bad interpreter/, /\$'\\r': command not found/],
    summary: 'A script with CRLF line endings fails on Unix: the kernel looks for an interpreter literally named "bash\\r" or "node\\r".',
    symptoms: ["bad interpreter: No such file or directory", "/bin/bash^M", "$'\\r': command not found", "env: 'node\\r': No such file or directory", "env: python3\\r: No such file or directory", "exec /entrypoint.sh: no such file or directory", "syntax error near unexpected token `$'\\r''", "syntax error: unexpected end of file"],
    fix: "Convert the file to LF and pin it in .gitattributes: `*.sh text eol=lf`. `womm --fix` writes the .gitattributes lines.",
    refs: ["https://git-scm.com/docs/gitattributes#_eol", "https://docs.github.com/en/get-started/git-basics/configuring-git-to-handle-line-endings"]
  }),
  defineRule({
    id: "git/eol-unpinned",
    title: "Line endings of scripts depend on each contributor's git settings",
    breaks: [WINDOWS],
    severity: "warn",
    summary: "Git for Windows converts text files to CRLF on checkout by default. Without a .gitattributes rule, a Windows contributor gets CRLF shell scripts, which then fail inside Docker, WSL and Git Bash.",
    symptoms: ["$'\\r': command not found", "bad interpreter: No such file or directory", "exec /entrypoint.sh: no such file or directory", "exec format error"],
    fix: "Add a .gitattributes with `* text=auto eol=lf` (and `*.bat text eol=crlf`). `womm --fix` writes it.",
    refs: ["https://git-scm.com/docs/gitattributes#_eol", "https://docs.github.com/en/get-started/git-basics/configuring-git-to-handle-line-endings"]
  }),
  defineRule({
    id: "git/batch-lf",
    title: "Batch file is committed with Unix line endings",
    breaks: [WINDOWS],
    severity: "warn",
    summary: "cmd.exe scans for labels in 512 byte chunks and can miss a label in a .bat or .cmd file that uses LF endings, so GOTO and CALL :label fail at random.",
    symptoms: ["The system cannot find the batch label specified"],
    fix: "Convert the file to CRLF and pin it in .gitattributes: `*.bat text eol=crlf` and `*.cmd text eol=crlf`.",
    refs: ["https://www.dostips.com/forum/viewtopic.php?t=8988", "https://git-scm.com/docs/gitattributes#_eol"]
  }),
  defineRule({
    id: "git/exec-bit",
    title: "Script is run directly but is not marked executable in git",
    breaks: [MACOS, LINUX],
    summary: "Windows has no executable bit, so a script added from Windows is stored as mode 644. Running it as ./script.sh then fails everywhere else.",
    symptoms: ["Permission denied", "permission denied: ./", 'exec: "./entrypoint.sh": permission denied', "hook was ignored because it's not set as executable", "./gradlew: Permission denied"],
    fix: "Run `git update-index --chmod=+x <file>` and commit, or call it through its interpreter (`sh ./script.sh`).",
    refs: ["https://git-scm.com/docs/git-update-index#Documentation/git-update-index.txt---chmod-x"]
  })
];
function parseGitattributes(text) {
  const out = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const parts = line.split(/\s+/);
    const pattern = parts[0];
    if (pattern.startsWith("[attr]")) continue;
    const attrs = {};
    for (const a of parts.slice(1)) {
      if (a === "binary") attrs.text = false;
      else if (a === "text") attrs.text = true;
      else if (a === "-text") attrs.text = false;
      else if (a === "!text") attrs.text = void 0;
      else if (a === "text=auto") attrs.text = "auto";
      else if (a.startsWith("eol=")) attrs.eol = a.slice(4);
      else if (a === "-eol" || a === "!eol") attrs.eol = void 0;
    }
    let re;
    try {
      re = globToRegExp(pattern.replace(/\[([a-zA-Z])([a-zA-Z])\]/g, (_, a) => a));
    } catch {
      continue;
    }
    out.push({ pattern, re, attrs });
  }
  return out;
}
function attrsFor(rulesList, path4) {
  const res = {};
  for (const r of rulesList) if (r.re.test(path4) || r.re.test(path4.toLowerCase())) Object.assign(res, r.attrs);
  return res;
}
function pinnedLf(attrs) {
  return attrs.eol === "lf" || attrs.text === false;
}
async function run2(ctx) {
  const { repo } = ctx;
  const ctxs = await collectContexts(repo);
  const ga = repo.has(".gitattributes") ? parseGitattributes(await repo.text(".gitattributes") || "") : null;
  const shebangFiles = [];
  const candidates = repo.sources((p, f) => !isFixturePath(p) && (SH_EXT.test(p) || /\.(py|rb|pl|js|mjs|cjs|ts|php)$/i.test(p) || !posix.basename(p).includes(".") && f.size > 2 && f.size < 4e5 || /^\.husky\/[^/._]/.test(p)));
  for (const f of candidates) {
    const isShellExt = SH_EXT.test(f.path);
    const text = await repo.text(f.path);
    if (text == null) continue;
    const hasShebang = text.startsWith("#!");
    if (!hasShebang && !isShellExt) continue;
    shebangFiles.push(f.path);
    const firstNl = text.indexOf("\n");
    const firstLineCrlf = firstNl > 0 && text[firstNl - 1] === "\r";
    if (firstLineCrlf || isShellExt && text.includes("\r\n")) {
      const what = hasShebang ? `its first line is "${text.slice(0, Math.min(firstNl - 1, 40))}\\r"` : "every line ends in \\r";
      ctx.report({
        rule: "git/crlf-script",
        file: f.path,
        line: 1,
        message: `"${posix.basename(f.path)}" is committed with CRLF line endings, so ${what}. On Linux and macOS it fails with "bad interpreter" or "$'\\r': command not found".`
      });
    }
  }
  const shellish = shebangFiles.filter((p) => SH_EXT.test(p) || !/\.(py|rb|pl|js|mjs|cjs|ts|php)$/i.test(p));
  const unpinned = ga ? shellish.filter((p) => !pinnedLf(attrsFor(ga, p))) : shellish;
  if (unpinned.length) {
    const dockerised = repo.files.some((f) => /(^|\/)([^/]*Dockerfile[^/]*|Containerfile|(?:docker-)?compose[^/]*\.ya?ml|devcontainer\.json)$/i.test(f.path) && !isVendorPath(f.path) && !isFixturePath(f.path));
    ctx.report({
      rule: "git/eol-unpinned",
      severity: dockerised ? "warn" : "info",
      file: ".gitattributes",
      message: ga ? `.gitattributes does not pin ${plural(unpinned.length, "shell script")} to LF (${unpinned.slice(0, 3).join(", ")}${unpinned.length > 3 ? ", ..." : ""}). A default Git for Windows install checks them out with CRLF, and they then fail in Docker, WSL and Git Bash.` : `There is no .gitattributes, and the repo has ${plural(unpinned.length, "shell script")} (${unpinned.slice(0, 3).join(", ")}${unpinned.length > 3 ? ", ..." : ""}). A default Git for Windows install checks them out with CRLF, and they then fail in Docker, WSL and Git Bash.`,
      related: unpinned.slice(0, 8),
      data: { hasFile: !!ga }
    });
  }
  for (const f of repo.sources((p) => /\.(bat|cmd)$/i.test(p) && !isFixturePath(p))) {
    const text = await repo.text(f.path);
    if (!text || !text.includes("\n") || text.includes("\r\n")) continue;
    if (!/^[^\S\r\n]*:[A-Za-z_]/m.test(text) || !/\b(goto|call)\b/i.test(text)) continue;
    ctx.report({ rule: "git/batch-lf", file: f.path, line: 1, message: `"${posix.basename(f.path)}" uses labels with GOTO or CALL but is committed with LF line endings. cmd.exe can fail to find the label.` });
  }
  if (!repo.info.hasModes) return;
  const reported = /* @__PURE__ */ new Set();
  const check = async (target, from, line, how) => {
    const f = repo.byPath.get(target);
    if (!f || f.symlink || f.mode !== "100644" || reported.has(target) || isVendorPath(target)) return;
    const she = await repo.shebang(target);
    if (!she) return;
    reported.add(target);
    ctx.report({
      rule: "git/exec-bit",
      file: from,
      line,
      message: `${how} runs "${target}" directly, but git stores it as mode 644 (not executable). On Linux and macOS that is "Permission denied".`,
      related: [target],
      fix: `git update-index --chmod=+x ${target}`,
      data: { path: target }
    });
  };
  const shellCtxs = [...ctxs.npm, ...ctxs.make, ...ctxs.workflow, ...ctxs.script];
  for (const c of shellCtxs) {
    if (c.dialect === "pwsh" || c.dialect === "cmd") continue;
    for (const { word, cmd } of allCommands(c.code)) {
      const t = word.text;
      if (!/^\.{1,2}\//.test(t) || /[$*?`]/.test(t)) continue;
      if (new RegExp("chmod\\s[^\\n;&|]*" + posix.basename(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(c.code)) continue;
      const bases = c.kind === "workflow" ? [c.cwd, ""] : c.kind === "script" ? [c.cwd, ""] : [c.cwd];
      for (const base of bases) {
        const target = posix.join(base, t);
        if (target.startsWith("..")) continue;
        if (repo.has(target)) {
          const label = c.kind === "npm" ? `The npm script "${c.name}"` : c.kind === "make" ? `The Makefile target "${c.name}"` : c.kind === "workflow" ? `The workflow step "${c.name ?? ""}"`.replace(' ""', "") : `"${posix.basename(c.file)}"`;
          await check(target, c.file, c.lineOf(cmd.start), label);
          break;
        }
      }
    }
  }
  for (const f of repo.files) {
    if (!/^(?:[^/]+\/)*\.husky\/[^/._][^/]*$/.test(f.path) || f.mode !== "100644" || reported.has(f.path)) continue;
    const t = await repo.text(f.path);
    if (!t || !/husky\.sh/.test(t)) continue;
    reported.add(f.path);
    ctx.report({
      rule: "git/exec-bit",
      file: f.path,
      line: 1,
      message: `The git hook "${f.path}" is stored as mode 644 (not executable). On Linux and macOS git skips it with "hook was ignored because it's not set as executable".`,
      fix: `git update-index --chmod=+x ${f.path}`,
      data: { path: f.path }
    });
  }
  for (const df of ctxs.dockerfiles) {
    const mentionsChmod = (name) => new RegExp("chmod[^\\n]*" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(df.text) || /COPY\s+--chmod/i.test(df.text);
    for (const stage of df.stages) {
      for (const ins of stage.instructions) {
        if (ins.op !== "ENTRYPOINT" && ins.op !== "CMD" || !ins.exec || !ins.list || typeof ins.list[0] !== "string") continue;
        const base = posix.basename(ins.list[0]);
        if (!/\.(sh|bash|py)$/.test(base) || mentionsChmod(base)) continue;
        const matches = repo.files.filter((f) => posix.basename(f.path) === base && !isVendorPath(f.path));
        if (matches.length !== 1) continue;
        await check(matches[0].path, df.file, ins.line, `The Dockerfile ${ins.op}`);
      }
    }
  }
}
var GITATTRIBUTES_BLOCK = [
  "# Line endings: keep text files LF in the repo and on every machine,",
  "# so shell scripts work when a Windows checkout is used in Docker, WSL or Git Bash.",
  "* text=auto eol=lf",
  "*.bat text eol=crlf",
  "*.cmd text eol=crlf",
  ""
].join("\n");

// src/core/rules/npm-scripts.js
var npm_scripts_exports = {};
__export(npm_scripts_exports, {
  LINUX: () => LINUX,
  MACOS: () => MACOS,
  rules: () => rules3,
  run: () => run3
});
var NPM_DOCS = "https://docs.npmjs.com/cli/v11/using-npm/config#script-shell";
var CMD_DOCS = "https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/cmd#remarks";
var rules3 = [
  defineRule({
    id: "npm/unix-shell-script",
    title: "npm script is a Unix shell program",
    breaks: [WINDOWS],
    summary: "The script uses shell loops, tests or several Unix-only features at once. On Windows npm runs scripts with cmd.exe, which cannot run any of it.",
    symptoms: ["was unexpected at this time.", "'for' is not recognized as an internal or external command", "The syntax of the command is incorrect."],
    fix: 'Move it into a Node script (scripts/name.mjs) and call that: "name": "node scripts/name.mjs".',
    refs: [NPM_DOCS, CMD_DOCS]
  }),
  defineRule({
    id: "npm/posix-command",
    title: "npm script uses a Unix command",
    breaks: [WINDOWS],
    summary: "On Windows npm runs scripts with cmd.exe, which has no rm, cp, mv, cat, grep, export, sh and friends.",
    patterns: [/'(?:rm|cp|mv|cat|ls|grep|sed|awk|touch|chmod|which|export|source|sh|bash|sleep|kill|true|false|make|clear|open|sudo|tee|xargs|wc|head|tail|pwd)' is not recognized as an internal or external command/],
    symptoms: ["'rm' is not recognized as an internal or external command", "'cp' is not recognized as an internal or external command", "'export' is not recognized as an internal or external command", "'sh' is not recognized as an internal or external command", "'true' is not recognized as an internal or external command", "'make' is not recognized as an internal or external command", "A subdirectory or file -p already exists"],
    fix: "Use a cross-platform package (rimraf, shx, cpy-cli, mkdirp) or move the step into a small Node script.",
    refs: [NPM_DOCS, "https://github.com/shelljs/shx"]
  }),
  defineRule({
    id: "npm/inline-env",
    title: "npm script sets an environment variable Unix-style",
    breaks: [WINDOWS],
    summary: "`NAME=value command` is shell syntax. cmd.exe reads NAME=value as the name of a program.",
    patterns: [/'[A-Z][A-Z0-9_]*' is not recognized as an internal or external command/],
    symptoms: ["'NODE_ENV' is not recognized as an internal or external command", "'PORT' is not recognized as an internal or external command", "'CI' is not recognized as an internal or external command", "'DEBUG' is not recognized as an internal or external command"],
    fix: "Prefix the command with cross-env (`cross-env NODE_ENV=production vite build`), or use `node --env-file=.env`.",
    refs: ["https://github.com/kentcdodds/cross-env", NPM_DOCS]
  }),
  defineRule({
    id: "npm/single-quotes",
    title: "npm script quotes an argument with single quotes",
    breaks: [WINDOWS],
    summary: "cmd.exe does not treat ' as a quote. The program receives the quote characters, and spaces inside split the argument.",
    symptoms: [`No files matching the pattern "'`, "No files matching the pattern '", "Unexpected token '", "SyntaxError: Invalid or unexpected token", `Could not resolve entry module "'`],
    fix: 'Use escaped double quotes instead: \\"src/**/*.js\\".',
    refs: [NPM_DOCS, CMD_DOCS]
  }),
  defineRule({
    id: "npm/unquoted-glob",
    title: "npm script leaves a glob for the shell to expand",
    breaks: [WINDOWS, LINUX, MACOS],
    severity: "warn",
    summary: "A Unix shell expands an unquoted * before the program starts, and treats ** as a single level. cmd.exe passes the pattern through untouched. The same script matches different files on different machines.",
    symptoms: ["No files matching the pattern", "Error: No test files found"],
    fix: 'Put the pattern in escaped double quotes so the tool expands it itself on every OS: \\"test/**/*.js\\".',
    refs: ["https://mochajs.org/#the-test-directory", NPM_DOCS]
  }),
  defineRule({
    id: "npm/shell-vars",
    title: "npm script uses $VAR or $(command)",
    breaks: [WINDOWS],
    summary: "cmd.exe expands %VAR%, not $VAR, and has no $(command) substitution. The text reaches the program unexpanded.",
    symptoms: ["$npm_package_version", "$npm_package_name", "$npm_config_", "$INIT_CWD"],
    fix: "Use cross-var, or read process.env inside a Node script.",
    refs: ["https://github.com/elijahmanor/cross-var", NPM_DOCS]
  }),
  defineRule({
    id: "npm/semicolon",
    title: "npm script separates commands with a semicolon",
    breaks: [WINDOWS],
    summary: "cmd.exe does not use ; to separate commands. Everything after it is passed to the first command as an argument.",
    symptoms: [],
    fix: "Use && (stop on failure) or run-s from npm-run-all2.",
    refs: [CMD_DOCS]
  }),
  defineRule({
    id: "npm/background-amp",
    title: "npm script starts a background job with &",
    breaks: [WINDOWS],
    severity: "warn",
    summary: "In a Unix shell `a & b` runs a in the background. In cmd.exe it runs a, waits for it to finish, then runs b. Two watchers chained this way never both start on Windows.",
    symptoms: [],
    fix: "Use concurrently or npm-run-all2 (run-p).",
    refs: ["https://github.com/open-cli-tools/concurrently", CMD_DOCS]
  }),
  defineRule({
    id: "npm/dot-slash-command",
    title: "npm script runs a program as ./path",
    breaks: [WINDOWS],
    summary: "cmd.exe reads ./name as the command '.' followed by a switch, so it never finds the program. It also cannot run a shell script or a file with a #! line.",
    symptoms: ["'.' is not recognized as an internal or external command", "'..' is not recognized as an internal or external command"],
    fix: "Call it through its interpreter (`node scripts/build.js`), or use the bare bin name: npm puts node_modules/.bin on PATH.",
    refs: [NPM_DOCS]
  }),
  defineRule({
    id: "npm/dev-null",
    title: "npm script redirects to /dev/null",
    breaks: [WINDOWS],
    summary: "cmd.exe has no /dev/null. The redirect fails and the command does not run.",
    symptoms: ["The system cannot find the path specified."],
    fix: "Drop the redirect, or silence output inside a Node script.",
    refs: [CMD_DOCS]
  }),
  defineRule({
    id: "npm/script-shell",
    title: "Project forces a script shell",
    breaks: [WINDOWS],
    severity: "warn",
    summary: "script-shell in .npmrc makes every npm script run in that shell. If it points at a Unix path or at bash, Windows users need the same program at the same place.",
    symptoms: ["spawn /bin/bash ENOENT", "spawn bash ENOENT", "spawn sh ENOENT"],
    fix: "Remove script-shell and make the scripts portable, or document that Windows users must run inside WSL or Git Bash.",
    refs: [NPM_DOCS]
  }),
  defineRule({
    id: "npm/bin-shebang",
    title: "bin file has no #! line",
    breaks: [WINDOWS, MACOS, LINUX],
    summary: "npm builds the command launcher from the first line of the bin file. Without `#!/usr/bin/env node`, Unix shells try to run the JavaScript as a shell script and Windows opens it with Windows Script Host.",
    symptoms: ["import: command not found", "syntax error near unexpected token `('", "Microsoft JScript compilation error", "line 1: use strict: command not found", "line 1: const: command not found"],
    fix: "Make `#!/usr/bin/env node` the first line of the file.",
    refs: ["https://docs.npmjs.com/cli/v11/configuring-npm/package-json#bin"]
  })
];
var LIFECYCLE = /^(?:preinstall|install|postinstall|prepare|preprepare|postprepare)$/;
var BIN_FROM_OTHER_PACKAGE = { jq: "node-jq", open: "opener", touch: "touch-cli", zip: "bestzip", unzip: "extract-zip-cli" };
var STRIPS_QUOTES = /* @__PURE__ */ new Set(["concurrently", "npm-run-all", "npm-run-all2", "run-s", "run-p", "wireit"]);
var TAKES_PATTERNS = /* @__PURE__ */ new Set(["concurrently", "npm-run-all", "npm-run-all2", "run-s", "run-p", "wireit", "turbo", "nx", "lerna"]);
var CONTROL_FLOW = /(?:^|[;&|(]\s*)(?:for|while|until)\s[^;]*;\s*do\b|(?:^|[;&|(]\s*)if\s[^;]*;\s*then\b|(?:^|[;&|(]\s*)case\s.+\sesac\b|<<-?\s*['"]?\w|\$\(\(/;
async function run3(ctx) {
  const { repo } = ctx;
  const ctxs = await collectContexts(repo);
  const depNames = /* @__PURE__ */ new Set();
  for (const { pkg } of ctxs.packages) {
    for (const key of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
      if (pkg[key] && typeof pkg[key] === "object") for (const n of Object.keys(pkg[key])) depNames.add(n.replace(/^@[^/]+\//, ""));
    }
    if (pkg.bin && typeof pkg.bin === "object") for (const n of Object.keys(pkg.bin)) depNames.add(n);
    if (typeof pkg.name === "string" && pkg.bin) depNames.add(pkg.name.replace(/^@[^/]+\//, ""));
  }
  const providedByDep = (name) => depNames.has(name) || depNames.has(name + "-cli") || Object.hasOwn(BIN_FROM_OTHER_PACKAGE, name) && depNames.has(BIN_FROM_OTHER_PACKAGE[name]);
  const shellReported = /* @__PURE__ */ new Set();
  for (const p of ctxs.packages) {
    if (p.pm.shell !== "custom" || shellReported.has(p.pm.detail)) continue;
    shellReported.add(p.pm.detail);
    const npmrc = repo.files.find((f) => posix.basename(f.path) === ".npmrc" && !isVendorPath(f.path));
    if (/^(cmd|cmd\.exe|pwsh|powershell)/i.test(p.pm.detail)) continue;
    ctx.report({
      rule: "npm/script-shell",
      file: npmrc ? npmrc.path : p.path,
      message: `.npmrc sets script-shell to "${p.pm.detail}", so every npm script needs that shell. On Windows that means WSL or Git Bash at the same path, or the scripts fail to start.`
    });
  }
  for (const c of ctxs.npm) {
    const shell = c.meta.pm.shell;
    if (shell === "custom") continue;
    const lifecycle = LIFECYCLE.test(c.name);
    const isPublished = c.meta.pkg.private !== true && typeof c.meta.pkg.name === "string";
    const tail = /^(?:preinstall|install|postinstall)$/.test(c.name) && isPublished ? " It runs on every install, including for everyone who installs this package." : lifecycle ? " It runs on every `npm install`." : "";
    const where = shell === "cmd" ? "cmd.exe" : shell === "bun" ? "the Bun shell on Windows" : "Yarn's portable shell on Windows";
    const builtins = shell === "bun" ? BUN_BUILTINS : shell === "yarn" ? YARN_BUILTINS : null;
    const issues = /* @__PURE__ */ new Map();
    const add = (rule, feature, message, extra = {}) => {
      if (!issues.has(rule)) issues.set(rule, { message, extra, feature });
    };
    const missing = [];
    let softTrue = null;
    let commands;
    try {
      commands = parseCommands(c.code);
    } catch {
      continue;
    }
    for (const cmd of commands) {
      const r = resolveCommand(cmd);
      if (!r) continue;
      if (shell === "cmd") {
        if (cmd.nextOp === ";") add("npm/semicolon", '";"', '";" does not separate commands in cmd.exe. The rest of the line becomes arguments of the first command.');
        if (cmd.nextOp === "&") add("npm/background-amp", '"&"', '"&" does not start a background job in cmd.exe. It waits for the first command to exit before starting the next.');
        if (r.assigns.length) {
          const a = r.assigns[0].text;
          const varName = a.slice(0, a.indexOf("="));
          add("npm/inline-env", `${varName}=...`, `"${truncate(a, 40)} ..." sets a variable in Unix shell syntax. cmd.exe answers "'${varName}' is not recognized as an internal or external command".`, { fix: `cross-env ${truncate(a, 40)} ...` });
        }
      }
      for (const w of r.wrappers) {
        if (builtins && builtins.has(w) || providedByDep(w)) continue;
        if (!missing.includes(w)) missing.push(w);
      }
      const name = r.name;
      const firstText = r.word ? r.word.text : "";
      if (name) {
        if (/^\.{1,2}\//.test(firstText)) {
          const isShell = /\.(sh|bash)$/.test(firstText);
          if (shell === "cmd") {
            const bin = /^\.\/node_modules\/\.bin\/([\w.-]+)$/.exec(firstText);
            add(
              "npm/dot-slash-command",
              truncate(firstText, 30),
              isShell ? `"${truncate(firstText, 50)}" is a shell script run as ./path. cmd.exe can do neither: it reads "./" as a command named "." and has no Unix shell.` : `"${truncate(firstText, 50)}" is run as ./path. cmd.exe reads that as a command named "." and reports "'.' is not recognized".`,
              bin ? { fix: `Use the bare name: ${bin[1]}` } : {}
            );
          } else if (isShell && shell === "yarn") {
            add("npm/dot-slash-command", truncate(firstText, 30), `"${truncate(firstText, 50)}" is a shell script. Windows has no Unix shell to run it with.`);
          }
        } else if ((name === "true" || name === "false" || name === ":") && !r.word.sq && !r.word.dq && shell === "cmd") {
          if (cmd.op === "||" || cmd.op === "&&" || cmd.op === ";") softTrue = softTrue || `${cmd.op} ${name}`;
          else if (!missing.includes(name)) missing.push(name);
        } else if (POSIX_ONLY_COMMANDS.has(name) && !(builtins && builtins.has(name)) && !providedByDep(name) && !r.word.sq && !r.word.dq) {
          if (!missing.includes(name)) missing.push(name);
        } else if (shell === "cmd" && name === "mkdir" && r.args.some((a) => /^-[a-z]*p/.test(a.text))) {
          add("npm/posix-command", "mkdir -p", '"mkdir -p" works by accident in cmd.exe: it also creates a folder named "-p", and fails the second time with "A subdirectory or file -p already exists".', { fix: `Use ${POSIX_ALTERNATIVES.mkdir}.` });
        } else if (shell === "cmd" && name === "find" && r.args.some((a) => /^-(name|type|exec|print|delete|maxdepth|iname|path)$/.test(a.text))) {
          add("npm/posix-command", "find", '"find" on Windows is a different program (it searches text inside files) and rejects these options.');
        } else if (shell === "cmd" && name === "set" && r.args.some((a) => /^[-+][eux]/.test(a.text))) {
          add("npm/posix-command", "set -e", '"set -e" is shell syntax. In cmd.exe "set" only shows or sets variables.');
        }
      }
      if (shell !== "cmd") {
        if (shell === "bun") {
          for (const w of r.args) if (/\*\*/.test(w.bare)) add("npm/unquoted-glob", "**", `"${truncate(w.raw, 50)}" is expanded by bash on macOS and Linux, where ** matches a single level, but recursively by the Bun shell on Windows.`);
        }
        continue;
      }
      const cosmetic = name === "echo" || name === "printf";
      const crossEnv = name === "cross-env" || name === "cross-env-shell";
      for (const w of r.args) {
        if (w.sq && !cosmetic) {
          const assignment = /^[A-Za-z_]\w*=/.test(w.raw);
          const spaced = /\s/.test(w.text);
          const handled = crossEnv && assignment || STRIPS_QUOTES.has(name) && !spaced;
          if (!handled) add("npm/single-quotes", "single quotes", `${truncate(w.raw, 60)} uses single quotes. cmd.exe passes the quote characters to the program${spaced ? " and splits the argument at each space" : ""}.`, { fix: w.raw.includes('"') ? void 0 : `\\"${truncate(w.text, 50)}\\"` });
        }
        const outsideSingle = w.raw.replace(/'[^']*'/g, "");
        if (/\$[A-Za-z_({]|`/.test(outsideSingle)) {
          const m = /\$\{?[A-Za-z_][\w]*\}?|\$\([^)]*\)?|`[^`]*`?/.exec(outsideSingle);
          add("npm/shell-vars", truncate(m ? m[0] : "$", 20), `${truncate(m ? m[0] : w.raw, 40)} is not expanded by cmd.exe (it uses %NAME%). The program receives the text as written.`);
        }
        if (/\/dev\/null/.test(w.raw)) add("npm/dev-null", "/dev/null", 'It redirects to /dev/null, which does not exist in cmd.exe ("The system cannot find the path specified").');
        if (/[*]/.test(w.bare) && !/^-/.test(w.bare) && !/=.*\*/.test(w.bare) && !/\$\{?\w/.test(w.bare) && !TAKES_PATTERNS.has(name) && !(w.bare.includes(":") && !w.bare.includes("/"))) {
          const deep = /\*\*/.test(w.bare);
          const prev = issues.get("npm/unquoted-glob");
          if (!prev || deep && prev.extra.severity === "info") {
            issues.set("npm/unquoted-glob", {
              feature: "unquoted glob",
              message: deep ? `"${truncate(w.raw, 50)}" is not quoted. A Unix shell expands it first and treats ** as one level; cmd.exe passes it through. The script sees different files on different machines.` : `"${truncate(w.raw, 50)}" is not quoted. A Unix shell expands it before the program starts; cmd.exe passes the pattern through as text, which only works if the program expands patterns itself.`,
              extra: { fix: `\\"${truncate(w.text, 50)}\\"`, severity: deep ? "warn" : "info" }
            });
          }
        }
      }
      if (r.word && /\$[A-Za-z_({]/.test(r.word.raw.replace(/'[^']*'/g, ""))) {
        add("npm/shell-vars", truncate(r.word.raw, 20), `${truncate(r.word.raw, 40)} is not expanded by cmd.exe (it uses %NAME%).`);
      }
    }
    if (missing.length) {
      const list = missing.slice(0, 4).map((n) => `"${n}"`).join(", ") + (missing.length > 4 ? ` and ${missing.length - 4} more` : "");
      const alt = missing.length === 1 && Object.hasOwn(POSIX_ALTERNATIVES, missing[0]) ? { fix: `Use ${POSIX_ALTERNATIVES[missing[0]]}.` } : {};
      issues.set("npm/posix-command", { feature: missing.slice(0, 3).map((n) => `\`${n}\``).join(", "), message: `${list} ${missing.length === 1 ? "does" : "do"} not exist in ${where}.`, extra: alt });
    } else if (softTrue && !issues.has("npm/posix-command")) {
      issues.set("npm/posix-command", { feature: `\`${softTrue}\``, message: `"${softTrue}" does not do what it does in a Unix shell: cmd.exe has no "${softTrue.split(" ")[1]}" command, so the script still fails.`, extra: { severity: "warn", fix: softTrue.startsWith("||") ? 'Use "|| exit 0".' : void 0 } });
    }
    if (!issues.size) continue;
    const emit = (rule, message, extra = {}) => ctx.report({ rule, file: c.file, line: c.line, message: `Script "${c.name}": ${message}${tail}`, snippet: truncate(c.code, 140), ...extra });
    const hard = [...issues].filter(([, v]) => v.extra.severity !== "info" && v.extra.severity !== "warn");
    const flow = shell === "cmd" && CONTROL_FLOW.test(c.code.replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, '""'));
    if (shell === "cmd" && (flow || hard.length >= 3)) {
      const features = [];
      if (flow) features.push("shell loops or tests");
      for (const [, v] of issues) if (v.extra.severity !== "info" && features.length < 5) features.push(v.feature);
      emit("npm/unix-shell-script", `it is written for a Unix shell (${features.join(", ")}). cmd.exe cannot run it.`);
      continue;
    }
    for (const [rule, v] of issues) emit(rule, v.message, v.extra);
  }
  for (const { path: path4, dir, pkg } of ctxs.packages) {
    if (isTestPath(path4) || isFixturePath(path4)) continue;
    const bins = typeof pkg.bin === "string" ? { [pkg.name || "bin"]: pkg.bin } : pkg.bin && typeof pkg.bin === "object" ? pkg.bin : {};
    const done = /* @__PURE__ */ new Set();
    for (const [name, rel] of Object.entries(bins)) {
      if (typeof rel !== "string") continue;
      const target = posix.join(dir, rel);
      if (done.has(target) || !repo.has(target) || !/\.[cm]?js$/.test(target)) continue;
      done.add(target);
      const text = await repo.text(target);
      if (text == null || !text.trim() || text.replace(/^\uFEFF/, "").startsWith("#!")) continue;
      const pkgText = await repo.text(path4);
      ctx.report({
        rule: "npm/bin-shebang",
        file: target,
        line: 1,
        message: `"${target}" is the "${name}" command in ${path4} but does not start with a #! line. Installed, it runs as a shell script on Linux and macOS and opens in Windows Script Host on Windows.`,
        fix: "#!/usr/bin/env node",
        data: { path: target },
        related: [path4 + ":" + findJsonKeyLine(pkgText, lineIndex(pkgText), "bin", name)]
      });
    }
  }
}

// src/core/rules/deps.js
var deps_exports = {};
__export(deps_exports, {
  rules: () => rules4,
  run: () => run4
});
var rules4 = [
  defineRule({
    id: "deps/platform-package",
    title: "A package for one operating system is a required dependency",
    breaks: ALL_OS,
    summary: "Packages like @rollup/rollup-darwin-arm64 or fsevents declare the OS and CPU they run on. Listed under dependencies or devDependencies, npm refuses to install the project anywhere else.",
    symptoms: ["EBADPLATFORM", "Unsupported platform for", "notsup Unsupported platform", "npm error code EBADPLATFORM", 'wanted {"os":"darwin"'],
    fix: "Remove it. The parent package (rollup, esbuild, sharp...) installs the right build by itself. If you really need it, move it to optionalDependencies.",
    refs: ["https://docs.npmjs.com/cli/v11/configuring-npm/package-json#os", "https://docs.npmjs.com/cli/v11/configuring-npm/package-json#optionaldependencies"]
  }),
  defineRule({
    id: "deps/lockfile-one-platform",
    title: "package-lock.json is missing the builds for other operating systems",
    breaks: ALL_OS,
    summary: "A known npm bug writes only the current machine's optional native packages into package-lock.json when it is regenerated next to an existing node_modules. `npm ci` on any other OS then cannot find its binary.",
    patterns: [/Cannot find module '?@?[\w/.-]*[-.](?:darwin|linux|win32)[-.](?:x64|arm64|ia32|arm)[\w.-]*/],
    symptoms: ["Cannot find module @rollup/rollup-linux-x64-gnu", "Cannot find module @rollup/rollup-win32-x64-msvc", "npm has a bug related to optional dependencies", "Cannot find module '@esbuild/linux-x64'", "You installed esbuild for another platform", "Cannot find native binding", "Cannot find module '../lightningcss.linux-x64-gnu.node'", "Failed to load native binding", "Cannot find module '@tailwindcss/oxide-linux-x64-gnu'", 'Could not load the "sharp" module using the linux-x64 runtime'],
    fix: "Delete node_modules and package-lock.json together, then run `npm install` once so npm records every platform.",
    refs: ["https://github.com/npm/cli/issues/4828", "https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json"]
  }),
  defineRule({
    id: "deps/pip-platform-package",
    title: "Python requirement only exists for one operating system",
    breaks: ALL_OS,
    summary: "A requirements file made with `pip freeze` on one OS lists packages that have no build for the others (pywin32, pyobjc, uvloop). `pip install -r` fails there.",
    symptoms: ["No matching distribution found for pywin32", "Could not find a version that satisfies the requirement pywin32", "No matching distribution found for pyobjc", "uvloop does not support Windows at the moment", "RuntimeError: uvloop does not support Windows", "No matching distribution found for pywinpty"],
    fix: 'Add an environment marker: `pywin32>=306; sys_platform == "win32"`.',
    refs: ["https://packaging.python.org/en/latest/specifications/dependency-specifiers/#environment-markers", "https://pip.pypa.io/en/stable/reference/requirement-specifiers/"]
  }),
  defineRule({
    id: "deps/conda-export",
    title: "conda environment file was exported from one machine",
    breaks: ALL_OS,
    summary: "`conda env export` writes exact build strings, OS-specific system packages and the local install prefix. The file only solves on the same operating system.",
    symptoms: ["ResolvePackageNotFound", "PackagesNotFoundError", "Solving environment: failed", "LibMambaUnsatisfiableError"],
    fix: "Export with `conda env export --from-history`, or at least `--no-builds`, and delete the prefix line.",
    refs: ["https://docs.conda.io/projects/conda/en/stable/user-guide/tasks/manage-environments.html#exporting-an-environment-file-across-platforms"]
  })
];
var OS_TOKEN = "(darwin|linux|win32|windows|freebsd|openbsd|netbsd|android|sunos|aix|openharmony|linuxmusl)";
var ARCH_TOKEN = "(x64|arm64|arm|ia32|x86|x86_64|aarch64|ppc64|ppc64le|s390x|riscv64|loong64|mips64el|universal|armv7|armv7l|armv6|armhf)";
var PLATFORM_PKG = new RegExp("(?:^|[-/.])" + OS_TOKEN + "[-_.]" + ARCH_TOKEN + "(?:[-_.](?:gnu|musl|msvc|gnueabihf|musleabihf|eabi|android|ohos))?$", "i");
var OS_OF = Object.assign(/* @__PURE__ */ Object.create(null), { darwin: MACOS, linux: LINUX, linuxmusl: LINUX, win32: WINDOWS, windows: WINDOWS });
function platformOf(name) {
  const m = PLATFORM_PKG.exec(name);
  if (!m) return null;
  return { os: m[1].toLowerCase(), arch: m[2].toLowerCase(), family: OS_OF[m[1].toLowerCase()] ?? null };
}
var WIN_ONLY_PY = /* @__PURE__ */ new Set(["pywin32", "pypiwin32", "pywinpty", "windows-curses"]);
var MAC_ONLY_PY = /* @__PURE__ */ new Set(["pyobjc", "pyobjc-core", "rumps", "macfsevents", "py-applescript"]);
var LINUX_ONLY_PY = /* @__PURE__ */ new Set(["systemd-python", "evdev", "python-prctl"]);
var NO_WINDOWS_PY = /* @__PURE__ */ new Set(["uvloop", "uwsgi", "gnureadline"]);
var PLATFORM_REQ_FILE = /(^|[/_.-])(win|win32|windows|nt|linux|darwin|macos|osx|mac|posix|unix)([/_.-]|$)/i;
function pyPlatform(name) {
  const n = name.toLowerCase().replace(/[_.]+/g, "-");
  if (WIN_ONLY_PY.has(n)) return { only: WINDOWS, breaks: [MACOS, LINUX] };
  if (MAC_ONLY_PY.has(n) || /^pyobjc-framework-/.test(n)) return { only: MACOS, breaks: [WINDOWS, LINUX] };
  if (LINUX_ONLY_PY.has(n)) return { only: LINUX, breaks: [WINDOWS, MACOS] };
  if (NO_WINDOWS_PY.has(n)) return { only: null, breaks: [WINDOWS] };
  return null;
}
var CONDA_OS_PACKAGES = {
  linux: /^(?:_libgcc_mutex|_openmp_mutex|ld_impl_linux-64|libgcc-ng|libgcc|libstdcxx-ng|libgomp|libgfortran-ng|libgfortran5|libuuid|libnsl|libxcrypt|sysroot_linux-64|kernel-headers_linux-64|binutils_impl_linux-64|gcc_impl_linux-64)$/,
  windows: /^(?:vc|vc14_runtime|vs2015_runtime|ucrt|vs2017_win-64|vs2019_win-64|vs2022_win-64|m2w64-.+|msys2-conda-epoch|pywin32|wincertstore|win_inet_pton|pywinpty|winpty|menuinst|powershell_shortcut|intel-openmp-win)$/,
  macos: /^(?:libcxx|appnope|libgfortran-osx|llvm-openmp-osx|python\.app|macholib|osx-arm64|clang_osx-64|clang_osx-arm64)$/
};
async function run4(ctx) {
  const { repo } = ctx;
  const ctxs = await collectContexts(repo);
  let allArchitectures = false;
  for (const f of repo.files) {
    if (!/(^|\/)(pnpm-workspace\.yaml|\.yarnrc\.yml|\.npmrc|package\.json)$/.test(f.path) || isVendorPath(f.path) || f.path.split("/").length > 3) continue;
    const t = await repo.text(f.path);
    if (t && /supportedArchitectures|supported-architectures/.test(t)) allArchitectures = true;
  }
  for (const { path: path4, pkg } of ctxs.packages) {
    if (allArchitectures || isTestPath(path4)) continue;
    const text = await repo.text(path4);
    const idx = lineIndex(text);
    const families = /* @__PURE__ */ new Set();
    for (const section of ["dependencies", "devDependencies"]) {
      for (const name of Object.keys(pkg[section] && typeof pkg[section] === "object" && pkg[section] || {})) {
        const plat = platformOf(name);
        if (plat && plat.family) families.add(plat.family);
      }
    }
    if (families.size > 1) continue;
    for (const section of ["dependencies", "devDependencies"]) {
      const deps = pkg[section];
      if (!deps || typeof deps !== "object") continue;
      for (const name of Object.keys(deps)) {
        const plat = name === "fsevents" ? { os: "darwin", family: MACOS } : platformOf(name);
        if (!plat || !plat.family) continue;
        if (Array.isArray(pkg.os) && pkg.os.length === 1) continue;
        const others = ALL_OS.filter((o) => o !== plat.family);
        ctx.report({
          rule: "deps/platform-package",
          file: path4,
          line: findJsonKeyLine(text, idx, section, name),
          breaks: others,
          message: `"${name}" in ${section} only installs on ${plat.os}${plat.arch ? " " + plat.arch : ""}. On any other machine \`npm install\` stops with EBADPLATFORM.`,
          fix: name === "fsevents" ? "Remove it (chokidar and others pull it in as an optional dependency), or move it to optionalDependencies." : "Remove it. The parent package installs the matching build on each machine."
        });
      }
    }
  }
  for (const f of repo.files.filter((x) => /(^|\/)(package-lock\.json|npm-shrinkwrap\.json)$/.test(x.path) && !isVendorPath(x.path) && !isFixturePath(x.path))) {
    const lock = await repo.json(f.path);
    if (!lock || typeof lock.packages !== "object" || !lock.packages) continue;
    const pk = lock.packages;
    const resolve = (fromPath, name) => {
      let base = fromPath;
      for (; ; ) {
        const cand = (base ? base + "/" : "") + "node_modules/" + name;
        if (pk[cand]) return cand;
        if (base === "") return null;
        const i = base.lastIndexOf("/node_modules/");
        if (i !== -1) base = base.slice(0, i);
        else if (base.startsWith("node_modules/")) base = "";
        else {
          const j = base.lastIndexOf("/");
          base = j === -1 ? "" : base.slice(0, j);
        }
      }
    };
    const broken = [];
    for (const [path4, entry] of Object.entries(pk)) {
      if (!entry || typeof entry.optionalDependencies !== "object" || !entry.optionalDependencies) continue;
      const plats = Object.keys(entry.optionalDependencies).map((n) => ({ n, p: platformOf(n) })).filter((x) => x.p && x.p.family);
      if (plats.length < 3) continue;
      const present = plats.filter((x) => resolve(path4, x.n));
      const missing = plats.filter((x) => !resolve(path4, x.n));
      if (!missing.length || !present.length) continue;
      const name = path4 === "" ? lock.name || "the root package" : path4.slice(path4.lastIndexOf("node_modules/") + 13);
      broken.push({ name, present, missing });
    }
    if (!broken.length) continue;
    const missingFamilies = uniq(broken.flatMap((b) => b.missing.map((m) => m.p.family)));
    const presentPlat = uniq(broken.flatMap((b) => b.present.map((m) => `${m.p.os}-${m.p.arch}`)));
    const first = broken[0];
    const text = await repo.text(f.path);
    const at = text.indexOf('"node_modules/' + first.name + '"');
    ctx.report({
      rule: "deps/lockfile-one-platform",
      file: f.path,
      line: at === -1 ? 1 : lineIndex(text).pos(at).line,
      breaks: missingFamilies,
      message: `${posix.basename(f.path)} only records the ${presentPlat.slice(0, 3).join(", ")} build of ${plural(broken.length, "package")} with native binaries (${broken.slice(0, 4).map((b) => b.name).join(", ")}${broken.length > 4 ? ", ..." : ""}). ${first.name} alone is missing ${plural(first.missing.length, "other build")}, for example ${first.missing.slice(0, 2).map((m) => m.n).join(" and ")}. \`npm ci\` on those machines fails with "Cannot find module".`
    });
  }
  const reqFiles = repo.sources((p) => /(^|\/)(requirements[^/]*\.(txt|in)|constraints[^/]*\.txt)$/i.test(p) || /(^|\/)requirements\/[^/]+\.(txt|in)$/i.test(p));
  for (const f of reqFiles) {
    if (PLATFORM_REQ_FILE.test(f.path) || isFixturePath(f.path)) continue;
    const text = await repo.text(f.path);
    if (!text) continue;
    text.split(/\r?\n/).forEach((raw, i) => bareRequirement(ctx, f.path, i + 1, raw));
  }
  const PLATFORM_EXTRA = /win|mac|darwin|osx|linux|posix|unix|nt\b/i;
  for (const f of repo.sources((p) => /(^|\/)(pyproject\.toml|Pipfile|setup\.cfg|setup\.py)$/.test(p) && !isFixturePath(p))) {
    const text = await repo.text(f.path);
    if (!text) continue;
    const base = posix.basename(f.path);
    const lines = text.split(/\r?\n/);
    let section = "";
    let key = null;
    let depth = 0;
    lines.forEach((raw, i) => {
      const line = raw.replace(/\s+#.*$/, "");
      if (base !== "setup.py") {
        const sm = /^\s*\[+([^[\]]+)\]+\s*$/.exec(line);
        if (sm) {
          section = sm[1].trim().replace(/["']/g, "");
          key = null;
          depth = 0;
          return;
        }
      }
      if (base === "setup.cfg") {
        const km = /^([A-Za-z_][\w.-]*)\s*=\s*(.*)$/.exec(line);
        if (km) {
          key = km[1];
          if (km[2].trim() && wantsCfg(section, key)) bareRequirement(ctx, f.path, i + 1, km[2]);
          return;
        }
        if (/^\s+\S/.test(line) && key && wantsCfg(section, key)) bareRequirement(ctx, f.path, i + 1, line);
        return;
      }
      if (base === "Pipfile" || /^tool\.poetry\.(?:dev-)?dependencies$|^tool\.poetry\.group\.[^.]+\.dependencies$/.test(section)) {
        const km = /^\s*["']?([A-Za-z0-9][A-Za-z0-9._-]*)["']?\s*=\s*(.+)$/.exec(line);
        if (km && (base !== "Pipfile" || /^(packages|dev-packages)$/.test(section))) {
          const plat = pyPlatform(km[1]);
          if (plat && !/markers|platform|sys_platform|os_name/.test(km[2])) reportPy(ctx, f.path, i + 1, km[1], plat, line.trim());
        }
        return;
      }
      const open = /(?:^|[\s,({])["']?([A-Za-z_][\w.-]*)["']?\s*[=:]\s*\[/.exec(line);
      if (depth === 0 && open) key = open[1];
      const inDeps = base === "setup.py" ? key != null && /^(install_requires|setup_requires|tests_require|requires)$/.test(key) : section === "project" && key === "dependencies" || section === "build-system" && key === "requires" || section === "tool.uv" && key === "dev-dependencies" || /^(project\.optional-dependencies|dependency-groups|tool\.pdm\.dev-dependencies)$/.test(section) && key != null && !PLATFORM_EXTRA.test(key);
      if (inDeps && (depth > 0 || open)) {
        for (const q of line.matchAll(/["']([A-Za-z0-9][A-Za-z0-9._-]*)\s*(?:\[[^\]]*\])?\s*((?:[<>=!~]=?|===)[^"';]*)?(;[^"']*)?["']/g)) {
          const plat = pyPlatform(q[1]);
          if (plat && !q[3]) reportPy(ctx, f.path, i + 1, q[1], plat, q[0]);
        }
      }
      for (const ch of line.replace(/["'][^"']*["']/g, "")) {
        if (ch === "[") depth++;
        else if (ch === "]") depth = Math.max(0, depth - 1);
      }
      if (depth === 0 && !open) key = null;
      if (depth === 0 && open && /\]/.test(line.slice(open.index))) key = null;
    });
  }
  for (const f of repo.sources((p) => /(^|\/)(environment|env|conda)[^/]*\.ya?ml$/i.test(p) && !isFixturePath(p) && !PLATFORM_REQ_FILE.test(p))) {
    const text = await repo.text(f.path);
    if (!text || !/^[^\S\r\n]*dependencies\s*:/m.test(text)) continue;
    const doc = toJS(parseYaml(text));
    if (!doc || !Array.isArray(doc.dependencies)) continue;
    const deps = doc.dependencies.filter((d) => typeof d === "string");
    if (!deps.length) continue;
    const withBuild = deps.filter((d) => /^[^=\s]+=[^=\s]+=[^=\s]+$/.test(d));
    const osHits = { linux: [], windows: [], macos: [] };
    for (const d of deps) {
      const name = d.split(/[=<>!\s]/)[0];
      for (const os2 of Object.keys(CONDA_OS_PACKAGES)) if (CONDA_OS_PACKAGES[os2].test(name)) osHits[os2].push(name);
    }
    const from = Object.entries(osHits).sort((a, b) => b[1].length - a[1].length)[0];
    const hasPrefix = typeof doc.prefix === "string";
    if (withBuild.length / deps.length < 0.5 && from[1].length < 2) continue;
    const idx = lineIndex(text);
    const firstBuild = withBuild[0] ? text.indexOf(withBuild[0]) : -1;
    const madeOn = from[1].length ? from[0] : null;
    ctx.report({
      rule: "deps/conda-export",
      file: f.path,
      line: firstBuild === -1 ? 1 : idx.pos(firstBuild).line,
      breaks: madeOn ? ALL_OS.filter((o) => o !== madeOn) : ALL_OS,
      message: `${posix.basename(f.path)} is a raw \`conda env export\`${madeOn ? ` from ${madeOn === "macos" ? "macOS" : madeOn === "windows" ? "Windows" : "Linux"}` : ""}: ${plural(withBuild.length, "dependency has", "dependencies have")} an exact build string${from[1].length ? `, and it lists OS packages such as ${from[1].slice(0, 2).join(" and ")}` : ""}${hasPrefix ? ", plus the local prefix path" : ""}. It will not solve on another operating system.`
    });
  }
}
function wantsCfg(section, key) {
  if (section === "options") return /^(install_requires|setup_requires|tests_require)$/.test(key);
  if (section === "options.extras_require") return !/win|mac|darwin|osx|linux|posix|unix/i.test(key);
  return false;
}
function bareRequirement(ctx, file, lineNo, raw) {
  const line = raw.replace(/\s+#.*$/, "").trim();
  if (!line || line.startsWith("#") || line.startsWith("-")) return;
  const m = /^([A-Za-z0-9][A-Za-z0-9._-]*)/.exec(line);
  if (!m) return;
  const plat = pyPlatform(m[1]);
  if (!plat || /;/.test(line)) return;
  reportPy(ctx, file, lineNo, m[1], plat, line);
}
function reportPy(ctx, file, line, name, plat, snippet) {
  const marker = plat.only === WINDOWS ? 'sys_platform == "win32"' : plat.only === MACOS ? 'sys_platform == "darwin"' : plat.only === LINUX ? 'sys_platform == "linux"' : 'sys_platform != "win32"';
  const label = plat.only === WINDOWS ? "Windows" : plat.only === MACOS ? "macOS" : plat.only === LINUX ? "Linux" : null;
  ctx.report({
    rule: "deps/pip-platform-package",
    file,
    line,
    breaks: plat.breaks,
    message: label ? `"${name}" only exists for ${label}, and this line has no environment marker. \`pip install\` fails on every other operating system.` : `"${name}" has no Windows build, and this line has no environment marker. \`pip install\` fails on Windows.`,
    fix: `${name}; ${marker}`,
    snippet
  });
}

// src/core/rules/refs.js
var refs_exports = {};
__export(refs_exports, {
  isVendorPath: () => isVendorPath,
  rules: () => rules5,
  run: () => run5
});
var rules5 = [
  defineRule({
    id: "refs/import-case",
    title: "Import path uses different capitals than the file on disk",
    breaks: [LINUX],
    summary: "Windows and macOS file systems ignore case, so the import resolves there. Linux is case-sensitive: the same import fails in CI, in Docker and in production.",
    patterns: [/Cannot find module '\.{1,2}\/[^']+'/, /Can't resolve '\.{1,2}\/[^']+'/],
    symptoms: ["Cannot find module", "Module not found: Error: Can't resolve", "ERR_MODULE_NOT_FOUND", "Failed to resolve import", 'Could not resolve "./', "TS2307: Cannot find module", "Failed opening required", "failed to open stream: No such file or directory", "TS1261: Already included file name", "differs from file name", "only in casing"],
    fix: "Make the import match the file name exactly. To rename a file by case only, use `git mv -f Old.js old.js`.",
    refs: ["https://nodejs.org/api/modules.html#file-modules", "https://www.typescriptlang.org/tsconfig/#forceConsistentCasingInFileNames"]
  }),
  defineRule({
    id: "refs/asset-case",
    title: "Link or asset path uses different capitals than the file on disk",
    breaks: [LINUX],
    severity: "warn",
    summary: "The image or page opens on a Windows or macOS dev machine. On a Linux web server, on GitHub and on GitHub Pages the path is case-sensitive and returns 404.",
    symptoms: ["Failed to load resource: the server responded with a status of 404", "COPY failed: file not found in build context", "failed to compute cache key", "GET https://raw.githubusercontent.com"],
    fix: "Make the path match the file name exactly.",
    refs: ["https://docs.github.com/en/pages/getting-started-with-github-pages/troubleshooting-404-errors-for-github-pages-sites#troubleshooting-404-errors"]
  })
];
var JS_RESOLVE_EXT = ["", ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".mts", ".cts", ".json", ".node", ".d.ts", ".vue", ".svelte", ".astro", ".css", ".scss"];
var TS_SWAP = [
  [/\.js$/, [".ts", ".tsx", ".d.ts"]],
  [/\.jsx$/, [".tsx"]],
  [/\.mjs$/, [".mts"]],
  [/\.cjs$/, [".cts"]]
];
function jsCandidates(target) {
  const out = [];
  for (const e of JS_RESOLVE_EXT) out.push(target + e);
  for (const [re, exts] of TS_SWAP) if (re.test(target)) for (const e of exts) out.push(target.replace(re, e));
  for (const e of JS_RESOLVE_EXT.slice(1)) out.push(target + "/index" + e);
  return out;
}
function sassCandidates(target) {
  const dir = posix.dirname(target);
  const base = posix.basename(target);
  const pre = dir ? dir + "/" : "";
  const out = [target];
  for (const e of [".scss", ".sass", ".css", ".less", ".styl"]) {
    out.push(target + e, pre + "_" + base + e);
  }
  out.push(target + "/index.scss", target + "/_index.scss", target + "/index.sass", target + "/_index.sass");
  return out;
}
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
  }
  return r;
}
var SKIP_REF = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\{|<|\$|%|@|~|\*)/i;
var TEMPLATED = /\{\{|\}\}|<%|\$\{|\{%|\$\(|<\?/;
function diffSegment(written, actual) {
  const a = written.split("/");
  const b = actual.split("/");
  for (let i = 1; i <= Math.min(a.length, b.length); i++) {
    const wa = a[a.length - i];
    const wb = b[b.length - i];
    if (wa !== wb && wa.toLowerCase().replace(/\.[^.]+$/, "") === wb.toLowerCase().replace(/\.[^.]+$/, "")) return [wa, wb];
    if (wa !== wb && wb.toLowerCase().startsWith(wa.toLowerCase())) return [wa, wb];
  }
  return [posix.basename(written), posix.basename(actual)];
}
async function run5(ctx) {
  const { repo } = ctx;
  const MAX_PER_FILE = 15;
  const flag = (rule, file, line, written, actual, what) => {
    const [w, a] = diffSegment(written, actual);
    ctx.report({
      rule,
      file,
      line,
      message: `${what} "${written}" but the file on disk is "${actual}" ("${w}" vs "${a}"). It resolves on Windows and macOS and fails on Linux.`,
      related: [actual]
    });
  };
  const IMPORT_RE = /(?:\bfrom\s*|\bimport\s*|\brequire\s*\(\s*|\bimport\s*\(\s*|\brequire\.resolve\s*\(\s*|\b(?:jest|vi)\.(?:mock|doMock|unmock|requireActual|importActual|importMock)\s*\(\s*)(['"])(\.{1,2}\/[^'"\n]*|\.{1,2})\1/g;
  for (const f of repo.sources((p) => !isFixturePath(p) && (JS_EXT.test(p) || /\.(vue|svelte|astro)$/i.test(p)))) {
    const src = await repo.source(f.path, JS_EXT.test(f.path) ? "js" : "plain");
    if (!src) continue;
    const dir = posix.dirname(f.path);
    let n = 0;
    for (const m of src.code.matchAll(IMPORT_RE)) {
      if (n >= MAX_PER_FILE) break;
      const spec = m[2];
      if (TEMPLATED.test(spec) || spec.includes("!") || spec.includes("*")) continue;
      const clean = cleanRef(spec);
      const target = posix.join(dir, clean);
      if (target.startsWith("..")) continue;
      const mm = caseMismatch(repo, jsCandidates(target));
      if (mm) {
        n++;
        flag("refs/import-case", f.path, src.idx.pos(m.index).line, spec, relativeFrom(dir, mm.actual), "The import says");
      }
    }
    if (/\.(vue|svelte|astro)$/i.test(f.path)) {
      for (const m of src.text.matchAll(/\b(?:src|href|poster)\s*=\s*(['"])(\.{1,2}\/[^'"\n]+)\1/g)) {
        if (n >= MAX_PER_FILE) break;
        if (TEMPLATED.test(m[2])) continue;
        const target = posix.join(dir, cleanRef(m[2]));
        const mm = caseMismatch(repo, [target]);
        if (mm) {
          n++;
          flag("refs/asset-case", f.path, src.idx.pos(m.index).line, m[2], relativeFrom(dir, mm.actual), "The template points to");
        }
      }
    }
  }
  const ctxs = await collectContexts(repo);
  for (const { path: path4, dir, pkg } of ctxs.packages) {
    const text = await repo.text(path4);
    const idx = lineIndex(text);
    const entries = [];
    for (const key of ["main", "module", "types", "typings", "browser"]) if (typeof pkg[key] === "string") entries.push([key, pkg[key]]);
    if (typeof pkg.bin === "string") entries.push(["bin", pkg.bin]);
    else if (pkg.bin && typeof pkg.bin === "object") {
      for (const v of Object.values(pkg.bin)) if (typeof v === "string") entries.push(["bin", v]);
    }
    const walk = (v) => {
      if (typeof v === "string") entries.push(["exports", v]);
      else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    walk(pkg.exports);
    for (const [key, value] of entries) {
      if (value.includes("*")) continue;
      const target = posix.join(dir, value);
      const mm = caseMismatch(repo, key === "main" ? jsCandidates(target) : [target]);
      if (mm) {
        const at = text.indexOf('"' + value + '"');
        flag("refs/import-case", path4, at === -1 ? 1 : idx.pos(at).line, value, relativeFrom(dir, mm.actual), `"${key}" in package.json says`);
      }
    }
  }
  for (const f of repo.sources((p) => !isFixturePath(p) && /\.(css|scss|sass|less)$/i.test(p))) {
    const text = await repo.text(f.path);
    if (!text) continue;
    const idx = lineIndex(text);
    const dir = posix.dirname(f.path);
    const body = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
    let n = 0;
    for (const m of body.matchAll(/url\(\s*(['"]?)([^'")\s]+)\1\s*\)|@(?:import|use|forward)\s+(?:url\(\s*)?(['"])([^'"\n]+)\3/g)) {
      if (n >= MAX_PER_FILE) break;
      const ref = m[2] ?? m[4];
      const isSass = m[4] != null;
      if (!ref || SKIP_REF.test(ref) || ref.startsWith("/") || TEMPLATED.test(ref)) continue;
      if (isSass && !/^\.{1,2}\//.test(ref) && !ref.includes("/") && !/\.\w+$/.test(ref) && /^(sass:|~)/.test(ref)) continue;
      const target = posix.join(dir, cleanRef(ref));
      if (target.startsWith("..")) continue;
      const mm = caseMismatch(repo, isSass ? sassCandidates(target) : [target]);
      if (mm) {
        n++;
        flag("refs/asset-case", f.path, idx.pos(m.index).line, ref, relativeFrom(dir, mm.actual), isSass ? "The stylesheet imports" : "The stylesheet points to");
      }
    }
  }
  for (const f of repo.sources((p) => !isFixturePath(p) && /\.(html?|xhtml)$/i.test(p))) {
    const text = await repo.text(f.path);
    if (!text) continue;
    const idx = lineIndex(text);
    const dir = posix.dirname(f.path);
    const body = text.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, " "));
    let n = 0;
    for (const m of body.matchAll(/\b(?:src|href|poster|data-src)\s*=\s*(['"])([^'"\n]+)\1/g)) {
      if (n >= MAX_PER_FILE) break;
      const ref = m[2].trim();
      if (!ref || SKIP_REF.test(ref) || TEMPLATED.test(ref)) continue;
      const clean = cleanRef(ref);
      if (!clean) continue;
      const cands = clean.startsWith("/") ? [posix.join(dir.split("/")[0] || "", clean.slice(1)), clean.slice(1), "public/" + clean.slice(1), "static/" + clean.slice(1), "docs/" + clean.slice(1)] : [posix.join(dir, clean)];
      if (cands[0].startsWith("..")) continue;
      const mm = caseMismatch(repo, cands);
      if (mm) {
        n++;
        flag("refs/asset-case", f.path, idx.pos(m.index).line, ref, clean.startsWith("/") ? "/" + mm.actual : relativeFrom(dir, mm.actual), "The page points to");
      }
    }
  }
  for (const f of repo.sources((p) => !isFixturePath(p) && /\.(md|mdx|markdown)$/i.test(p))) {
    const text = await repo.text(f.path);
    if (!text) continue;
    const idx = lineIndex(text);
    const dir = posix.dirname(f.path);
    const body = text.replace(/^(```|~~~)[\s\S]*?^\1[^\n]*$/gm, (c) => c.replace(/[^\n]/g, " ")).replace(/`[^`\n]*`/g, (c) => " ".repeat(c.length)).replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, " "));
    let n = 0;
    const re = /!?\[[^\]\n]{0,1000}\]\(\s*<?([^)\s>]+)>?(?:\s+["'(][^)]{0,1000})?\)|^[^\S\r\n]*\[[^\]\n]{1,1000}\]:\s*<?(\S+?)>?(?:\s|$)|<(?:img|source|video|a)\b[^<>]*?\b(?:src|href)\s*=\s*["']([^"'\n]+)["']/gm;
    for (const m of body.matchAll(re)) {
      if (n >= MAX_PER_FILE) break;
      const ref = (m[1] ?? m[2] ?? m[3] ?? "").trim();
      if (!ref || SKIP_REF.test(ref) || TEMPLATED.test(ref)) continue;
      const clean = cleanRef(ref);
      if (!clean || clean === "/" || clean === ".") continue;
      const target = clean.startsWith("/") ? clean.slice(1) : posix.join(dir, clean);
      if (target.startsWith("..")) continue;
      const cands = [target, target.replace(/\/$/, "")];
      const mm = caseMismatch(repo, cands);
      if (mm) {
        n++;
        flag("refs/asset-case", f.path, idx.pos(m.index).line, ref, clean.startsWith("/") ? "/" + mm.actual : relativeFrom(dir, mm.actual), m[0].startsWith("!") || m[3] ? "The document shows" : "The document links to");
      }
    }
  }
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
      const rel = ref.replace(/^\/+/, "");
      const cands = m[1] ? [posix.join(dir, rel)] : [posix.join(dir, rel), rel];
      if (cands[0].startsWith("..")) continue;
      const mm = caseMismatch(repo, cands);
      if (mm) {
        n++;
        flag("refs/import-case", f.path, idx.pos(m.index).line, ref, relativeFrom(dir, mm.actual), "The include says");
      }
    }
  }
  for (const df of ctxs.dockerfiles) {
    const dir = posix.dirname(df.file);
    for (const stage of df.stages) {
      for (const ins of stage.instructions) {
        if (ins.op !== "COPY" && ins.op !== "ADD" || /--from=/.test(ins.args)) continue;
        let parts;
        const stripped = ins.args.replace(/--\w+(?:=\S+)?\s+/g, "").trim();
        if (stripped.startsWith("[")) {
          try {
            parts = JSON.parse(stripped);
          } catch {
            continue;
          }
        } else parts = stripped.split(/\s+/);
        if (!Array.isArray(parts) || parts.length < 2) continue;
        for (const srcPath of parts.slice(0, -1)) {
          if (typeof srcPath !== "string" || /[*?$[\]]|^https?:|^git@/.test(srcPath) || srcPath === "." || srcPath === "./") continue;
          const clean = srcPath.replace(/^\.\//, "").replace(/\/$/, "");
          const cands = uniqList([posix.join(dir, clean), clean]);
          if (cands.some((c) => c.startsWith(".."))) continue;
          const mm = caseMismatch(repo, cands);
          if (mm) flag("refs/asset-case", df.file, ins.line, srcPath, mm.actual, `${ins.op} copies`);
        }
      }
    }
  }
  for (const wf of ctxs.workflows) {
    for (const step of wf.steps) {
      if (!step.uses || !step.uses.startsWith("./")) continue;
      const target = posix.normalize(step.uses.replace(/@.*$/, ""));
      const mm = caseMismatch(repo, [target, target + "/action.yml", target + "/action.yaml"]);
      if (mm) flag("refs/import-case", wf.file, step.line, step.uses, "./" + mm.actual.replace(/\/action\.ya?ml$/, ""), "The workflow uses");
    }
  }
}
function uniqList(a) {
  return [...new Set(a)];
}
function relativeFrom(dir, target) {
  const from = dir ? dir.split("/") : [];
  const to = target.split("/");
  let i = 0;
  while (i < from.length && i < to.length - 1 && from[i] === to[i]) i++;
  const up = from.length - i;
  const rest = to.slice(i).join("/");
  return (up ? "../".repeat(up) : "./") + rest;
}

// src/core/rules/machine.js
var machine_exports = {};
__export(machine_exports, {
  isVendorPath: () => isVendorPath,
  posix: () => posix,
  rules: () => rules6,
  run: () => run6
});
var rules6 = [
  defineRule({
    id: "machine/home-path",
    title: "Path to one person's home folder",
    breaks: ALL_OS,
    severity: "warn",
    // womm-ignore-next-line machine/home-path
    summary: `A path like /Users/alex/project or C:\\Users\\alex\\data only exists on Alex's computer. Everyone else gets "file not found".`,
    symptoms: [],
    fix: "Use a path relative to the project, an environment variable, or the home directory API (os.homedir(), Path.home()).",
    refs: ["https://nodejs.org/api/os.html#oshomedir", "https://docs.python.org/3/library/pathlib.html#pathlib.Path.home"]
  }),
  defineRule({
    id: "machine/absolute-path",
    title: "Absolute path to a drive or volume on one machine",
    breaks: ALL_OS,
    severity: "warn",
    // womm-ignore-next-line machine/absolute-path
    summary: "D:\\datasets\\train or /Volumes/Backup/assets points at a disk that other machines do not have.",
    symptoms: ["The device is not ready"],
    fix: "Use a path relative to the project, or read the location from an environment variable or a config file that is not committed.",
    refs: ["https://12factor.net/config"]
  })
];
var GENERIC = new Set(
  `user username usr you your yourname your-name your_name yourusername your-username your_username youruser name me my myuser myname
  example foo bar baz qux test tester testuser demo john johndoe john.doe john_doe jdoe jane janedoe alice bob carol dave admin administrator root shared public
  default guest runner runneradmin node ubuntu ec2-user vagrant pi app appuser vscode codespace gitpod circleci travis vsts site deploy
  deployer git linuxbrew dev developer docker jovyan coder build builder buildozer web www www-data project user1 user2
  someone somebody xxx xyz abc foobar hadoop spark debian centos fedora opc azureuser cloudshell-user containeruser containeradministrator
  jenkins gitlab-runner buildkite-agent bamboo teamcity ci worker nobody nonroot appveyor kali parallels ansible postgres mysql redis
  nginx apache steam oracle vcap lambda heroku dokku render work workspace homeassistant hass abuild mambauser micromamba conda python
  django flask rails ruby tomcat kafka airflow jupyter rstudio shiny nix nixbld brew chronos android pwuser seluser chrome wine deck
  local home users documents desktop downloads src opt bin lib var tmp temp path dir folder file directory some any x y z a b c
  user_name u uname login account profile owner author developer_name whoever nobody somebody_else person mac macuser macbook macos windows win
  linux unix all all-users allusers currentuser current-user current_user`.split(/\s+/)
);
var CONFIG_LIKE = /\.(json|jsonc|json5|ya?ml|toml|ini|cfg|conf|config|env|xml|plist|properties|gradle|kts|lock|cmake|mk|pbxproj|xcconfig|code-workspace|csproj|sln|props|targets|pth|ipynb|tf|tfvars|mod|rc)$|(^|\/)(\.env[^/]*|\.npmrc|\.yarnrc|\.pypirc|\.condarc|Makefile|makefile|GNUmakefile|[^/]*Dockerfile[^/]*|CMakeLists\.txt|Gemfile|Podfile|Pipfile|requirements[^/]*\.txt|go\.mod|go\.work|Cargo\.toml|pyvenv\.cfg|docker-compose[^/]*\.ya?ml|compose\.ya?ml)$/i;
var CODE_LIKE = /\.(rb|go|rs|java|kt|kts|swift|c|cc|cpp|cxx|h|hpp|cs|php|ps1|psm1|bat|cmd|lua|pl|r|R|jl|scala|dart|ex|exs|m|mm|sql|gd|vb)$/;
var C_LIKE = /\.(go|rs|java|kt|kts|swift|c|cc|cpp|cxx|h|hpp|cs|php|scala|dart|gradle|m|mm)$/;
var HASH_LIKE = /\.(rb|pl|r|R|jl|ex|exs|ps1|psm1|ya?ml|toml|ini|cfg|conf|properties|tf|tfvars|cmake|mk)$|(^|\/)(\.env[^/]*|Makefile|makefile|GNUmakefile|CMakeLists\.txt|Gemfile|Podfile|Pipfile)$/;
var DOC_LIKE = /\.(md|mdx|markdown|rst|txt|adoc|asciidoc|html?|tex|org)$|(^|\/)(CHANGELOG|CHANGES|HISTORY|NEWS|AUTHORS|LICENSE|NOTICE)[^/]*$/i;
var POSIX_HOME = /(?:^|[^A-Za-z0-9_.~/-])((?:\/mnt\/[a-z])?\/(?:Users|home)\/([A-Za-z0-9][A-Za-z0-9._-]*)(?=\/[A-Za-z0-9_.-]))/g;
var WIN_HOME = /(?:^|[^A-Za-z0-9])([A-Za-z]:(?:\\{1,2}|\/)(?:Users|Documents and Settings)(?:\\{1,2}|\/)([^\\/\s"'<>|:*?%${}]+)(?=\\|\/))/g;
var MAC_VOLUME = /(?:^|[^A-Za-z0-9_.~/-])(\/Volumes\/([^/\s"'<>|:*?$](?:[^/"'<>|:*?$\n]*[^/\s"'<>|:*?$])?)(?=\/[A-Za-z0-9_.-]))/g;
var WIN_DRIVE = /(["'`])([C-Zc-z]:(?:\\{1,2}|\/)(?!\/)[A-Za-z0-9_][^"'`\n<>|*?]*)\1/g;
function isGenericName(name) {
  const n = name.toLowerCase();
  if (GENERIC.has(n)) return true;
  if (/^(your|my|the|some|any)[-_.]?/.test(n) && n.length < 24) return true;
  if (/[<>{}$%*[\]]|\.\.\./.test(name)) return true;
  if (/^(x+|\?+|_+|-+|\d+)$/.test(n)) return true;
  if (/user(name)?\d*$|^user|example|sample|placeholder|dummy|fake|whoami/.test(n)) return true;
  return false;
}
async function run6(ctx) {
  const { repo } = ctx;
  const ids = new Set((repo.info.identities || []).map((s) => String(s).toLowerCase()).filter((s) => s.length > 1));
  const MAX_PER_FILE = 6;
  const candidates = repo.sources((p, f) => {
    if (f.size > 3e6 || isFixturePath(p)) return false;
    if (/^\.github\//.test(p) || /(^|\/)\.devcontainer\//.test(p) || /(^|\/)[^/]*Dockerfile[^/]*$|(^|\/)Containerfile$|\.(gitlab-ci|travis)\.ya?ml$|(^|\/)\.circleci\//.test(p)) return false;
    return JS_EXT.test(p) || PY_EXT.test(p) || SH_EXT.test(p) || CONFIG_LIKE.test(p) || CODE_LIKE.test(p);
  });
  for (const f of candidates) {
    const path4 = f.path;
    const kind = JS_EXT.test(path4) || C_LIKE.test(path4) ? "js" : PY_EXT.test(path4) || HASH_LIKE.test(path4) ? "py" : SH_EXT.test(path4) ? "sh" : "plain";
    const src = await repo.source(path4, kind);
    if (!src) continue;
    const code = src.code;
    if (!/Users|home\/|Volumes|:[\\/]/.test(code)) continue;
    const isConfig = CONFIG_LIKE.test(path4);
    const isTest = isTestPath(path4);
    const isLock = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|poetry\.lock|uv\.lock|Gemfile\.lock|composer\.lock)$/.test(path4);
    let n = 0;
    const seen = /* @__PURE__ */ new Set();
    const consider = (m, full, user, style) => {
      if (n >= MAX_PER_FILE) return;
      const mine = ids.has(user.toLowerCase());
      if (!mine && isGenericName(user)) return;
      if (!mine && (isTest || DOC_LIKE.test(path4))) return;
      const at = m.index + m[0].indexOf(full);
      const lineStart = code.lastIndexOf("\n", at) + 1;
      const before = code.slice(Math.max(lineStart, at - 160), at);
      const token = before.slice(Math.max(before.lastIndexOf(" "), before.lastIndexOf('"'), before.lastIndexOf("'"), before.lastIndexOf("("), before.lastIndexOf("=")) + 1);
      if (/[a-z][a-z0-9+.-]*:\/\/[^/]*$/i.test(token) && !/file:\/\/$/i.test(token)) return;
      if (/[a-z][a-z0-9+.-]*:\/\/[^\s"']*$/i.test(token) && !/^file:/i.test(token)) return;
      const lineEnd = code.indexOf("\n", at);
      const lineText = code.slice(lineStart, lineEnd === -1 ? code.length : lineEnd);
      if (/\[\^?[^\]]*\]|\(\?[:=!]|\\[dws]\b|\.\*|\*\*/.test(lineText.slice(Math.max(0, at - lineStart - 20), at - lineStart + full.length + 30))) return;
      const key = full.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      n++;
      const tail = code.slice(at, at + 90).split(/["'`\s,)\]}<>]/)[0];
      ctx.report({
        rule: "machine/home-path",
        file: path4,
        line: src.idx.pos(at).line,
        severity: mine ? "error" : isLock || isConfig ? "warn" : "warn",
        message: mine ? `"${truncate(tail, 70)}" is inside your own home folder ("${user}"). It exists on this machine only.` : `"${truncate(tail, 70)}" is inside the home folder of a user named "${user}". It exists on that ${style} machine only.`,
        confidence: mine ? "high" : isConfig ? "medium" : "low"
      });
    };
    for (const m of code.matchAll(POSIX_HOME)) consider(m, m[1], m[2], m[1].startsWith("/mnt/") ? "WSL" : m[1].startsWith("/Users") ? "macOS" : "Linux");
    for (const m of code.matchAll(WIN_HOME)) consider(m, m[1], m[2], "Windows");
    if (isTest || DOC_LIKE.test(path4)) continue;
    for (const m of code.matchAll(MAC_VOLUME)) {
      if (n >= MAX_PER_FILE) break;
      const vol = m[2];
      if (/^(Macintosh HD|Data|Preboot|Recovery|VM|Update|xarts|iSCPreboot|Hardware)$/i.test(vol) || isGenericName(vol) || /[<>{}$*]/.test(vol)) continue;
      const at = m.index + m[0].indexOf(m[1]);
      if (seen.has(m[1])) continue;
      seen.add(m[1]);
      n++;
      ctx.report({ rule: "machine/absolute-path", file: path4, line: src.idx.pos(at).line, message: `"${truncate(code.slice(at, at + 80).split(/["'`\s,)]/)[0], 70)}" is on a disk named "${vol}" that is plugged into one Mac.`, confidence: "medium" });
    }
    if (isConfig || kind === "py" || kind === "js" || /\.(ipynb|r|R|jl|m)$/.test(path4)) {
      for (const m of code.matchAll(WIN_DRIVE)) {
        if (n >= MAX_PER_FILE) break;
        const p = m[2];
        const first = p.replace(/^[A-Za-z]:[\\/]+/, "").split(/[\\/]/)[0];
        if (!first || /^(?:path|to|dir|directory|folder|file|files|foo|bar|baz|xxx|example\w*|sample\w*|your[\w-]*|my[\w-]*|some[\w-]*|temp|tmp|windows|winnt|program files|programdata|program files \(x86\)|users|inetpub|xampp|wamp|wamp64|msys64|cygwin64|tools|hostedtoolcache|a|actions-runner|python\d*|nodejs|perl|ruby\d*|go|java|jdk[\w.-]*|mingw\w*|git|opt|bin|usr|var|etc|src|app|code|projects?)$/i.test(first) || /[<>{}$%*]|\.\.\./.test(first)) continue;
        if (!/[\\/]/.test(p.slice(3))) continue;
        if (/%[A-Za-z_]+%|\$\{?\w|\{\w*\}|<\w+>|\\[dwsntr]\b(?![\\/])|\.\*/.test(p)) continue;
        const at = m.index + 1;
        const key = p.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        n++;
        ctx.report({ rule: "machine/absolute-path", file: path4, line: src.idx.pos(at).line, message: `"${truncate(p, 70)}" is an absolute path on the ${p[0].toUpperCase()}: drive of one Windows machine.`, confidence: "low", severity: isConfig || /\.ipynb$/.test(path4) ? "warn" : "info" });
      }
    }
  }
}

// src/core/rules/js.js
var js_exports = {};
__export(js_exports, {
  rules: () => rules7,
  run: () => run7
});

// src/core/shellsyntax.js
function shellSyntaxProblems(cmd) {
  const reasons = [];
  let severe = false;
  const sq = /(?:^|[\s=(,])'([^'\n]*)'(?=[\s),;|&]|$)/.exec(cmd);
  if (sq) {
    const spaced = /\s/.test(sq[1]);
    if (spaced) severe = true;
    reasons.push(`'${truncate(sq[1], 30)}' is in single quotes, which cmd.exe passes to the program as part of the text${spaced ? " and splits at each space" : ""}`);
  }
  const noSq = cmd.replace(/'[^'\n]*'/g, "''");
  const env = /^\s*([A-Za-z_]\w*)=\S*\s+[\w./-]/.exec(noSq);
  if (env) {
    severe = true;
    reasons.push(`"${env[1]}=... command" sets a variable in Unix shell syntax; cmd.exe looks for a program named "${env[1]}=..."`);
  }
  const v = /(?<![\\\w])\$(?:\{[A-Za-z_]\w*\}|[A-Za-z_]\w*|\()/.exec(noSq);
  if (v && !/^\$X\b/.test(v[0])) reasons.push(`${v[0] === "$(" ? "$(...)" : v[0]} is expanded by a Unix shell only (cmd.exe uses %NAME%)`);
  if (/[12&]?>>?\s*\/dev\/null|<\s*\/dev\/null/.test(noSq)) reasons.push("/dev/null does not exist on Windows (cmd.exe uses NUL)");
  return { reasons, severe };
}

// src/core/rules/js.js
var rules7 = [
  defineRule({
    id: "js/file-url-path",
    title: "File URL used as a file path",
    breaks: [WINDOWS],
    summary: '`new URL(import.meta.url).pathname` is "/C:/Users/me/app/x.js" on Windows, with a leading slash, and percent-encodes spaces on every OS. Passed to fs, the file is not found.',
    symptoms: ["ENOENT: no such file or directory, open 'C:\\C:\\", "ENOENT: no such file or directory, open '/C:/", "no such file or directory, open 'C:\\C:"],
    fix: "Use `fileURLToPath(import.meta.url)` from node:url, or `import.meta.dirname` and `import.meta.filename` (Node 20.11+).",
    refs: ["https://nodejs.org/api/url.html#urlfileurltopathurl-options", "https://nodejs.org/api/esm.html#importmetadirname"]
  }),
  defineRule({
    id: "js/esm-import-path",
    title: "Dynamic import of an absolute file path",
    breaks: [WINDOWS],
    summary: 'import() takes a URL. On Windows an absolute path starts with a drive letter, which Node reads as a URL scheme named "c:".',
    symptoms: ["ERR_UNSUPPORTED_ESM_URL_SCHEME", "Only URLs with a scheme in: file, data, and node are supported by the default ESM loader. On Windows, absolute paths must be valid file:// URLs. Received protocol 'c:'", "Received protocol 'd:'"],
    fix: "Convert first: `await import(pathToFileURL(file).href)` (pathToFileURL comes from node:url).",
    refs: ["https://nodejs.org/api/esm.html#file-urls", "https://nodejs.org/api/url.html#urlpathtofileurlpath-options"]
  }),
  defineRule({
    id: "js/spawn-shim",
    title: "spawn() of npm, npx, yarn or another .cmd launcher without a shell",
    breaks: [WINDOWS],
    summary: 'On Windows npm, npx, yarn, pnpm and every node_modules/.bin tool are .cmd files, not programs. spawn("npm") fails with ENOENT, and since the April 2024 Node security release spawning a .cmd or .bat without `shell: true` fails with EINVAL.',
    patterns: [/spawn(?:Sync)? [\w.@/-]+ ENOENT/],
    symptoms: ["spawn npm ENOENT", "spawn npx ENOENT", "spawn yarn ENOENT", "spawn pnpm ENOENT", "spawn EINVAL", "Error: spawn EINVAL", "spawnSync npm ENOENT", "spawn tsc ENOENT"],
    fix: "Pass `{ shell: true }` (and quote arguments yourself), or use a package that handles this, such as cross-spawn, execa or tinyexec.",
    refs: ["https://nodejs.org/en/blog/vulnerability/april-2024-security-releases-2", "https://nodejs.org/api/child_process.html#spawning-bat-and-cmd-files-on-windows"]
  }),
  defineRule({
    id: "js/shell-command",
    title: "Child process runs a command that exists on one OS only",
    breaks: [WINDOWS, MACOS, LINUX],
    summary: 'exec("rm -rf dist"), exec("cp ..."), exec("open ...") and exec("cls") each exist on some operating systems and not on others.',
    symptoms: ["'rm' is not recognized as an internal or external command", "'cp' is not recognized", "'which' is not recognized", "spawn rm ENOENT", "spawn open ENOENT", "spawn xdg-open ENOENT", "/bin/sh: 1: cls: not found", "/bin/sh: taskkill: command not found", "spawn which ENOENT"],
    fix: "Use the Node API instead: fs.rmSync(p, { recursive: true, force: true }), fs.cpSync, fs.mkdirSync(p, { recursive: true }), the `open` or `which` packages. Or branch on process.platform.",
    refs: ["https://nodejs.org/api/fs.html#fsrmsyncpath-options", "https://nodejs.org/api/fs.html#fscpsyncsrc-dest-options"]
  }),
  defineRule({
    id: "js/exec-shell-syntax",
    title: "exec() command string uses Unix shell syntax",
    breaks: [WINDOWS],
    summary: "exec and execSync hand the string to /bin/sh on macOS and Linux and to cmd.exe on Windows. cmd.exe does not understand single quotes, $VAR, $(command), NAME=value prefixes or /dev/null.",
    symptoms: ["error: pathspec '", "did not match any file(s) known to git", "'NODE_ENV' is not recognized as an internal or external command", "The system cannot find the path specified.", "fatal: invalid object name ''"],
    fix: 'Use execFile or spawn with an argument array, so no shell is involved: execFileSync("git", ["commit", "-m", message]).',
    refs: ["https://nodejs.org/api/child_process.html#child_processexeccommand-options-callback", "https://nodejs.org/api/child_process.html#default-windows-shell"]
  }),
  defineRule({
    id: "js/env-var",
    title: "Environment variable that only exists on some operating systems",
    breaks: [WINDOWS, MACOS, LINUX],
    severity: "warn",
    summary: "HOME, USER, TMPDIR, PWD and SHELL are not set in cmd.exe or PowerShell. USERPROFILE, APPDATA, TEMP and USERNAME are not set on macOS or Linux. The value is undefined on the other side.",
    symptoms: ['The "path" argument must be of type string. Received undefined', 'TypeError [ERR_INVALID_ARG_TYPE]: The "path" argument must be of type string. Received undefined', "undefined/.config", "undefined\\.config"],
    fix: "Use os.homedir(), os.tmpdir(), os.userInfo().username and process.cwd().",
    refs: ["https://nodejs.org/api/os.html#oshomedir", "https://nodejs.org/api/os.html#ostmpdir", "https://nodejs.org/api/os.html#osuserinfooptions"]
  }),
  defineRule({
    id: "js/hardcoded-path",
    title: "Unix-only path is hard-coded",
    breaks: [WINDOWS],
    severity: "warn",
    summary: "/tmp and /dev/null do not exist on Windows.",
    symptoms: ["ENOENT: no such file or directory, open '/tmp/", "ENOENT: no such file or directory, mkdir '/tmp", "ENOENT: no such file or directory, open '/dev/null'", "ENOENT: no such file or directory, open 'C:\\tmp\\"],
    fix: "Use os.tmpdir() with fs.mkdtemp for temp files, and os.devNull instead of /dev/null.",
    refs: ["https://nodejs.org/api/os.html#ostmpdir", "https://nodejs.org/api/os.html#osdevnull", "https://nodejs.org/api/fs.html#fsmkdtempprefix-options-callback"]
  }),
  defineRule({
    id: "js/path-separator",
    title: 'Real file path is split or matched on "/"',
    breaks: [WINDOWS],
    severity: "warn",
    summary: '__dirname, process.cwd(), path.join() and path.resolve() return backslash paths on Windows. Splitting them on "/" or testing for "/node_modules/" silently matches nothing there.',
    symptoms: [],
    fix: 'Use path.sep, path.basename, path.dirname, path.relative and path.parse. To compare, normalise first: p.split(path.sep).join("/").',
    refs: ["https://nodejs.org/api/path.html#pathsep", "https://nodejs.org/api/path.html#windows-vs-posix"]
  }),
  defineRule({
    id: "js/backslash-path",
    title: "Path is written with backslashes",
    breaks: [MACOS, LINUX],
    summary: 'A backslash is a path separator on Windows only. On macOS and Linux "src\\\\data\\\\x.json" is one file name that contains backslashes.',
    symptoms: ["ENOENT: no such file or directory, open 'src\\data\\", "Cannot find module '.\\", "Error: Cannot find module '..\\"],
    fix: "Write the path with forward slashes, which Windows accepts too, or build it with path.join.",
    refs: ["https://nodejs.org/api/path.html#windows-vs-posix"]
  }),
  defineRule({
    id: "js/posix-only-api",
    title: "process.getuid() and friends do not exist on Windows",
    breaks: [WINDOWS],
    summary: "process.getuid, geteuid, getgid, getegid, getgroups and the matching setters are undefined on Windows. Calling one throws.",
    symptoms: ["TypeError: process.getuid is not a function", "TypeError: process.geteuid is not a function", "TypeError: process.getgid is not a function"],
    fix: "Call it optionally: `process.getuid?.()`, and decide what the Windows answer should be.",
    refs: ["https://nodejs.org/api/process.html#processgetuid"]
  }),
  defineRule({
    id: "js/timestamp-filename",
    title: "File name is built from a timestamp that contains colons",
    breaks: [WINDOWS],
    summary: 'toISOString() gives "2026-01-05T09:30:00.000Z". A colon is not allowed in a Windows file name. On NTFS the write can even "succeed" into a hidden alternate data stream, leaving an empty file.',
    symptoms: ["ENOENT: no such file or directory, open '", "EINVAL: invalid argument, open '", "empty file created on Windows", "file is 0 bytes on Windows"],
    fix: 'Replace the colons: `new Date().toISOString().replace(/[:.]/g, "-")`.',
    refs: ["https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file#naming-conventions", "https://learn.microsoft.com/en-us/windows/win32/fileio/file-streams"]
  }),
  defineRule({
    id: "js/path-delimiter",
    title: 'PATH is split or joined with ":"',
    breaks: [WINDOWS],
    summary: 'The PATH separator is ":" on macOS and Linux and ";" on Windows, where ":" also appears inside every entry (C:\\...).',
    symptoms: [],
    fix: "Use path.delimiter.",
    refs: ["https://nodejs.org/api/path.html#pathdelimiter"]
  }),
  defineRule({
    id: "js/eol-split",
    title: 'File content is split on "\\n" only',
    breaks: [WINDOWS],
    severity: "info",
    summary: 'A file checked out or saved on Windows often has CRLF line endings. Splitting on "\\n" leaves a "\\r" at the end of every line, and string comparisons then fail. os.EOL is wrong in the other direction: it never matches an LF file on Windows.',
    symptoms: [],
    fix: 'Split on /\\r?\\n/. In tests, compare after normalising: text.replace(/\\r\\n/g, "\\n").',
    refs: ["https://git-scm.com/docs/gitattributes#_text", "https://nodejs.org/api/os.html#oseol"]
  })
];
var CP_FUNCS = ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"];
var SHIMS = new Set(`npm npx yarn yarnpkg pnpm pnpx corepack node-gyp tsc eslint prettier jest mocha vitest webpack vite rollup tsx ts-node nodemon pm2 gulp grunt ng nx lerna turbo babel next nuxt serve http-server rimraf cross-env firebase vercel netlify wrangler cdk serverless sls expo playwright cypress code electron-builder electron-forge react-scripts react-native cap ionic tsup esbuild-register nyc c8 husky lint-staged changeset semantic-release typedoc storybook sb astro svelte-kit remix gatsby parcel webpack-cli webpack-dev-server stylelint commitlint concurrently wait-on patch-package prisma drizzle-kit sequelize knex typeorm ncu depcheck madge size-limit bower cordova`.split(/\s+/));
var NODE_HINT = /\brequire\s*\(\s*['"](?:node:)?(?:fs|path|os|child_process|url|process|module|worker_threads|fs\/promises)['"]|\bfrom\s*['"](?:node:[\w/]+|fs|path|os|child_process|url|fs\/promises|fs-extra|execa|globby|fast-glob|chokidar)['"]|\bprocess\.(?:argv|cwd|exit|env|platform|stdout|stdin)\b|\b__dirname\b|\bimport\.meta\.(?:dirname|filename)\b/;
var PATH_SOURCE = /^(?:await\s+)?(?:(?:path|nodePath|pathModule|upath)\.(?:join|resolve|relative|dirname|normalize|format)\s*\(|(?:join|resolve|relative|dirname|normalize)\s*\(|__dirname\b|__filename\b|process\.cwd\s*\(\s*\)|fileURLToPath\s*\(|url\.fileURLToPath\s*\(|require\.resolve\s*\(|import\.meta\.(?:dirname|filename)\b|os\.(?:homedir|tmpdir)\s*\(\s*\)|(?:fs\.)?(?:realpathSync|mkdtempSync)\s*\()/;
var NORMALISED = /replace\s*\(\s*\/\\\\\/g|replaceAll\s*\(\s*['"`]\\\\['"`]|split\s*\(\s*(?:path|nodePath)?\.?sep\s*\)|\.posix\b|normalizePath|toPosix|slash\s*\(|unixify|toUnix|pathToFileURL|\.href\b|forwardSlash|convertPath|normalizeSlash/;
function childProcessBindings(code) {
  const fns = /* @__PURE__ */ new Map();
  const namespaces = /* @__PURE__ */ new Set();
  const addList = (list) => {
    for (const part of list.split(",")) {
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
    const orig = m[2] ? namespaces.has(m[2]) && CP_FUNCS.includes(m[3]) ? m[3] : null : fns.get(m[3]);
    if (orig) fns.set(m[1], orig);
  }
  return { fns, namespaces };
}
function* childProcessCalls(code, bare) {
  const { fns, namespaces } = childProcessBindings(code);
  const seen = /* @__PURE__ */ new Set();
  const emit = function* (orig, openParen, start) {
    if (seen.has(openParen) || bare[start] !== code[start]) return;
    seen.add(openParen);
    const close = matchBracket(code, openParen);
    if (close === -1) return;
    yield { fn: orig, start, args: splitArgs(code.slice(openParen + 1, close)), text: code.slice(openParen + 1, close) };
  };
  for (const [local, orig] of fns) {
    const re = new RegExp("(?<![\\w.$])" + local.replace(/\$/g, "\\$") + "\\s*\\(", "g");
    for (const m of code.matchAll(re)) yield* emit(orig, m.index + m[0].length - 1, m.index);
  }
  for (const ns of namespaces) {
    const re = new RegExp("(?<![\\w.$])" + ns.replace(/\$/g, "\\$") + "\\.(" + CP_FUNCS.join("|") + ")\\s*\\(", "g");
    for (const m of code.matchAll(re)) yield* emit(m[1], m.index + m[0].length - 1, m.index);
  }
  for (const m of code.matchAll(/\brequire\s*\(\s*['"](?:node:)?child_process['"]\s*\)\s*\.\s*(\w+)\s*\(/g)) {
    if (CP_FUNCS.includes(m[1])) yield* emit(m[1], m.index + m[0].length - 1, m.index);
  }
}
function leadingCommand(cmd) {
  let s = cmd.trim();
  for (let guard = 0; guard < 4; guard++) {
    const m2 = /^(?:cd\s+\S+\s*(?:&&|;)\s*|[A-Za-z_]\w*=\S*\s+|sudo\s+(?:-\S+\s+)*|"\s*|'\s*)/.exec(s);
    if (!m2) break;
    s = s.slice(m2[0].length);
  }
  const m = /^([A-Za-z0-9_.+-]+)(?=\s|$|["'])/.exec(s);
  return m ? m[1] : null;
}
function leadingLiteral(arg) {
  const a = arg.trim();
  const q = a[0];
  if (q !== "'" && q !== '"' && q !== "`") return null;
  const end = skipString(a, 0);
  if (end <= 0) return null;
  const body = a.slice(1, end);
  return q === "`" ? body.split("${")[0] : body;
}
var classifyCommand = classifyTaskCommand;
var NODE_FIX = Object.assign(/* @__PURE__ */ Object.create(null), {
  rm: "fs.rmSync(path, { recursive: true, force: true })",
  cp: "fs.cpSync(src, dest, { recursive: true })",
  mv: "fs.renameSync(from, to)",
  mkdir: "fs.mkdirSync(path, { recursive: true })",
  cat: 'fs.readFileSync(path, "utf8")',
  touch: 'fs.closeSync(fs.openSync(path, "a"))',
  ls: "fs.readdirSync(path)",
  chmod: "fs.chmodSync(path, mode)",
  ln: "fs.symlinkSync(target, path)",
  which: "the `which` package",
  open: "the `open` package",
  "xdg-open": "the `open` package",
  start: "the `open` package",
  kill: "process.kill(pid)",
  pkill: "the `tree-kill` or `fkill` package",
  taskkill: "process.kill(pid), or the `tree-kill` package",
  clear: "console.clear()",
  cls: "console.clear()",
  pwd: "process.cwd()",
  uname: "os.platform() and os.release()",
  sleep: "await new Promise((r) => setTimeout(r, ms))",
  unzip: "a zip library such as `fflate` or `yauzl`",
  grep: "reading the file and using a RegExp",
  sed: "reading, replacing and writing the file in Node",
  pbcopy: "the `clipboardy` package",
  clip: "the `clipboardy` package"
});
async function run7(ctx) {
  const { repo } = ctx;
  const ga = repo.has(".gitattributes") ? parseGitattributes(await repo.text(".gitattributes") || "") : null;
  for (const f of repo.sources((p) => JS_EXT.test(p) && !/\.d\.[cm]?ts$/.test(p) && !isFixturePath(p))) {
    const src = await repo.source(f.path, "js");
    if (!src) continue;
    const { code, idx } = src;
    if (code.length > 6e5) continue;
    const isTest = isTestPath(f.path);
    const nodeSide = NODE_HINT.test(code) || src.text.startsWith("#!");
    const lineOf = (o) => idx.pos(o).line;
    const guarded = (line, radius = 5) => guardedNearby(idx, line, radius, JS_PLATFORM_GUARD) || enclosing(idx, line, OS_WORDS) !== null;
    const mentions = (re) => re.test(code);
    const inString = (offset) => src.bare[offset] !== code[offset];
    const statementAt = (line) => idx.span(line - 1, line + 1);
    for (const m of code.matchAll(/new\s+URL\s*\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\bimport\.meta\.url\s*\)\s*\.\s*pathname\b|\bimport\.meta\.url\s*\.\s*(?:replace\s*\(\s*(?:(['"`])file:\/\/\/?\1|\/\^?file:)|(?:slice|substring|substr)\s*\(\s*[78]\s*\)|split\s*\(\s*(['"`])file:\/\/\/?\2\s*\))|\burl\.parse\s*\(\s*import\.meta\.url\s*\)\s*\.\s*(?:pathname|path)\b/g)) {
      if (!nodeSide) break;
      if (inString(m.index)) continue;
      const line = lineOf(m.index);
      const after = code.slice(m.index + m[0].length, m.index + m[0].length + 60);
      if (/^\s*\.\s*(?:replace|slice|substring)\s*\(\s*(?:\/\^\\?\/|1\b)/.test(after) && guarded(line, 3)) continue;
      ctx.report({
        rule: "js/file-url-path",
        file: f.path,
        line,
        severity: isTest ? "warn" : "error",
        message: `${truncate(m[0], 70)} turns a file URL into text. On Windows the result starts with "/C:/", and spaces become %20 on every OS, so fs cannot find the file.`,
        snippet: idx.lineText(line).trim()
      });
    }
    const decls = /* @__PURE__ */ new Map();
    for (const m of code.matchAll(/\b(?:const|let|var)\s+(\w+)\s*(?::\s*[\w<>[\]|. ]+?\s*)?=\s*([^;\n]+)/g)) {
      const init = m[2].trim();
      if (!decls.has(m[1])) decls.set(m[1], []);
      decls.get(m[1]).push({ index: m.index, path: PATH_SOURCE.test(init) && !NORMALISED.test(init) });
    }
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
        const between = code.slice(decl.index + 4, m.index);
        if (new RegExp("\\b" + arg + "\\s*=\\s*[^=][^;\\n]*(?:pathToFileURL|\\.href|file:)").test(between)) continue;
      }
      const line = lineOf(m.index);
      ctx.report({
        rule: "js/esm-import-path",
        file: f.path,
        line,
        message: `import(${truncate(arg, 60)}) is given a file system path. On Windows that is "C:\\..." and Node throws ERR_UNSUPPORTED_ESM_URL_SCHEME.`,
        fix: "Convert the path first: await import(pathToFileURL(file).href)",
        snippet: idx.lineText(line).trim(),
        severity: direct ? "error" : "warn"
      });
    }
    if (/child_process/.test(code)) {
      const usesCrossSpawn = /['"](?:cross-spawn|execa|nano-spawn|tinyexec|cross-spawn-async|@npmcli\/promise-spawn|spawn-command|foreground-child)['"]/.test(code);
      const cmdVars = /* @__PURE__ */ new Set();
      for (const m of code.matchAll(/\b(?:const|let|var)\s+(\w+)\s*=\s*[^;\n]*['"`][\w.\\/-]+\.(?:cmd|bat)['"`]/g)) cmdVars.add(m[1]);
      for (const call of childProcessCalls(code, src.bare)) {
        const line = lineOf(call.start);
        const first = call.args[0] ? literalValue(call.args[0]) : null;
        const tpl = first == null && call.args[0] ? leadingLiteral(call.args[0]) : null;
        const isShellFn = call.fn === "exec" || call.fn === "execSync";
        const hasShellOpt = /\bshell\s*:/.test(call.text) || /\bshell\b\s*[,}]/.test(call.text);
        if (!isShellFn && call.fn !== "fork" && first != null) {
          const base = first.replace(/^.*[\\/]/, "");
          const lower = base.toLowerCase();
          const isCmdFile = /\.(cmd|bat)$/i.test(base);
          if ((SHIMS.has(lower) || isCmdFile) && !hasShellOpt && !usesCrossSpawn) {
            ctx.report({
              rule: "js/spawn-shim",
              file: f.path,
              line,
              severity: isTest ? "warn" : "error",
              message: isCmdFile ? `${call.fn}("${first}") starts a ${/\.bat$/i.test(base) ? ".bat" : ".cmd"} file without { shell: true }. Current Node versions refuse that on Windows with "spawn EINVAL".` : `${call.fn}("${first}") has no { shell: true }. On Windows "${first}" is ${/^(?:npm|npx)$/.test(lower) ? "" : "normally "}${first}.cmd, a script and not a program, so this fails with "spawn ${first} ENOENT".`,
              snippet: idx.lineText(line).trim()
            });
            continue;
          }
        }
        if (isShellFn && call.args[0] && !guarded(line, 6) && !/\bshell\s*:\s*['"`][^'"`\n]*(?:bash|sh|zsh)\b/.test(call.text)) {
          let cmdText = first;
          const rawArg = call.args[0];
          if (cmdText == null && /^`[\s\S]*`$/.test(rawArg)) cmdText = rawArg.slice(1, -1).replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, "X");
          if (cmdText != null) {
            const { reasons, severe } = shellSyntaxProblems(cmdText);
            if (reasons.length) {
              ctx.report({
                rule: "js/exec-shell-syntax",
                file: f.path,
                line,
                severity: severe && !isTest ? "error" : "warn",
                message: `${call.fn}() runs this string through cmd.exe on Windows: ${reasons.slice(0, 2).join("; ")}.`,
                snippet: idx.lineText(line).trim()
              });
            }
          }
        }
        if (!isShellFn && call.fn !== "fork" && first == null && call.args[0] && !hasShellOpt && !usesCrossSpawn) {
          const inline = /['"`]([\w.\\/-]+\.(?:cmd|bat))['"`]/.exec(call.args[0]);
          const viaVar = /^\w+$/.test(call.args[0]) && cmdVars.has(call.args[0]);
          if (inline || viaVar) {
            ctx.report({
              rule: "js/spawn-shim",
              file: f.path,
              line,
              severity: isTest ? "warn" : "error",
              message: `${call.fn}() is given ${inline ? `"${inline[1]}"` : `"${call.args[0]}", a .cmd file,`} without { shell: true }. This used to work. Since the April 2024 Node security releases it fails on Windows with "spawn EINVAL".`,
              snippet: idx.lineText(line).trim()
            });
            continue;
          }
        }
        const cmdName = isShellFn ? leadingCommand(first ?? tpl ?? "") : first != null && !/[\\/\s]/.test(first) ? first : null;
        const cls = classifyCommand(cmdName);
        const branched = cls && (cls.only === "Windows" && mentions(/win32|isWindows|isWin\b/) || cls.only === "macOS" && mentions(/darwin|isMac/) || cls.only === "Linux" && mentions(/['"`]linux['"`]|isLinux/));
        if (cls && !branched && !guarded(line, 6)) {
          const fix = NODE_FIX[cmdName.toLowerCase()];
          ctx.report({
            rule: "js/shell-command",
            file: f.path,
            line,
            breaks: cls.breaks,
            severity: isTest ? "warn" : "error",
            message: `${call.fn}(${truncate(JSON.stringify(first ?? tpl ?? cmdName), 50)}) runs "${cmdName}", which exists on ${cls.only} only.`,
            fix: fix ? `Use ${fix}.` : void 0,
            snippet: idx.lineText(line).trim()
          });
        } else if (cmdName && /^(?:python3?|pip3?)$/.test(cmdName) && !guarded(line, 6)) {
          const three = cmdName.endsWith("3");
          ctx.report({
            rule: "js/shell-command",
            file: f.path,
            line,
            breaks: three ? [WINDOWS] : [MACOS, LINUX],
            severity: "warn",
            message: three ? `${call.fn}() starts "${cmdName}" by name. A python.org install on Windows has "python" and "py", but no "${cmdName}".` : `${call.fn}() starts "${cmdName}" by name. macOS and most Linux systems only have "${cmdName}3".`,
            fix: "Try both names (python3, then python), or let the user set the interpreter in an environment variable.",
            snippet: idx.lineText(line).trim()
          });
        } else if (isShellFn && cmdName === "mkdir" && /\bmkdir\s+-[a-z]*p\b/.test(first ?? tpl ?? "") && !guarded(line, 6)) {
          ctx.report({ rule: "js/shell-command", file: f.path, line, breaks: [WINDOWS], severity: isTest ? "warn" : "error", message: `${call.fn}("mkdir -p ...") relies on a Unix flag. In cmd.exe it creates a folder named "-p".`, fix: "Use fs.mkdirSync(path, { recursive: true }).", snippet: idx.lineText(line).trim() });
        }
      }
    }
    if (nodeSide) {
      const UNIX_ENV = dict({ HOME: ["os.homedir()", /USERPROFILE|homedir|HOMEPATH/], USER: ["os.userInfo().username", /USERNAME|userInfo|LNAME/], LOGNAME: ["os.userInfo().username", /USERNAME|userInfo/], TMPDIR: ["os.tmpdir()", /\bTEMP\b|\bTMP\b|tmpdir/], PWD: ["process.cwd()", /cwd\s*\(|\bCD\b/] });
      const WIN_ENV = dict({ USERPROFILE: ["os.homedir()", /\bHOME\b|homedir/], APPDATA: ["an OS-aware helper such as the `env-paths` package", /XDG_|\bHOME\b|homedir|Library/], LOCALAPPDATA: ["an OS-aware helper such as the `env-paths` package", /XDG_|\bHOME\b|homedir|Library/], USERNAME: ["os.userInfo().username", /\bUSER\b|userInfo|LOGNAME/], TEMP: ["os.tmpdir()", /TMPDIR|tmpdir/] });
      const seenVar = /* @__PURE__ */ new Set();
      for (const m of code.matchAll(/\bprocess\.env(?:\.([A-Za-z_]\w*)|\[\s*(['"])([A-Za-z_]\w*)\2\s*\])/g)) {
        if (inString(m.index)) continue;
        const name = m[1] || m[3];
        const unix = UNIX_ENV[name];
        const win = WIN_ENV[name];
        if (!unix && !win) continue;
        const line = lineOf(m.index);
        const stmt = statementAt(line);
        const after = code.slice(m.index + m[0].length, m.index + m[0].length + 12);
        if (/^\s*(\|\||\?\?|=(?!=))/.test(after)) continue;
        if (/^\s*(?:&&|\?(?!\.)|[!=]==?|\)\s*(?:\{|&&|\|\|)|\s+in\b)/.test(after)) continue;
        if (isTest) continue;
        if (win && mentions(/win32|isWindows|isWin\b/)) continue;
        const before = code.slice(Math.max(0, m.index - 14), m.index);
        if (/(\|\||\?\?|&&|!|if\s*\()\s*$/.test(before)) continue;
        if (/\b(?:delete|in)\s+$/.test(before) || /['"]\s*in\s+$/.test(before)) continue;
        const [use, peer] = unix || win;
        if (peer.test(stmt.replace(m[0], "")) || guarded(line, 4)) continue;
        if (seenVar.has(name)) continue;
        seenVar.add(name);
        ctx.report({
          rule: "js/env-var",
          file: f.path,
          line,
          breaks: unix ? [WINDOWS] : [MACOS, LINUX],
          severity: isTest ? "info" : "warn",
          message: unix ? `process.env.${name} is not set in cmd.exe or PowerShell, so this is undefined on Windows.` : `process.env.${name} only exists on Windows. On macOS and Linux this is undefined.`,
          fix: `Use ${use}.`,
          snippet: idx.lineText(line).trim()
        });
      }
      for (const m of code.matchAll(/\b(?:const|let|var)\s*\{([^}]*)\}\s*=\s*process\.env\b/g)) {
        const names = m[1].split(",").map((s) => s.trim().split(/[\s:=]/)[0]);
        const line = lineOf(m.index);
        if (guarded(line, 4)) continue;
        for (const name of names) {
          if (!UNIX_ENV[name] || seenVar.has(name)) continue;
          if (/=/.test(m[1].split(",").find((s) => s.trim().startsWith(name)) || "")) continue;
          if (UNIX_ENV[name][1].test(m[1])) continue;
          seenVar.add(name);
          ctx.report({ rule: "js/env-var", file: f.path, line, breaks: [WINDOWS], severity: isTest ? "info" : "warn", message: `${name} from process.env is not set in cmd.exe or PowerShell, so it is undefined on Windows.`, fix: `Use ${UNIX_ENV[name][0]}.`, snippet: idx.lineText(line).trim() });
        }
      }
      const seenPath = /* @__PURE__ */ new Set();
      for (const m of code.matchAll(/(['"`])(\/tmp(?:\/[^'"`\n]*)?|\/var\/tmp(?:\/[^'"`\n]*)?|\/dev\/null)\1/g)) {
        const p = m[2];
        const kind = p === "/dev/null" ? "null" : "tmp";
        const line = lineOf(m.index);
        if (inString(m.index)) continue;
        const before = code.slice(Math.max(0, m.index - 24), m.index);
        const afterLit = code.slice(m.index + m[0].length, m.index + m[0].length + 6);
        if (/(?:[!=]==?|\bcase|\.(?:includes|startsWith|endsWith|indexOf|has)\s*\()\s*$/.test(before) || /^\s*[!=]==?/.test(afterLit)) continue;
        if (isTest || seenPath.has(kind) || guarded(line, 6)) continue;
        if (/existsSync\s*\(|\.access(?:Sync)?\s*\(|\.stat(?:Sync)?\s*\(/.test(idx.lineText(line))) continue;
        const lt = idx.lineText(line);
        if (/https?:\/\/|\.(?:get|post|put|use|route|all)\s*\(|(?:^|\s)(?:\*|\/\/)/.test(lt.slice(0, 200)) && kind === "tmp" && !/fs\.|path\.|write|read|mkdir|open|stream|spawn|exec/i.test(lt)) continue;
        seenPath.add(kind);
        ctx.report({
          rule: "js/hardcoded-path",
          file: f.path,
          line,
          severity: isTest ? "info" : "warn",
          message: kind === "null" ? '"/dev/null" does not exist on Windows.' : `"${truncate(p, 40)}" does not exist on Windows (Node resolves it to C:\\tmp, which is usually missing).`,
          fix: kind === "null" ? 'Use os.devNull, or stdio: "ignore" for child processes.' : 'Use fs.mkdtempSync(path.join(os.tmpdir(), "name-")).',
          snippet: lt.trim()
        });
      }
      const posixOnly = /['"](?:node:)?path\/posix['"]|['"](?:pathe|upath|path-browserify|pathe\/utils|slash|normalize-path)['"]|\bposix\b|normalizePath|toPosixPath|toUnixPath/.test(code);
      if (!posixOnly) {
        const seenSep = /* @__PURE__ */ new Set();
        const sepHit = (offset, recv, method, lit2) => {
          const line = lineOf(offset);
          const key = recv + method;
          if (seenSep.has(key) || guarded(line, 4)) return;
          const lt = idx.lineText(line);
          if (NORMALISED.test(lt)) return;
          seenSep.add(key);
          ctx.report({
            rule: "js/path-separator",
            file: f.path,
            line,
            severity: isTest ? "info" : "warn",
            message: `${recv}.${method}(${JSON.stringify(lit2)}) assumes "/" separators, but ${recv.length > 24 ? "this value" : recv} is a real path with backslashes on Windows.`,
            fix: method === "split" ? "Split on path.sep, or use path.basename / path.dirname / path.parse." : 'Normalise first (p.split(path.sep).join("/")) or use path.relative.',
            snippet: lt.trim()
          });
        };
        const METHODS = "split|includes|indexOf|lastIndexOf|endsWith|startsWith|replace|replaceAll";
        const lit = (q) => "(?:([\"'`])([^\"'`\\n]*\\/[^\"'`\\n]*)\\" + q + ")";
        const directRe = new RegExp("(__dirname|__filename|process\\.cwd\\(\\)|import\\.meta\\.(?:dirname|filename))\\s*\\.\\s*(" + METHODS + ")\\s*\\(\\s*" + lit(3), "g");
        for (const m of code.matchAll(directRe)) sepHit(m.index, m[1], m[2], m[4]);
        for (const [name, list] of decls) {
          if (!list.some((d) => d.path)) continue;
          const re = new RegExp("(?<![\\w.$])" + name.replace(/\$/g, "\\$") + "\\s*\\.\\s*(" + METHODS + ")\\s*\\(\\s*" + lit(2), "g");
          for (const m of code.matchAll(re)) {
            if (m[1] === "startsWith" && m[3] === "/") continue;
            const decl = pathDecl(name, m.index);
            if (!decl) continue;
            const between = code.slice(decl.index + 4, m.index);
            if (new RegExp("(?<![\\w.$])" + name.replace(/\$/g, "\\$") + "\\s*=\\s*[^=][^;\\n]*(?:replace(?:All)?\\s*\\(|normalize|slash|posix|split\\s*\\()").test(between)) continue;
            sepHit(m.index, name, m[1], m[3]);
          }
        }
      }
      for (const m of code.matchAll(/process\.env\.(?:PATH|NODE_PATH)\b[^;\n]{0,40}?\.split\s*\(\s*(['"`]):\1\s*\)|\.join\s*\(\s*(['"`]):\2\s*\)\s*;?[^\n]{0,0}(?=[^\n]*)|(['"`])[^'"`\n]*\$\{[^}]+\}:\$\{process\.env\.(?:PATH|NODE_PATH)\}|\+\s*(['"`]):\4\s*\+\s*process\.env\.(?:PATH|NODE_PATH)\b|process\.env\.(?:PATH|NODE_PATH)\s*\+\s*(['"`]):/g)) {
        const line = lineOf(m.index);
        const lt = idx.lineText(line);
        if (/^[p.+]/.test(m[0]) && inString(m.index)) continue;
        if (!/PATH/.test(lt) || /delimiter/.test(lt) || guarded(line, 3)) continue;
        ctx.report({ rule: "js/path-delimiter", file: f.path, line, severity: isTest ? "warn" : "error", message: 'PATH entries are separated with ":" here. On Windows the separator is ";" and ":" is part of every entry (C:\\...).', fix: "Use path.delimiter.", snippet: lt.trim() });
        break;
      }
    }
    if (nodeSide) {
      for (const m of code.matchAll(/\b(?:require|readFileSync|readFile|writeFileSync|writeFile|existsSync|readdirSync|readdir|join|resolve|createReadStream|createWriteStream|mkdirSync|mkdir|statSync|stat|accessSync|access|copyFileSync|copyFile|rmSync|unlinkSync|import)\s*\(\s*(['"])((?:\.{1,2}\\\\|[\w-]+\\\\)(?:[\w .-]+\\\\)*[\w .-]+)\1/g)) {
        const line = lineOf(m.index);
        if (guarded(line, 4)) continue;
        ctx.report({ rule: "js/backslash-path", file: f.path, line, message: `"${truncate(m[2], 50)}" uses backslashes as separators. On macOS and Linux that is a single file name, and it is not found.`, fix: `"${m[2].replace(/\\\\/g, "/")}"`, snippet: idx.lineText(line).trim() });
      }
    }
    {
      const hits = [];
      for (const m of code.matchAll(/\bprocess\.(getuid|geteuid|getgid|getegid|getgroups|setuid|seteuid|setgid|setegid|setgroups|initgroups)\s*\(/g)) {
        if (inString(m.index)) continue;
        const line = lineOf(m.index);
        const around = idx.span(line - 4, line + 1);
        if (new RegExp("process\\." + m[1] + "\\s*(?:&&|\\?|\\)|!==|!=|===|==)|typeof\\s+process\\." + m[1] + `|['"]` + m[1] + `['"]\\s+in\\s+process`).test(around) || guarded(line, 5)) continue;
        hits.push({ line, api: m[1] });
      }
      if (hits.length) {
        const apis = [...new Set(hits.map((h) => h.api))];
        ctx.report({
          rule: "js/posix-only-api",
          file: f.path,
          line: hits[0].line,
          severity: isTest ? "warn" : "error",
          message: `process.${hits[0].api}() does not exist on Windows. The call throws "process.${hits[0].api} is not a function".${hits.length > 1 ? ` (${hits.length} such calls in this file${apis.length > 1 ? ": " + apis.join(", ") : ""})` : ""}`,
          fix: `process.${hits[0].api}?.()`,
          snippet: idx.lineText(hits[0].line).trim()
        });
      }
    }
    for (const m of code.matchAll(/\.\s*(toISOString|toLocaleString|toLocaleTimeString|toTimeString|toUTCString|toJSON)\s*\(\s*[^()]*\)|\bnew\s+Date\s*\(\s*\)\s*(?=[}+])|\bDate\s*\(\s*\)\s*(?=[}+])/g)) {
      const end = m.index + m[0].length;
      const after = code.slice(end, end + 50);
      if (/^\s*\.\s*(?:replace|replaceAll|slice|substring|substr|split|match)\s*\(/.test(after)) continue;
      const line = lineOf(m.index);
      const stmt = idx.span(line, line + 1);
      if (/\.replace(?:All)?\s*\(\s*(?:\/[^/]*:|['"]:)/.test(stmt)) continue;
      const lt = idx.lineText(line);
      const inName = /\$\{[^}]*\}[^`'"\n]*\.(?:json|log|txt|csv|md|html|png|jpe?g|zip|tar|gz|sql|bak|db|xml|ya?ml|pdf|webm|mp4|har|dump|out|err|tmp)\b|\+\s*['"`]\.(?:json|log|txt|csv|md|html|png|jpe?g|zip|tar|gz|sql|bak|db|xml|ya?ml|pdf|webm|mp4|har|dump|out|err|tmp)['"`]/.test(lt);
      const sink = /\b(?:writeFile|writeFileSync|appendFile|appendFileSync|createWriteStream|mkdir|mkdirSync|copyFile|copyFileSync|rename|renameSync|open|openSync|path\.join|path\.resolve|join\(|resolve\(|screenshot|saveAs|download)\b/.test(stmt) || /\b(?:const|let|var)\s+\w*(?:file|path|name|dir|dest|output|out|log|backup|report|snapshot|dump|archive)\w*\s*=/i.test(lt);
      if (!inName || !sink) continue;
      if (m[1] === "toJSON" && !/Date/.test(lt)) continue;
      ctx.report({ rule: "js/timestamp-filename", file: f.path, line, severity: isTest ? "warn" : "error", message: `A file name is built from ${m[1] ? m[1] + "()" : "a Date"}, which contains ":"${/^toLocale/.test(m[1] || "") ? ' (and "/" in many locales)' : ""}. Windows cannot create that file.`, fix: 'new Date().toISOString().replace(/[:.]/g, "-")', snippet: lt.trim() });
    }
    if (nodeSide && !isTest) {
      const pinned = ga && attrsFor(ga, "x.txt").eol === "lf";
      if (!pinned) {
        const textVars = /* @__PURE__ */ new Set();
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
        if (chain) hit = { index: chain.index, what: chain[2] || "newline" };
        if (!hit) {
          for (const v of textVars) {
            const m = new RegExp("(?<![\\w.$])" + v + "\\s*\\.\\s*split\\s*\\(\\s*([\"'`]\\\\n[\"'`]|os\\.EOL|EOL)\\s*\\)").exec(code);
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
            rule: "js/eol-split",
            file: f.path,
            line,
            message: eol ? 'File content is split on os.EOL. On Windows that is "\\r\\n", which never matches a file saved with LF endings.' : 'File content is split on "\\n". A file with CRLF endings (common on a Windows checkout) leaves "\\r" at the end of each line.',
            fix: ".split(/\\r?\\n/)",
            snippet: idx.lineText(line).trim()
          });
        }
      }
    }
  }
}

// src/core/rules/python.js
var python_exports = {};
__export(python_exports, {
  posix: () => posix,
  rules: () => rules8,
  run: () => run8
});
var rules8 = [
  defineRule({
    id: "py/open-encoding",
    title: "Text file opened without an encoding",
    breaks: [WINDOWS],
    severity: "warn",
    summary: "Before Python 3.15, open() without encoding= uses the system locale: UTF-8 on macOS and Linux, a legacy code page such as cp1252 on Windows. The same file reads differently, or not at all.",
    symptoms: ["UnicodeDecodeError: 'charmap' codec can't decode byte", "UnicodeEncodeError: 'charmap' codec can't encode character", "UnicodeDecodeError: 'cp950' codec can't decode", "UnicodeDecodeError: 'gbk' codec can't decode byte", "cp1252"],
    fix: 'Pass encoding="utf-8" (use "utf-8-sig" to tolerate a BOM).',
    refs: ["https://peps.python.org/pep-0597/", "https://peps.python.org/pep-0686/", "https://docs.python.org/3/library/functions.html#open"]
  }),
  defineRule({
    id: "py/csv-newline",
    title: 'CSV file opened for writing without newline=""',
    breaks: [WINDOWS],
    summary: "The csv module writes \\r\\n itself. On Windows, text mode then turns the \\n into \\r\\n again, and every row is followed by a blank line.",
    symptoms: ["blank line between rows in csv", "extra blank rows in CSV on Windows", "\\r\\r\\n"],
    fix: 'open(path, "w", newline="", encoding="utf-8")',
    refs: ["https://docs.python.org/3/library/csv.html#id4"]
  }),
  defineRule({
    id: "py/platform-import",
    title: "Module that exists on one operating system is imported unconditionally",
    breaks: ALL_OS,
    summary: "fcntl, pwd, grp, termios, resource and curses do not exist on Windows. winreg, msvcrt and winsound exist only there. A top-level import makes the whole module fail to load on the other side.",
    patterns: [/No module named '(?:fcntl|pwd|grp|termios|tty|pty|resource|syslog|_curses|readline|winreg|msvcrt|winsound|win32\w+|pywintypes|pythoncom)'/],
    symptoms: ["ModuleNotFoundError: No module named 'fcntl'", "ModuleNotFoundError: No module named 'pwd'", "ModuleNotFoundError: No module named 'termios'", "ModuleNotFoundError: No module named 'resource'", "ModuleNotFoundError: No module named '_curses'", "ModuleNotFoundError: No module named 'winreg'", "ModuleNotFoundError: No module named 'msvcrt'", "ModuleNotFoundError: No module named 'grp'", "No module named 'readline'", "ModuleNotFoundError: No module named 'win32api'"],
    fix: 'Import it inside `if sys.platform == "win32":` (or `!=`), or inside try/except ImportError with a fallback.',
    refs: ["https://docs.python.org/3/library/unix.html", "https://docs.python.org/3/library/windows.html"]
  }),
  defineRule({
    id: "py/posix-only-api",
    title: "os or signal function that does not exist on every OS",
    breaks: [WINDOWS],
    summary: "os.fork, os.getuid, os.uname, os.killpg, signal.SIGKILL and signal.alarm are missing on Windows, and loop.add_signal_handler raises NotImplementedError there. os.startfile is missing everywhere else.",
    patterns: [/module 'os' has no attribute '(?:fork|forkpty|getuid|geteuid|getgid|getegid|uname|killpg|setsid|getpgid|chown|mkfifo|startfile|sched_getaffinity|WNOHANG)'/, /module 'signal' has no attribute 'SIG[A-Z0-9]+'/],
    symptoms: ["AttributeError: module 'os' has no attribute 'fork'", "AttributeError: module 'os' has no attribute 'getuid'", "AttributeError: module 'os' has no attribute 'uname'", "AttributeError: module 'signal' has no attribute 'SIGKILL'", "AttributeError: module 'signal' has no attribute 'SIGALRM'", "AttributeError: module 'os' has no attribute 'startfile'", "AttributeError: module 'os' has no attribute 'killpg'", "NotImplementedError", "AttributeError: module 'os' has no attribute 'sched_getaffinity'", "AttributeError: module 'os' has no attribute 'geteuid'"],
    fix: "Guard it with sys.platform, or use a portable equivalent (platform.uname(), getpass.getuser(), subprocess, process.terminate()).",
    refs: ["https://docs.python.org/3/library/os.html#process-parameters", "https://docs.python.org/3/library/signal.html#signal.SIGKILL", "https://docs.python.org/3/library/asyncio-platforms.html#windows"]
  }),
  defineRule({
    id: "py/strftime-flag",
    title: "strftime format uses a platform-specific flag",
    breaks: [WINDOWS],
    summary: '"%-d" (no zero padding) is a glibc and BSD extension that the Windows C runtime rejects. Windows spells it "%#d", which Linux and macOS accept but ignore, so the zero stays there.',
    symptoms: ["ValueError: Invalid format string"],
    fix: 'Format the number yourself: f"{d.day}", or str(d.day).',
    refs: ["https://docs.python.org/3/library/datetime.html#strftime-and-strptime-behavior"]
  }),
  defineRule({
    id: "py/interpreter-name",
    title: "Python or pip is started by a hard-coded command name",
    breaks: ALL_OS,
    severity: "warn",
    summary: 'There is no "python3" on a standard Windows install and no "python" on macOS or most Linux systems. Either way it may also be a different interpreter than the one running the script.',
    symptoms: ["FileNotFoundError: [WinError 2] The system cannot find the file specified", "FileNotFoundError: [Errno 2] No such file or directory: 'python'", "'python3' is not recognized as an internal or external command", "Python was not found; run without arguments to install from the Microsoft Store", "python: command not found"],
    fix: 'Use sys.executable: subprocess.run([sys.executable, "-m", "pip", ...]).',
    refs: ["https://docs.python.org/3/library/sys.html#sys.executable"]
  }),
  defineRule({
    id: "py/shell-command",
    title: "Subprocess runs a command that exists on one OS only",
    breaks: ALL_OS,
    summary: 'os.system("clear"), subprocess.run(["rm", "-rf", ...]) and os.system("cls") each work on some operating systems and not on others.',
    symptoms: ["'clear' is not recognized as an internal or external command", "'rm' is not recognized as an internal or external command", "'ls' is not recognized as an internal or external command", "sh: 1: cls: not found", "sh: cls: command not found", "FileNotFoundError: [WinError 2] The system cannot find the file specified", "FileNotFoundError: [Errno 2] No such file or directory: 'open'"],
    fix: "Use the standard library instead: shutil.rmtree, shutil.copy, os.makedirs(exist_ok=True), shutil.which, webbrowser.open. Or branch on sys.platform.",
    refs: ["https://docs.python.org/3/library/shutil.html", "https://docs.python.org/3/library/subprocess.html#subprocess.run"]
  }),
  defineRule({
    id: "py/subprocess-string",
    title: "subprocess is given a command as one string",
    breaks: [MACOS, LINUX],
    summary: 'subprocess.run("git status") works on Windows, where the string is the command line. On macOS and Linux, without shell=True, the whole string is taken as the name of the program.',
    symptoms: ["FileNotFoundError: [Errno 2] No such file or directory: 'git status'", "FileNotFoundError: [Errno 2] No such file or directory: 'pip install", "No such file or directory: 'python "],
    fix: 'Pass a list: subprocess.run(["git", "status"]).',
    refs: ["https://docs.python.org/3/library/subprocess.html#popen-constructor"]
  }),
  defineRule({
    id: "py/exec-shell-syntax",
    title: "Shell command string uses Unix shell syntax",
    breaks: [WINDOWS],
    summary: "os.system() and shell=True hand the string to /bin/sh on macOS and Linux and to cmd.exe on Windows. cmd.exe does not understand single quotes, $VAR, $(command), NAME=value prefixes or /dev/null.",
    symptoms: ["error: pathspec '", "did not match any file(s) known to git", "The system cannot find the path specified."],
    fix: 'Pass a list without shell=True, so no shell is involved: subprocess.run(["git", "commit", "-m", message]).',
    refs: ["https://docs.python.org/3/library/subprocess.html#frequently-used-arguments", "https://docs.python.org/3/library/subprocess.html#converting-an-argument-sequence-to-a-string-on-windows"]
  }),
  defineRule({
    id: "py/env-var",
    title: "Environment variable that only exists on some operating systems",
    breaks: ALL_OS,
    summary: 'HOME, USER, TMPDIR and PWD are not set in cmd.exe or PowerShell. USERPROFILE, APPDATA, TEMP and USERNAME are not set on macOS or Linux. os.environ["HOME"] raises KeyError on the other side.',
    patterns: [/KeyError: '(?:HOME|USER|LOGNAME|TMPDIR|PWD|USERPROFILE|APPDATA|LOCALAPPDATA|USERNAME|TEMP)'/],
    symptoms: ["KeyError: 'HOME'", "KeyError: 'USER'", "KeyError: 'USERPROFILE'", "KeyError: 'APPDATA'", "KeyError: 'TMPDIR'", "KeyError: 'USERNAME'", "KeyError: 'LOCALAPPDATA'", "expected str, bytes or os.PathLike object, not NoneType"],
    fix: "Use Path.home(), getpass.getuser(), tempfile.gettempdir() and os.getcwd().",
    refs: ["https://docs.python.org/3/library/pathlib.html#pathlib.Path.home", "https://docs.python.org/3/library/getpass.html#getpass.getuser", "https://docs.python.org/3/library/tempfile.html#tempfile.gettempdir"]
  }),
  defineRule({
    id: "py/hardcoded-path",
    title: "Unix-only path is hard-coded",
    breaks: [WINDOWS],
    severity: "warn",
    summary: "/tmp and /dev/null do not exist on Windows.",
    symptoms: ["FileNotFoundError: [Errno 2] No such file or directory: '/tmp/", "No such file or directory: '/dev/null'"],
    fix: "Use tempfile.gettempdir() or tempfile.mkdtemp() for temp files, and os.devnull or subprocess.DEVNULL instead of /dev/null.",
    refs: ["https://docs.python.org/3/library/tempfile.html", "https://docs.python.org/3/library/os.html#os.devnull"]
  }),
  defineRule({
    id: "py/path-separator",
    title: 'Real file path is split or matched on "/"',
    breaks: [WINDOWS],
    severity: "warn",
    summary: '__file__, os.getcwd() and os.path functions return backslash paths on Windows. Splitting them on "/" returns the whole path as one piece there.',
    symptoms: [],
    fix: "Use os.path.basename / os.path.dirname, or pathlib: Path(p).name, .parent, .parts.",
    refs: ["https://docs.python.org/3/library/pathlib.html#accessing-individual-parts", "https://docs.python.org/3/library/os.path.html"]
  }),
  defineRule({
    id: "py/backslash-path",
    title: "Path is written with backslashes",
    breaks: [MACOS, LINUX],
    summary: 'A backslash separates folders on Windows only. On macOS and Linux "data\\\\raw\\\\x.csv" is one file name.',
    symptoms: ["FileNotFoundError: [Errno 2] No such file or directory: 'data\\\\", "No such file or directory: '.\\\\"],
    fix: 'Use forward slashes, which Windows accepts too, or pathlib: Path("data") / "raw" / "x.csv".',
    refs: ["https://docs.python.org/3/library/pathlib.html"]
  }),
  defineRule({
    id: "py/multiprocessing-guard",
    title: 'Processes are started at import time, outside `if __name__ == "__main__":`',
    breaks: [WINDOWS, MACOS],
    summary: "Windows and macOS start worker processes by importing the script again. Without the guard each worker starts more workers. Linux moved away from fork as its default in Python 3.14, so it is affected too.",
    symptoms: ["RuntimeError: An attempt has been made to start a new process before the current process has finished its bootstrapping phase", "freeze_support()", "BrokenProcessPool"],
    fix: 'Move the code that creates Pool, Process or ProcessPoolExecutor under `if __name__ == "__main__":`.',
    refs: ["https://docs.python.org/3/library/multiprocessing.html#the-spawn-and-forkserver-start-methods", "https://docs.python.org/3/whatsnew/3.14.html#multiprocessing"]
  }),
  defineRule({
    id: "py/timestamp-filename",
    title: "File name is built from a timestamp that contains colons",
    breaks: [WINDOWS],
    summary: 'datetime.now().isoformat() and str(datetime.now()) contain ":". A colon is not allowed in a Windows file name.',
    symptoms: ["OSError: [Errno 22] Invalid argument", "[WinError 123] The filename, directory name, or volume label syntax is incorrect"],
    fix: 'Use strftime("%Y-%m-%d_%H-%M-%S").',
    refs: ["https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file#naming-conventions"]
  }),
  defineRule({
    id: "py/locale-name",
    title: "Locale is set by a Unix-style name",
    breaks: [WINDOWS],
    severity: "warn",
    summary: 'locale.setlocale(locale.LC_ALL, "en_US.UTF-8") uses a POSIX locale name. Windows names locales differently, and slim Linux images often do not have that locale installed.',
    symptoms: ["locale.Error: unsupported locale setting"],
    fix: `Use locale.setlocale(locale.LC_ALL, "") for the user's default, wrap it in try/except locale.Error, or format with Babel.`,
    refs: ["https://docs.python.org/3/library/locale.html#locale.setlocale"]
  })
];
var UNIX_MODULES = /* @__PURE__ */ new Set(["fcntl", "pwd", "grp", "termios", "tty", "pty", "resource", "syslog", "posix", "spwd", "crypt", "nis", "ossaudiodev", "readline", "curses", "posixpath_only"]);
var WIN_MODULES = /* @__PURE__ */ new Set(["winreg", "_winreg", "msvcrt", "winsound", "_winapi", "nt", "win32api", "win32con", "win32gui", "win32com", "pythoncom", "pywintypes", "win32file", "win32process", "win32service", "win32serviceutil", "win32event", "win32clipboard", "win32pipe", "win32security", "win32print", "win32ui", "winerror", "wmi", "win32timezone", "win32crypt", "win32job", "win32net", "win32pdh", "win32ts"]);
var MAC_MODULES = /* @__PURE__ */ new Set(["AppKit", "Foundation", "Quartz", "CoreFoundation", "objc", "Cocoa", "CoreServices", "rumps", "ScriptingBridge"]);
var OS_POSIX_FUNCS = "fork|forkpty|getuid|geteuid|getgid|getegid|getgroups|setuid|seteuid|setgid|setegid|setsid|getsid|getpgid|getpgrp|setpgid|setpgrp|killpg|uname|mkfifo|mknod|chown|lchown|fchown|chroot|nice|getloadavg|sysconf|confstr|ttyname|openpty|getresuid|getresgid|initgroups|wait3|wait4|WNOHANG|getppid_unused";
var OS_LINUX_FUNCS = "sched_getaffinity|sched_setaffinity|posix_fadvise|memfd_create|eventfd|pipe2|getrandom_unused|setns|unshare";
var SIGNALS = "SIGKILL|SIGALRM|SIGUSR1|SIGUSR2|SIGHUP|SIGQUIT|SIGSTOP|SIGTSTP|SIGCONT|SIGCHLD|SIGPIPE|SIGWINCH|SIGBUS|SIGTTIN|SIGTTOU|SIGVTALRM|SIGPROF";
var PY_UNIX_ENV = dict({
  HOME: ["Path.home()", /USERPROFILE|expanduser|Path\.home|HOMEPATH/],
  USER: ["getpass.getuser()", /USERNAME|getuser|LOGNAME/],
  LOGNAME: ["getpass.getuser()", /USERNAME|getuser|\bUSER\b/],
  TMPDIR: ["tempfile.gettempdir()", /\bTEMP\b|\bTMP\b|gettempdir/],
  PWD: ["os.getcwd()", /getcwd|\bCD\b/]
});
var PY_WIN_ENV = dict({
  USERPROFILE: ["Path.home()", /\bHOME\b|expanduser|Path\.home/],
  APPDATA: ["the platformdirs package", /XDG_|\bHOME\b|expanduser|Library/],
  LOCALAPPDATA: ["the platformdirs package", /XDG_|\bHOME\b|expanduser|Library/],
  USERNAME: ["getpass.getuser()", /\bUSER\b|getuser|LOGNAME/],
  TEMP: ["tempfile.gettempdir()", /TMPDIR|gettempdir/],
  HOMEDRIVE: ["Path.home()", /\bHOME\b|expanduser/],
  HOMEPATH: ["Path.home()", /\bHOME\b|expanduser/],
  PROGRAMFILES: ["a sys.platform check", /never-matches/],
  ProgramFiles: ["a sys.platform check", /never-matches/],
  SYSTEMROOT: ["a sys.platform check", /never-matches/],
  SystemRoot: ["a sys.platform check", /never-matches/],
  COMPUTERNAME: ["socket.gethostname()", /gethostname|HOSTNAME/]
});
var PLATFORM_FILE = /(^|[/_.-])(win|win32|windows|nt|posix|unix|linux|darwin|macos|osx|mac|bsd|freebsd|android|cygwin|wsl)([/_.-]|$)/i;
function classify(name) {
  if (!name || /^(?:python3?|pip3?|py)$/i.test(name)) return null;
  return classifyTaskCommand(name);
}
var PY_FIX = Object.assign(/* @__PURE__ */ Object.create(null), {
  rm: "shutil.rmtree(path) or os.remove(path)",
  cp: "shutil.copy2 or shutil.copytree",
  mv: "shutil.move",
  mkdir: "os.makedirs(path, exist_ok=True)",
  ls: "os.listdir or pathlib.Path.iterdir",
  cat: 'pathlib.Path(path).read_text(encoding="utf-8")',
  touch: "pathlib.Path(path).touch()",
  which: "shutil.which",
  clear: 'print("\\033c", end="") or the rich library',
  cls: 'print("\\033c", end="") or the rich library',
  open: "webbrowser.open (URLs) or a platform branch",
  "xdg-open": "webbrowser.open (URLs) or a platform branch",
  start: "webbrowser.open (URLs) or os.startfile behind a platform check",
  pause: 'input("Press Enter to continue...")',
  sleep: "time.sleep",
  kill: "process.terminate() or os.kill behind a platform check",
  taskkill: "process.terminate() or the psutil library",
  chmod: "os.chmod",
  grep: "the re module",
  unzip: "zipfile or shutil.unpack_archive",
  tar: "tarfile or shutil.unpack_archive",
  pwd: "os.getcwd()",
  whoami: "getpass.getuser()"
});
async function run8(ctx) {
  const { repo } = ctx;
  let utf8Default = false;
  if (repo.has("pyproject.toml")) {
    const t = await repo.text("pyproject.toml") || "";
    const m = /requires-python\s*=\s*["']\s*>=\s*3\.(\d+)/.exec(t);
    if (m && Number(m[1]) >= 15) utf8Default = true;
  }
  const encodingHits = [];
  for (const f of repo.sources((p) => PY_EXT.test(p) && !isFixturePath(p))) {
    const src = await repo.source(f.path, "py");
    if (!src) continue;
    const { code, idx } = src;
    if (code.length > 6e5) continue;
    const isTest = isTestPath(f.path);
    const lineOf = (o) => idx.pos(o).line;
    const guarded = (line, radius = 6) => guardedNearby(idx, line, radius, PY_PLATFORM_GUARD) || enclosing(idx, line, OS_WORDS) !== null;
    const platformFile = PLATFORM_FILE.test(f.path);
    const lineStartOf = (o) => code.lastIndexOf("\n", o - 1) + 1;
    if (!utf8Default) {
      let count = 0;
      let first = null;
      for (const m of code.matchAll(/(?<![\w.])(?:io\.)?open\s*\(/g)) {
        const open = m.index + m[0].length - 1;
        const close = matchBracket(code, open);
        if (close === -1) continue;
        const args = splitArgs(code.slice(open + 1, close));
        if (!args.length || args.some((a) => /^\*\*/.test(a))) continue;
        if (args.some((a) => /^encoding\s*=/.test(a))) continue;
        const modeArg = args.find((a) => /^mode\s*=/.test(a))?.replace(/^mode\s*=\s*/, "") ?? (args[1] && !/^\w+\s*=/.test(args[1]) ? args[1] : null);
        if (modeArg != null) {
          const mode = literalValue(modeArg);
          if (mode == null || mode.includes("b")) continue;
        }
        if (args.length > 3 && !/^\w+\s*=/.test(args[3])) continue;
        if (/\bdef\s+$/.test(code.slice(Math.max(0, m.index - 6), m.index))) continue;
        if (/^\d+$/.test(args[0]) || /^(?:fd|fileno|sys\.std\w+\.fileno\(\))$/.test(args[0])) continue;
        count++;
        if (!first) first = { index: m.index, args };
      }
      for (const m of code.matchAll(/\.\s*(read_text|write_text)\s*\(/g)) {
        const open = m.index + m[0].length - 1;
        const close = matchBracket(code, open);
        if (close === -1) continue;
        const args = splitArgs(code.slice(open + 1, close));
        if (args.some((a) => /^encoding\s*=/.test(a) || /^\*\*/.test(a))) continue;
        if (m[1] === "read_text" && args.length >= 1 && !/^\w+\s*=/.test(args[0])) continue;
        if (m[1] === "write_text" && args.length >= 2 && !/^\w+\s*=/.test(args[1])) continue;
        count++;
        if (!first) first = { index: m.index, args };
      }
      if (first && !isTest) encodingHits.push({ file: f.path, line: lineOf(first.index), count, snippet: idx.lineText(lineOf(first.index)).trim() });
    }
    if (/\bcsv\b/.test(code) && /\b(?:writer|DictWriter)\s*\(/.test(code)) {
      for (const m of code.matchAll(/(?<![\w.])open\s*\(/g)) {
        const open = m.index + m[0].length - 1;
        const close = matchBracket(code, open);
        if (close === -1) continue;
        const args = splitArgs(code.slice(open + 1, close));
        if (args.some((a) => /^newline\s*=/.test(a) || /^\*\*/.test(a))) continue;
        const modeArg = args.find((a) => /^mode\s*=/.test(a))?.replace(/^mode\s*=\s*/, "") ?? args[1];
        const mode = modeArg ? literalValue(modeArg) : null;
        if (!mode || !/[wax+]/.test(mode) || mode.includes("b")) continue;
        const tail = code.slice(close + 1, close + 30);
        const asVar = /^\s*as\s+(\w+)/.exec(tail);
        const before = code.slice(lineStartOf(m.index), m.index);
        const assignVar = /(\w+)\s*=\s*$/.exec(before);
        const inline = /(?:csv\.)?(?:writer|DictWriter)\s*\(\s*$/.test(code.slice(Math.max(0, m.index - 24), m.index));
        const v = asVar ? asVar[1] : assignVar ? assignVar[1] : null;
        const line = lineOf(m.index);
        const window = idx.span(line, line + 25);
        if (inline || v && new RegExp("(?:csv\\.)?(?:writer|DictWriter)\\s*\\(\\s*" + v + "\\b").test(window)) {
          ctx.report({ rule: "py/csv-newline", file: f.path, line, severity: isTest ? "warn" : "error", message: 'This file is written with the csv module but opened without newline="". On Windows every row is followed by an empty row.', fix: `open(${truncate(args[0], 30)}, "${mode}", newline="", encoding="utf-8")`, snippet: idx.lineText(line).trim() });
        }
      }
    }
    if (!platformFile) {
      for (const m of code.matchAll(/^(?:import\s+([\w.]+(?:\s*,\s*[\w.]+)*)|from\s+([\w.]+)\s+import\b)/gm)) {
        const names = m[1] ? m[1].split(",").map((s) => s.trim().split(/\s+as\s+/)[0].split(".")[0]) : [m[2].split(".")[0]];
        for (const name of names) {
          const unix = UNIX_MODULES.has(name);
          const win = WIN_MODULES.has(name);
          const mac = MAC_MODULES.has(name);
          if (!unix && !win && !mac) continue;
          const line = lineOf(m.index);
          const head = code.slice(0, m.index);
          if (/(?:sys\.platform|os\.name|platform\.system\(\))[^\n]*\n\s+(?:raise|sys\.exit|exit|quit|pytest\.skip|pytestmark|return)\b/.test(head) || /pytest\.importorskip|pytestmark\s*=\s*pytest\.mark\.skipif/.test(head)) continue;
          ctx.report({
            rule: "py/platform-import",
            file: f.path,
            line,
            breaks: unix ? [WINDOWS] : win ? [MACOS, LINUX] : [WINDOWS, LINUX],
            severity: isTest ? "warn" : "error",
            message: unix ? `"${name}" does not exist on Windows. This top-level import makes the whole module fail to load there.` : win ? `"${name}" only exists on Windows. This top-level import makes the whole module fail to load on macOS and Linux.` : `"${name}" only exists on macOS. This top-level import makes the whole module fail to load elsewhere.`,
            fix: unix ? `if sys.platform != "win32":
    import ${name}` : win ? `if sys.platform == "win32":
    import ${name}` : `if sys.platform == "darwin":
    import ${name}`,
            snippet: idx.lineText(line).trim()
          });
        }
      }
    }
    if (!platformFile) {
      const seenApi = /* @__PURE__ */ new Set();
      const seenLine = /* @__PURE__ */ new Set();
      const apiRe = new RegExp("\\bos\\.(" + OS_POSIX_FUNCS + ")\\b|\\bos\\.(" + OS_LINUX_FUNCS + ")\\b|\\bos\\.(startfile)\\b|\\bsignal\\.(" + SIGNALS + "|alarm|pause|setitimer|pthread_kill|sigwait)\\b|\\.(add_signal_handler|remove_signal_handler)\\s*\\(", "g");
      for (const m of code.matchAll(apiRe)) {
        const api = m[1] ? "os." + m[1] : m[2] ? "os." + m[2] : m[3] ? "os." + m[3] : m[4] ? "signal." + m[4] : "loop." + m[5];
        if (seenApi.has(api)) continue;
        const line = lineOf(m.index);
        if (seenLine.has(line) || guarded(line, 8)) continue;
        const around = idx.span(line - 6, line + 6);
        if (/except\s*\(?[^:\n]*(?:AttributeError|NotImplementedError|OSError|Exception)|getattr\s*\(\s*(?:os|signal)\b/.test(around)) continue;
        seenApi.add(api);
        seenLine.add(line);
        const breaks = m[2] ? [WINDOWS, MACOS] : m[3] ? [MACOS, LINUX] : [WINDOWS];
        ctx.report({
          rule: "py/posix-only-api",
          file: f.path,
          line,
          breaks,
          severity: isTest ? "warn" : "error",
          message: m[2] ? `${api} exists on Linux only.` : m[3] ? `${api} exists on Windows only.` : m[5] ? `${api}() is not implemented on Windows (it raises NotImplementedError).` : `${api} does not exist on Windows.`,
          snippet: idx.lineText(line).trim()
        });
      }
    }
    for (const m of code.matchAll(/strftime\s*\(\s*[rRfFbBuU]{0,2}(['"])((?:\\.|(?!\1).)*)\1/g)) {
      const fmt = m[2];
      const gnu = /%-[dmHIMSyjUWYe]/.exec(fmt);
      const win = /%#[dmHIMSyjUWYe]/.exec(fmt);
      if (!gnu && !win) continue;
      const line = lineOf(m.index);
      if (guarded(line, 4)) continue;
      ctx.report({
        rule: "py/strftime-flag",
        file: f.path,
        line,
        breaks: gnu ? [WINDOWS] : [MACOS, LINUX],
        severity: isTest || !gnu ? "warn" : "error",
        message: gnu ? `"${gnu[0]}" in a strftime format is not supported on Windows ("ValueError: Invalid format string").` : `"${win[0]}" in a strftime format drops the leading zero on Windows only. On macOS and Linux the zero stays.`,
        snippet: idx.lineText(line).trim()
      });
    }
    const subRe = /\b(?:subprocess\.(?:run|call|check_call|check_output|Popen|getoutput|getstatusoutput)|os\.(?:system|popen)|(?:asyncio\.)?create_subprocess_(?:exec|shell))\s*\(/g;
    for (const m of code.matchAll(subRe)) {
      const open = m.index + m[0].length - 1;
      const close = matchBracket(code, open);
      if (close === -1) continue;
      const args = splitArgs(code.slice(open + 1, close));
      if (!args.length) continue;
      const line = lineOf(m.index);
      let name = null;
      let shown = "";
      const a0 = args[0];
      const lit = literalValue(a0);
      if (lit != null) {
        const isExec = /create_subprocess_exec/.test(m[0]);
        const s = lit.trim().replace(/^(?:cd\s+\S+\s*(?:&&|;)\s*|sudo\s+)/, "");
        name = isExec ? s : (/^([A-Za-z0-9_.+-]+)/.exec(s) || [])[1] ?? null;
        shown = lit;
      } else if (/^\[/.test(a0)) {
        const inner = splitArgs(a0.slice(1, a0.lastIndexOf("]")));
        const firstLit = inner[0] ? literalValue(inner[0]) : null;
        if (firstLit != null && !/[\\/\s]/.test(firstLit)) {
          name = firstLit;
          shown = firstLit;
        }
      } else {
        const qm = /^[rRbBuUfF]{0,2}(['"])/.exec(a0);
        if (qm) {
          const start = qm[0].length - 1;
          const end = skipString(a0, start);
          if (end > start) {
            const s = a0.slice(start + 1, end).trim();
            name = (/^([A-Za-z0-9_.+-]+)(?=\s|$)/.exec(s) || [])[1] ?? null;
            shown = s;
          }
        }
      }
      if (!name) continue;
      const lower = name.toLowerCase();
      if (/^(python|python3|pip|pip3)$/.test(lower)) {
        if (isTest || guarded(line, 4) || /sys\.executable/.test(idx.span(line - 2, line + 2))) continue;
        ctx.report({
          rule: "py/interpreter-name",
          file: f.path,
          line,
          breaks: lower.endsWith("3") ? [WINDOWS] : [MACOS, LINUX],
          severity: isTest ? "info" : "warn",
          message: lower.endsWith("3") ? `"${name}" is started by name. A standard Windows install has no "${name}" command.` : `"${name}" is started by name. macOS and most Linux systems only have "${name}3", and it may not be the interpreter running this script.`,
          fix: lower.startsWith("pip") ? '[sys.executable, "-m", "pip", ...]' : "[sys.executable, ...]",
          snippet: idx.lineText(line).trim()
        });
        continue;
      }
      const cls = classify(name);
      if (!cls || guarded(line, 7) || platformFile) continue;
      const fix = PY_FIX[lower];
      ctx.report({
        rule: "py/shell-command",
        file: f.path,
        line,
        breaks: cls.breaks,
        severity: isTest ? "warn" : "error",
        message: `${m[0].replace(/\s*\($/, "")}(${truncate(JSON.stringify(shown), 40)}) runs "${name}", which exists on ${cls.only} only.`,
        fix: fix ? `Use ${fix}.` : void 0,
        snippet: idx.lineText(line).trim()
      });
    }
    for (const m of code.matchAll(/\b(?:subprocess\.(run|call|check_call|check_output|Popen|getoutput|getstatusoutput)|os\.(system|popen)|(?:asyncio\.)?create_subprocess_(shell))\s*\(/g)) {
      const open = m.index + m[0].length - 1;
      const close = matchBracket(code, open);
      if (close === -1) continue;
      const args = splitArgs(code.slice(open + 1, close));
      if (!args.length) continue;
      const lit = literalValue(args[0]);
      if (lit == null) continue;
      const isF = /^[rRbBuU]?[fF]/.test(args[0].trim());
      const text = isF ? lit.replace(/\{\{|\}\}/g, "").replace(/\{[^{}]*\}/g, "X") : lit;
      const line = lineOf(m.index);
      const shellKw = args.find((a) => /^shell\s*=/.test(a));
      const viaShell = !!(m[2] || m[3] || m[1] === "getoutput" || m[1] === "getstatusoutput" || shellKw && /=\s*True\b/.test(shellKw));
      if (!viaShell && !shellKw && m[1] && /\S\s+\S/.test(text.trim()) && !args.some((a) => /^\*\*/.test(a))) {
        if (!guarded(line, 5) && !platformFile) {
          const parts = text.trim().split(/\s+/);
          ctx.report({
            rule: "py/subprocess-string",
            file: f.path,
            line,
            severity: isTest ? "warn" : "error",
            message: `subprocess.${m[1]}("${truncate(text.trim(), 40)}") passes the command as one string without shell=True. Windows accepts that. macOS and Linux look for a program literally named "${truncate(text.trim(), 30)}".`,
            fix: parts.length <= 6 && !isF ? `subprocess.${m[1]}([${parts.map((p) => JSON.stringify(p)).join(", ")}])` : "Pass the command as a list of arguments.",
            snippet: idx.lineText(line).trim()
          });
        }
        continue;
      }
      if (viaShell && !guarded(line, 6) && !platformFile) {
        const { reasons, severe } = shellSyntaxProblems(text);
        if (reasons.length) {
          ctx.report({
            rule: "py/exec-shell-syntax",
            file: f.path,
            line,
            severity: severe && !isTest ? "error" : "warn",
            message: `This string goes through cmd.exe on Windows: ${reasons.slice(0, 2).join("; ")}.`,
            snippet: idx.lineText(line).trim()
          });
        }
      }
    }
    if (!platformFile) {
      const seenVar = /* @__PURE__ */ new Set();
      for (const m of code.matchAll(/\bos\.environ\s*\[\s*(['"])(\w+)\1\s*\]|\bos\.(?:getenv|environ\.get)\s*\(\s*(['"])(\w+)\3\s*([,)])/g)) {
        const name = m[2] || m[4];
        const unix = PY_UNIX_ENV[name];
        const win = PY_WIN_ENV[name];
        if (!unix && !win || seenVar.has(name)) continue;
        const subscript = !!m[2];
        if (!subscript && m[5] === ",") continue;
        if (isTest) continue;
        if (win && !subscript) continue;
        const line = lineOf(m.index);
        const after = code.slice(m.index + m[0].length, m.index + m[0].length + 12);
        if (/^\s*(?:=(?!=)|\bor\b)/.test(after)) continue;
        const stmt = idx.span(line - 1, line + 1).replace(m[0], "");
        const [use, peer] = unix || win;
        if (peer.test(stmt) || guarded(line, 5)) continue;
        const around = idx.span(line - 5, line + 5);
        if (/except\s*\(?[^:\n]*(?:KeyError|Exception)|['"]\s*in\s+os\.environ/.test(around)) continue;
        seenVar.add(name);
        ctx.report({
          rule: "py/env-var",
          file: f.path,
          line,
          breaks: unix ? [WINDOWS] : [MACOS, LINUX],
          severity: isTest ? "info" : subscript ? "error" : "warn",
          message: unix ? subscript ? `os.environ["${name}"] raises KeyError on Windows: ${name} is not set in cmd.exe or PowerShell.` : `${name} is not set in cmd.exe or PowerShell, so this returns None on Windows.` : subscript ? `os.environ["${name}"] raises KeyError on macOS and Linux: ${name} only exists on Windows.` : `${name} only exists on Windows, so this returns None on macOS and Linux.`,
          fix: `Use ${use}.`,
          snippet: idx.lineText(line).trim()
        });
      }
    }
    if (!platformFile) {
      const seenPath = /* @__PURE__ */ new Set();
      for (const m of code.matchAll(/(['"])(\/tmp(?:\/[^'"\n]*)?|\/var\/tmp(?:\/[^'"\n]*)?|\/dev\/null)\1/g)) {
        const p = m[2];
        const kind = p === "/dev/null" ? "null" : "tmp";
        const line = lineOf(m.index);
        if (isTest || seenPath.has(kind) || guarded(line, 6)) continue;
        if (/exists\s*\(|is_dir\s*\(|isdir\s*\(|isfile\s*\(|is_file\s*\(|\.access\s*\(/.test(idx.lineText(line))) continue;
        seenPath.add(kind);
        ctx.report({
          rule: "py/hardcoded-path",
          file: f.path,
          line,
          severity: isTest ? "info" : "warn",
          message: kind === "null" ? '"/dev/null" does not exist on Windows.' : `"${truncate(p, 40)}" does not exist on Windows (Python resolves it to C:\\tmp, which is usually missing).`,
          fix: kind === "null" ? "Use os.devnull, or subprocess.DEVNULL for child processes." : "Use tempfile.gettempdir(), tempfile.mkdtemp() or tempfile.NamedTemporaryFile().",
          snippet: idx.lineText(line).trim()
        });
      }
    }
    if (!platformFile) {
      const seenSep = /* @__PURE__ */ new Set();
      for (const m of code.matchAll(/(__file__|os\.getcwd\(\)|os\.path\.(?:abspath|realpath|dirname|join|expanduser|normpath)\((?:[^()\n]|\([^()\n]*\))*\))\s*\.\s*(split|rsplit|rpartition|partition|rfind|find|rindex|index|endswith|startswith)\s*\(\s*(['"])([^'"\n]*\/[^'"\n]*)\3/g)) {
        const line = lineOf(m.index);
        if (seenSep.has(m[2]) || guarded(line, 4)) continue;
        if (/\.replace\s*\(\s*(?:os\.sep|['"]\\\\['"])|as_posix/.test(idx.lineText(line))) continue;
        seenSep.add(m[2]);
        ctx.report({
          rule: "py/path-separator",
          file: f.path,
          line,
          severity: isTest ? "info" : "warn",
          message: `${truncate(m[1], 30)}.${m[2]}("${m[4]}") assumes "/" separators. On Windows this path uses backslashes, so nothing is split.`,
          fix: "os.path.basename(p), os.path.dirname(p) or Path(p).parts",
          snippet: idx.lineText(line).trim()
        });
      }
    }
    if (!platformFile) {
      const fm = /\b(?:set_start_method|get_context)\s*\(\s*(['"])(fork|forkserver)\1/.exec(code);
      if (fm && !guarded(lineOf(fm.index), 8)) {
        const line = lineOf(fm.index);
        ctx.report({ rule: "py/posix-only-api", file: f.path, line, breaks: [WINDOWS], severity: isTest ? "warn" : "error", message: `The "${fm[2]}" start method does not exist on Windows (only "spawn" does). This raises ValueError there.`, snippet: idx.lineText(line).trim() });
      }
      const tz = /\btime\.tzset\s*\(/.exec(code);
      if (tz && !guarded(lineOf(tz.index), 8) && !/hasattr\s*\(\s*time\s*,\s*['"]tzset['"]/.test(code)) {
        const line = lineOf(tz.index);
        ctx.report({ rule: "py/posix-only-api", file: f.path, line, breaks: [WINDOWS], severity: isTest ? "warn" : "error", message: "time.tzset() does not exist on Windows.", snippet: idx.lineText(line).trim() });
      }
    }
    for (const m of code.matchAll(/(?<!\w)(?:open|Path|PurePath|read_csv|read_excel|read_json|read_parquet|to_csv|imread|imwrite|loadtxt|savetxt|listdir|makedirs|mkdir|exists|isfile|isdir|rmtree|copy|copyfile|move|glob|load|save|savefig|ZipFile)\s*\(\s*([rR]?)(['"])((?:\.{1,2}\\\\?|[\w-]+\\\\?)(?:[\w .-]+\\\\?)*[\w .-]+)\2/g)) {
      const raw = m[1] !== "";
      const body = m[3];
      const hasSep = raw ? /[\w.]\\[\w.]/.test(body) : /[\w.]\\\\[\w.]/.test(body);
      if (!hasSep) continue;
      const line = lineOf(m.index);
      if (guarded(line, 4)) continue;
      ctx.report({ rule: "py/backslash-path", file: f.path, line, severity: isTest ? "warn" : "error", message: `"${truncate(body, 50)}" uses backslashes as separators. On macOS and Linux that is one file name, and it is not found.`, fix: `"${body.replace(/\\\\?/g, "/")}"`, snippet: idx.lineText(line).trim() });
    }
    if (/multiprocessing|concurrent\.futures|ProcessPoolExecutor/.test(code)) {
      for (const m of code.matchAll(/^(?:with\s+)?(?:[\w.]+\s*=\s*)?(?:(?:multiprocessing|mp)\.)?(?:Pool|ProcessPoolExecutor|(?:concurrent\.)?futures\.ProcessPoolExecutor)\s*\(|^(?:[\w.]+\s*=\s*)?(?:(?:multiprocessing|mp)\.)?Process\s*\([^\n]*\)\s*\.start\s*\(|^\w+\.start\s*\(\s*\)/gm)) {
        if (indentAt(code, m.index) !== 0) continue;
        if (/^\w+\.start/.test(m[0])) {
          const v = m[0].split(".")[0];
          if (!new RegExp("^" + v + "\\s*=\\s*(?:(?:multiprocessing|mp)\\.)?Process\\s*\\(", "m").test(code)) continue;
        }
        const line = lineOf(m.index);
        ctx.report({ rule: "py/multiprocessing-guard", file: f.path, line, severity: isTest ? "warn" : "error", message: "A process pool or Process is started at the top level of the module. On Windows and macOS each worker imports the module again and starts its own workers.", snippet: idx.lineText(line).trim() });
        break;
      }
    }
    for (const m of code.matchAll(/\.isoformat\s*\(\s*\)|\bstr\s*\(\s*(?:datetime\.)?datetime\.(?:now|utcnow|today)\s*\([^)]*\)\s*\)|\{\s*(?:datetime\.)?datetime\.(?:now|utcnow)\s*\([^)]*\)\s*\}|\.strftime\s*\(\s*(['"])[^'"\n]*%[HMST]:[^'"\n]*\1\s*\)|\.strftime\s*\(\s*(['"])[^'"\n]*%[XcT][^'"\n]*\2\s*\)|\btime\.ctime\s*\(|\btime\.asctime\s*\(/g)) {
      const line = lineOf(m.index);
      const lt = idx.lineText(line);
      const stmt = idx.span(line, line + 1);
      if (/\.replace\s*\(\s*['"]:['"]|re\.sub\s*\(|translate\s*\(/.test(stmt)) continue;
      if (/\.isoformat\s*\(\s*\)\s*\[\s*:?\s*10\s*\]|\.date\s*\(\s*\)\s*\.isoformat|date\.today\s*\(\s*\)\s*\.isoformat/.test(lt)) continue;
      const inName = /\.(?:json|log|txt|csv|md|html|png|jpe?g|zip|tar|gz|sql|bak|db|xml|ya?ml|pdf|pkl|pickle|pt|pth|ckpt|h5|npy|npz|parquet|xlsx|out|err|tmp|wav|mp4)\b['"]/.test(lt);
      const sink = /(?<![\w.])(?:open|Path)\s*\(|os\.path\.join\s*\(|\.to_csv\s*\(|\.to_excel\s*\(|\.savefig\s*\(|\.save\s*\(|\bmakedirs\s*\(|\bmkdir\s*\(|\b\w*(?:file|path|name|dir|dest|output|log|backup|report|checkpoint|ckpt)\w*\s*=/i.test(lt);
      if (!inName || !sink) continue;
      ctx.report({ rule: "py/timestamp-filename", file: f.path, line, severity: isTest ? "warn" : "error", message: 'A file name is built from a timestamp that contains ":". Windows cannot create that file.', fix: 'datetime.now().strftime("%Y-%m-%d_%H-%M-%S")', snippet: lt.trim() });
    }
    for (const m of code.matchAll(/\bsetlocale\s*\(\s*[\w.]+\s*,\s*(['"])([a-z]{2,3}_[A-Z]{2}(?:\.[\w-]+)?)\1/g)) {
      const line = lineOf(m.index);
      const around = idx.span(line - 3, line + 4);
      if (guarded(line, 5) || /except\s*\(?[^:\n]*(?:locale\.Error|Exception)/.test(around)) continue;
      ctx.report({ rule: "py/locale-name", file: f.path, line, severity: isTest ? "info" : "warn", message: `setlocale(..., "${m[2]}") uses a POSIX locale name. Windows raises "unsupported locale setting", and so do slim Linux images without that locale.`, snippet: idx.lineText(line).trim() });
    }
  }
  if (encodingHits.length) {
    const calls = encodingHits.reduce((n, h2) => n + h2.count, 0);
    const h = encodingHits[0];
    ctx.report({
      rule: "py/open-encoding",
      file: h.file,
      line: h.line,
      message: encodingHits.length === 1 ? `${calls === 1 ? "A text file is" : `${calls} text files are`} opened without encoding=${calls === 1 ? "" : " (first one here)"}. On Windows (Python 3.14 and older) that means the local code page, not UTF-8.` : `${calls} text files are opened without encoding= across ${plural(encodingHits.length, "Python file")} (first one here). On Windows (Python 3.14 and older) that means the local code page, not UTF-8.`,
      fix: 'encoding="utf-8"',
      snippet: h.snippet,
      related: encodingHits.slice(1, 13).map((x) => `${x.file}:${x.line}`)
    });
  }
}

// src/core/rules/shell.js
var shell_exports = {};
__export(shell_exports, {
  rules: () => rules9,
  run: () => run9
});
var rules9 = [
  defineRule({
    id: "sh/sed-in-place",
    title: "sed -i is written for one flavour of sed",
    breaks: [MACOS, LINUX],
    summary: 'GNU sed (Linux) takes `sed -i "s/a/b/" file`. BSD sed (macOS) requires a backup suffix argument: `sed -i "" "s/a/b/" file`. Each form fails on the other system.',
    patterns: [/sed: 1: "[^"]*": (?:invalid command code|extra characters at the end|undefined label|command [a-z] expects)/, /sed: can't read s\//],
    symptoms: ['sed: 1: "', "invalid command code", "extra characters at the end of", "sed: can't read s/", "sed: -i may not be used with stdin", "undefined label", "backup files named -e", "sed: -e expression #1, char"],
    fix: 'Use the one form both accept, a suffix attached to -i: `sed -i.bak "s/a/b/" file && rm file.bak`. Or use `perl -pi -e`.',
    refs: ["https://www.gnu.org/software/sed/manual/sed.html#Command_002dLine-Options", "https://man.freebsd.org/cgi/man.cgi?query=sed"]
  }),
  defineRule({
    id: "sh/gnu-option",
    title: "Command uses an option that only GNU tools have",
    breaks: [MACOS],
    summary: "macOS ships BSD versions of grep, date, stat, head, find, xargs, cp and friends. They do not have grep -P, date -d, stat -c, head -n -1, find -printf, xargs -d or cp -t, and most of them accept no --long-option.",
    symptoms: ["grep: invalid option -- P", "date: illegal option -- d", "usage: date [-jnRu]", "stat: illegal option -- c", "head: illegal line count", "find: illegal option -- n", "find: -printf: unknown primary or operator", "xargs: illegal option -- d", "cp: illegal option -- t", "illegal option -- -", "mkdir: illegal option -- -", "rm: illegal option -- -"],
    fix: "Use the POSIX form both systems accept, or a tool that behaves the same everywhere (perl, python3, node).",
    refs: ["https://pubs.opengroup.org/onlinepubs/9799919799/idx/utilities.html", "https://www.gnu.org/software/coreutils/manual/coreutils.html"]
  }),
  defineRule({
    id: "sh/bsd-option",
    title: "Command uses an option that only BSD and macOS tools have",
    breaks: [LINUX],
    summary: 'date -v, date -j -f, stat -f "%z" and tail -r exist on macOS and the BSDs. GNU tools on Linux reject them or do something else.',
    symptoms: ["date: invalid option -- 'v'", "date: invalid option -- 'j'", "stat: cannot read file system information for '%", "tail: invalid option -- 'r'", "md5: command not found", "gsed: command not found"],
    fix: "Use the POSIX form both systems accept, or branch on `uname -s`.",
    refs: ["https://pubs.opengroup.org/onlinepubs/9799919799/idx/utilities.html", "https://man.freebsd.org/cgi/man.cgi?query=date"]
  }),
  defineRule({
    id: "sh/missing-command",
    title: "Command is not installed on every OS",
    breaks: [MACOS, LINUX],
    severity: "warn",
    summary: "timeout, nproc, tac, shuf, flock and setsid are GNU or Linux tools that macOS does not ship. pbcopy, osascript and `open` are macOS only.",
    symptoms: ["timeout: command not found", "nproc: command not found", "tac: command not found", "shuf: command not found", "flock: command not found", "pbcopy: command not found", "open: command not found", "wget: command not found", "setsid: command not found"],
    fix: "Use a portable alternative, or check with `command -v` and fall back.",
    refs: ["https://pubs.opengroup.org/onlinepubs/9799919799/idx/utilities.html"]
  }),
  defineRule({
    id: "sh/bash4-on-macos",
    title: "Script needs a newer bash than macOS has",
    breaks: [MACOS],
    summary: "The bash that ships with macOS is 3.2 (2007) and will stay there for licence reasons. Associative arrays, mapfile, ${var,,}, ${var^^}, &>>, |& and globstar all need bash 4 or later.",
    symptoms: ["declare: -A: invalid option", "mapfile: command not found", "readarray: command not found", "bad substitution", "syntax error near unexpected token `>'", "syntax error near unexpected token `&'", "shopt: globstar: invalid shell option name", "coproc: command not found", "wait: -n: invalid option", "local: -n: invalid option", "conditional binary operator expected"],
    fix: "Rewrite the line for bash 3.2 (tr for case changes, a while-read loop for mapfile), or switch the script to a language that is the same everywhere.",
    refs: ["https://www.gnu.org/software/bash/manual/bash.html#Arrays", "https://tiswww.case.edu/php/chet/bash/NEWS"]
  }),
  defineRule({
    id: "sh/bashism-in-sh",
    title: "bash syntax in a place that runs /bin/sh",
    breaks: [LINUX],
    summary: "On macOS /bin/sh is bash in disguise, so [[ ]], source, arrays and `set -o pipefail` work. On Debian and Ubuntu /bin/sh is dash, which has none of them and prints the -e of `echo -e` as text. npm scripts, Makefile recipes, Dockerfile RUN lines and #!/bin/sh scripts all use /bin/sh.",
    symptoms: ["[[: not found", "source: not found", 'Syntax error: "(" unexpected', "set: Illegal option -o pipefail", "Syntax error: redirection unexpected", "Bad substitution", "[: unexpected operator", "function: not found", "Syntax error: Bad fd number", "declare: not found", "pushd: not found", "let: not found"],
    fix: "Write POSIX sh ([ ] instead of [[ ]], `.` instead of source, printf instead of echo -e), or run the code with bash explicitly.",
    refs: ["https://wiki.ubuntu.com/DashAsBinSh", "https://pubs.opengroup.org/onlinepubs/9799919799/utilities/V3_chap02.html"]
  })
];
var PLATFORM_FILE2 = /(^|[/_.-])(linux|ubuntu|debian|centos|fedora|alpine|rhel|arch|archlinux|suse|gentoo|nixos|termux|darwin|macos|osx|mac|bsd|freebsd|netbsd|openbsd|android|wsl|windows|win|mingw|msys|cygwin|docker|container|apt|yum|dnf|pacman|brew|homebrew|macports|systemd|deb|rpm)([/_.-]|$)/i;
var NO_LONG_OPTIONS = /* @__PURE__ */ new Set(["cp", "mv", "rm", "mkdir", "rmdir", "ln", "chmod", "chown", "touch", "head", "tail", "cut", "tr", "wc", "du", "df", "sed", "date", "stat", "xargs", "tee", "basename", "dirname", "readlink", "install", "cat", "mktemp", "tac", "uniq", "nl", "paste", "fold", "expand", "realpath", "seq", "sleep", "env", "printenv", "hostname", "whoami", "id", "uname"]);
var MISSING_ON_LINUX = {
  pbcopy: "pbcopy is macOS only. On Linux use xclip or wl-copy.",
  pbpaste: "pbpaste is macOS only. On Linux use xclip or wl-paste.",
  osascript: "osascript is macOS only.",
  say: "say is macOS only.",
  defaults: "defaults is macOS only.",
  sw_vers: "sw_vers is macOS only. `uname -s` works on both.",
  open: "`open` is the macOS launcher. Linux uses xdg-open.",
  md5: "md5 is the BSD command. Linux has md5sum.",
  gsed: "gsed is the Homebrew name for GNU sed. On Linux it is just sed.",
  ggrep: "ggrep is the Homebrew name for GNU grep. On Linux it is just grep.",
  gdate: "gdate is the Homebrew name for GNU date. On Linux it is just date.",
  gstat: "gstat is the Homebrew name for GNU stat. On Linux it is just stat.",
  gtimeout: "gtimeout is the Homebrew name for GNU timeout. On Linux it is just timeout.",
  greadlink: "greadlink is the Homebrew name for GNU readlink. On Linux it is just readlink.",
  gfind: "gfind is the Homebrew name for GNU find. On Linux it is just find.",
  caffeinate: "caffeinate is macOS only.",
  launchctl: "launchctl is macOS only. Linux uses systemctl.",
  diskutil: "diskutil is macOS only.",
  mdfind: "mdfind is macOS only.",
  sips: "sips is macOS only."
};
var BASH4 = [
  [/(?:^|[\s;&|(])(?:declare|local|typeset|readonly|export)\s+-[a-zA-Z]*A\b/m, "associative arrays (declare -A)", "4.0"],
  [/(?:^|[\s;&|(])(?:mapfile|readarray)\s/m, "mapfile / readarray", "4.0"],
  [/\$\{(?:[A-Za-z_][\w[\]@*]*|\d+|[@*])(?:\^\^?|,,?)(?:[^}]*)?\}/, "case conversion (${var^^} or ${var,,})", "4.0"],
  [/\$\{[A-Za-z_][\w[\]@*]*@[QEPAaUuLKk]\}/, "parameter transformation (${var@Q})", "4.4"],
  [/&>>/, "the &>> redirect", "4.0"],
  [/\|&/, "the |& pipe", "4.0"],
  [/(?:^|[\s;&|(])coproc\s/m, "coproc", "4.0"],
  [/\bshopt\s+-s\s+(?:[\w\s]*\s)?(?:globstar|lastpipe|inherit_errexit|autocd|dirspell|checkjobs|globasciiranges|localvar_inherit|assoc_expand_once)\b/, "shopt -s globstar / lastpipe / inherit_errexit", "4.0"],
  [/(?:^|[\s;&|(])wait\s+-n\b/m, "wait -n", "4.3"],
  [/(?:^|[\s;&|(])(?:declare|local|typeset)\s+-[a-zA-Z]*n\s+\w/m, "name references (declare -n)", "4.3"],
  [/\$\{[A-Za-z_]\w*\[\s*-\d+\s*\]\}/, "negative array indexes", "4.3"],
  [/printf\s+(?:-v\s+\w+\s+)?["']%\([^)]*\)T/, 'printf "%(fmt)T" time format', "4.2"],
  [/\[\[\s+-v\s+\w/, "[[ -v var ]]", "4.2"],
  [/\$\{?(?:EPOCHSECONDS|EPOCHREALTIME|BASH_ARGV0)\b/, "$EPOCHSECONDS / $EPOCHREALTIME", "5.0"],
  [/;;&|;&\s*$/m, "case fall-through (;& or ;;&)", "4.0"],
  [/(?:^|[\s;&|(])read\s+(?:-\w+\s+)*-[a-zA-Z]*N\s/m, "read -N", "4.1"]
];
var BASHISMS = [
  [/(?:^|[\s;&|(])[A-Za-z_]\w*\+?=\((?!\()/m, "an array (name=(...))", 'Syntax error: "(" unexpected'],
  [/(?:^|[;&|]\s*|\n\s*)function\s+[\w:-]+/m, "the `function` keyword", "function: not found"],
  [/<<<(?!<)/, "a here-string (<<<)", "Syntax error: redirection unexpected"],
  [/(?:^|[^>0-9&])&>(?!&)/m, "the &> redirect", "runs the command in the background and truncates the file"],
  [/\$\{[A-Za-z_]\w*(?:\/\/?[^}]*|:\s*\d[^}]*|: +-\d[^}]*|\^\^?|,,?)\}/, "bash parameter expansion (${var//a/b}, ${var:0:1})", "Bad substitution", false, true],
  [/\$\{![A-Za-z_]/, "indirect expansion (${!var})", "Bad substitution", false, true],
  [/(?:^|[\s=(])\$'[^']*'/m, "ANSI-C quoting ($'...')", "prints a literal $"],
  [/\{-?\d+\.\.-?\d+(?:\.\.-?\d+)?\}/, "a brace range ({1..10})", "is not expanded"],
  [/[<>]\((?=[^)]*\w)/, "process substitution (<(...))", 'Syntax error: "(" unexpected'],
  [/\$\{?(?:RANDOM|BASH_SOURCE|BASH_VERSION|PIPESTATUS|FUNCNAME|BASHPID|OSTYPE|HOSTTYPE)\b/, "a bash-only variable ($RANDOM, $BASH_SOURCE, $OSTYPE...)", "leaves it empty", true, true]
];
var WRAPPER_TOOLS = /* @__PURE__ */ new Set(["xargs", "env", "timeout", "nice", "nohup", "sudo", "time", "watch", "stdbuf", "ionice", "chroot", "su", "exec", "command"]);
var SH_BLOCK_GUARD = /win32|windows|darwin|macos|\bmac\b|\bosx\b|linux|\bbsd\b|cygwin|msys|mingw|ostype|uname|runner_os|command -v|\btype \w|\bhash \w|\bwhich \w|--version|brew|\bg(?:sed|grep|date|stat|timeout|readlink|find)\b/i;
async function run9(ctx) {
  const { repo } = ctx;
  const ctxs = await collectContexts(repo);
  const all = [...ctxs.npm, ...ctxs.make, ...ctxs.workflow, ...ctxs.docker, ...ctxs.script];
  for (const c of all) {
    if (c.dialect === "pwsh" || c.dialect === "cmd") continue;
    if (c.kind === "npm" && c.meta.pm.shell === "custom") continue;
    const onMac = c.runsOn.includes(MACOS);
    const onLinux = c.runsOn.includes(LINUX);
    if (!onMac && !onLinux) continue;
    const isScript = c.kind === "script";
    if (isScript && c.meta.test && !c.meta.definiteOn.size) continue;
    const code = isScript ? c.code : maskSh(c.code).code;
    if (code.length > 3e5) continue;
    const idx = lineIndex(code);
    const platformFile = isScript && PLATFORM_FILE2.test(c.file);
    const osAware = isScript && /\buname\b|\$\{?OSTYPE\b|\bdarwin\b|\bDarwin\b/.test(code);
    const guarded = (offset, radius = 8) => {
      const line = idx.pos(offset).line;
      if (SH_PLATFORM_GUARD.test(idx.span(line - radius, line + radius))) return true;
      return enclosing(idx, line, SH_BLOCK_GUARD) === "guard";
    };
    const where = c.kind === "npm" ? `Script "${c.name}"` : c.kind === "make" ? `Target "${c.name}"` : c.kind === "workflow" ? `Step "${c.name ?? c.meta.jobId}"` : c.kind === "docker" ? "RUN" : null;
    const label = (msg) => where ? `${where}: ${msg}` : msg;
    const sure = (os2) => !isScript || c.meta.definiteOn.has(os2);
    const seen = /* @__PURE__ */ new Set();
    const report = (rule, offset, key, os2, message, extra = {}) => {
      if (seen.has(rule + key)) return;
      seen.add(rule + key);
      ctx.report({ rule, file: c.file, line: c.lineOf(offset), severity: sure(os2) ? "error" : "warn", breaks: [os2], message: label(message), snippet: truncate(snippetAt(code, offset), 140), ...extra });
    };
    let commands;
    try {
      commands = allCommands(code);
    } catch {
      commands = [];
    }
    for (const { name, args, cmd, word } of commands) {
      if (!name) continue;
      const at = cmd.start;
      let own = args;
      if (WRAPPER_TOOLS.has(name)) {
        const firstOperand = args.findIndex((a, i) => !/^-/.test(a.text) && !(i > 0 && /^-(?:I|n|P|d|L|s|E|a|u|g|k)$/.test(args[i - 1].text)) && !/^[A-Za-z_]\w*=/.test(a.text));
        own = firstOperand === -1 ? args : args.slice(0, firstOperand);
      }
      const flags = own.filter((a) => !a.sq && !a.dq && /^-/.test(a.text));
      const hasShort = (ch) => flags.some((a) => new RegExp("^-[a-zA-Z0-9]*" + ch).test(a.text) && !a.text.startsWith("--"));
      const longOpt = flags.find((a) => /^--[a-z][\w-]+/.test(a.text) && !/^--(?:help|version)$/.test(a.text));
      if (name === "sed") {
        for (let k = 0; k < args.length; k++) {
          const a = args[k];
          if ((a.sq || a.dq) && !/^-i/.test(a.raw)) continue;
          const isLong = /^--in-place(?:=|$)/.test(a.text);
          const cluster = /^-[a-zA-Z]*i$/.test(a.text) && !a.text.startsWith("--");
          if (!isLong && !cluster) continue;
          if (isLong) {
            if (onMac && !guarded(at) && !platformFile) report("sh/sed-in-place", at, "gnu", MACOS, "sed --in-place is GNU only. The sed on macOS has no long options.");
            break;
          }
          const next = args[k + 1];
          if (!next) break;
          const emptyNext = next.text === "" && (next.sq || next.dq);
          const suffixNext = !next.sq && !next.dq && /^\.[A-Za-z0-9_~-]{1,8}$/.test(next.text) && args[k + 2];
          const attachedEmpty = a.raw !== a.text;
          if ((emptyNext || suffixNext) && !attachedEmpty) {
            if (onLinux && !guarded(at) && !platformFile) {
              report("sh/sed-in-place", at, "bsd", LINUX, emptyNext ? "`sed -i ''` is the macOS form. GNU sed on Linux reads the empty string as the script and fails with \"can't read s/...\"." : `\`sed -i ${next.text}\` with a separate suffix is the macOS form. GNU sed on Linux reads "${next.text}" as the script.`, { fix: "sed -i.bak 's/a/b/' file && rm file.bak" });
            }
          } else if (onMac && !guarded(at) && !platformFile) {
            report("sh/sed-in-place", at, "gnu", MACOS, next.text === "-e" ? '`sed -i -e` is the GNU form. The sed on macOS takes "-e" as the backup suffix and leaves files named "file-e" behind.' : '`sed -i` without a suffix is the GNU form. The sed on macOS takes the next argument as a backup suffix and fails with "invalid command code".', { fix: "sed -i.bak 's/a/b/' file && rm file.bak" });
          }
          break;
        }
      }
      const probing = cmd.op === "||" || cmd.nextOp === "||" || /^(?:if|elif|while|until|!)$/.test(cmd.words[0].text);
      if (onMac && !platformFile && !probing && !guarded(at)) {
        const gnu = (key, message, fix) => report("sh/gnu-option", at, key, MACOS, message, { fix });
        if ((name === "grep" || name === "egrep" || name === "fgrep") && (hasShort("P") || flags.some((a) => a.text === "--perl-regexp"))) gnu("grep-P", 'grep -P (Perl regex) is GNU only. The grep on macOS answers "invalid option -- P".', "Use grep -E, or perl -ne.");
        if (name === "date") {
          if (flags.some((a) => a.text === "-d" || /^--date(?:=|$)/.test(a.text)) || args.some((a, i) => /^-[a-zA-Z]*d$/.test(a.text) && !a.sq && !a.dq && args[i + 1])) gnu("date-d", "date -d is GNU only. On macOS -d sets the kernel daylight saving value and the command fails.", "Use date -u +%s arithmetic, or python3/perl for date maths.");
          if (args.some((a) => /%[0-9]*N/.test(a.text))) gnu("date-N", 'date +%N (nanoseconds) is GNU only. On macOS it prints a literal "N".', "Use python3 or perl -MTime::HiRes for sub-second time.");
        }
        if (name === "stat" && (hasShort("c") || flags.some((a) => /^--(?:format|printf)/.test(a.text)))) gnu("stat-c", "stat -c is GNU only. The stat on macOS uses -f with different format letters.", "Use wc -c < file for size, or branch on uname.");
        if (name === "head" && args.some((a, i) => /^-n$/.test(a.text) && args[i + 1] && /^-\d/.test(args[i + 1].text) || /^-n-\d/.test(a.text) || /^--lines=-\d/.test(a.text))) gnu("head-neg", 'head -n -N (all but the last N lines) is GNU only. macOS answers "illegal line count".', "Use sed '$d' for the last line, or awk.");
        if (name === "find") {
          const first = args[0];
          if (first && !first.sq && !first.dq && /^-[a-z]{2,}/.test(first.text)) gnu("find-nopath", 'find without a starting folder is GNU only. The find on macOS answers "illegal option".', "Write the folder: find . -name ...");
          if (flags.some((a) => /^-(?:printf|regextype|readable|writable|executable|fprintf)$/.test(a.text))) gnu("find-printf", "find -printf / -regextype / -executable are GNU only.", "Use -exec, or pipe to another tool.");
        }
        if (name === "xargs" && flags.some((a) => /^-d$/.test(a.text) || /^--delimiter/.test(a.text) || /^-d.+/.test(a.text))) gnu("xargs-d", "xargs -d is GNU only.", "Use tr '\\n' '\\0' | xargs -0.");
        if ((name === "cp" || name === "mv" || name === "ln" || name === "install") && flags.some((a) => /^-[a-su-zA-Z]*t$/.test(a.text) && !a.text.startsWith("--"))) gnu("cp-t", `${name} -t (target folder first) is GNU only.`, "Put the target folder last.");
        if (name === "install" && flags.some((a) => /^-[a-zA-Z]*D/.test(a.text) && !a.text.startsWith("--"))) gnu("install-D", "install -D (create parent folders) is GNU only. On macOS -D means something else.", "Run mkdir -p first.");
        if (name === "tar" && flags.some((a) => /^--(?:wildcards|transform|xform|sort)\b/.test(a.text))) gnu("tar-gnu", "tar --wildcards / --transform / --sort are GNU tar options. macOS ships bsdtar.", "bsdtar matches wildcards by default and uses -s for renaming.");
        if (name === "awk" && args.some((a) => (a.sq || a.dq) && /\b(?:gensub|asorti?|strtonum)\s*\(|\bPROCINFO\b/.test(a.text))) gnu("awk-gawk", "gensub, asort, strtonum and PROCINFO are gawk extensions. The awk on macOS (and mawk on Ubuntu) does not have them.", "Use gsub/sub, or call gawk explicitly and document it.");
        if (longOpt && NO_LONG_OPTIONS.has(name)) gnu("long-" + name, `${name} ${longOpt.text.split("=")[0]} is a GNU long option. The ${name} on macOS answers "illegal option -- -".`, "Use the short option.");
        if (Object.hasOwn(MISSING_ON_MACOS, name) && !osAware && !word.sq && !word.dq) {
          const linuxOnlyTool = ["wget", "watch", "envsubst", "apt", "apt-get", "systemctl", "xdg-open", "lsb_release", "ip", "lscpu"].includes(name);
          if (!(linuxOnlyTool && (isScript || c.kind === "workflow"))) {
            report("sh/missing-command", at, "mac-" + name, MACOS, MISSING_ON_MACOS[name], linuxOnlyTool ? { severity: "warn" } : {});
          }
        }
      }
      if (onLinux && !platformFile && !probing && !guarded(at)) {
        const bsd = (key, message, fix) => report("sh/bsd-option", at, key, LINUX, message, { fix });
        if (name === "date" && (flags.some((a) => /^-v[+-]?\d/.test(a.text) || a.text === "-v") || hasShort("j") && hasShort("f"))) bsd("date-v", 'date -v and date -j -f are BSD only. GNU date on Linux answers "invalid option".', "Use python3 or perl for date maths.");
        if (name === "stat" && args.some((a, i) => a.text === "-f" && !a.sq && args[i + 1] && /%/.test(args[i + 1].text))) bsd("stat-f", 'stat -f "%..." is the BSD format option. On Linux -f means "file system status" and the format is read as a file name.', "Use wc -c < file for size, or branch on uname.");
        if (name === "tail" && flags.some((a) => /^-[a-qs-zA-Z0-9]*r$/.test(a.text) && !a.text.startsWith("--"))) bsd("tail-r", "tail -r (reverse) is BSD only.", "Use awk '{a[NR]=$0} END{for(i=NR;i>0;i--)print a[i]}'.");
        if (Object.hasOwn(MISSING_ON_LINUX, name) && !osAware && !word.sq && !word.dq && c.kind !== "workflow" && sure(LINUX)) {
          report("sh/missing-command", at, "linux-" + name, LINUX, MISSING_ON_LINUX[name]);
        }
      }
      if (c.dialect === "sh" && onLinux && appliesDash(c)) {
        const dash = (key, message, fix) => report("sh/bashism-in-sh", at, key, LINUX, message, { fix });
        if (name === "[[") dash("[[", '[[ ]] is bash. dash, the /bin/sh on Debian and Ubuntu, answers "[[: not found".', "Use [ ] with quoted variables.");
        else if (name === "source" && !word.sq && !word.dq) dash("source", '`source` is bash. dash answers "source: not found".', "Use `. file`.");
        else if (name === "set" && args.some((a, i) => /^-[a-zA-Z]*o$/.test(a.text) && args[i + 1] && args[i + 1].text === "pipefail" || a.text === "pipefail")) dash("pipefail", '`set -o pipefail` is not supported by dash before 0.5.13 (Ubuntu 24.04 and Debian 12 ship older). It answers "Illegal option -o pipefail".', "Run the script with bash, or drop pipefail.");
        else if (name === "echo" && args[0] && !args[0].sq && !args[0].dq && /^-[neE]{1,3}$/.test(args[0].text) && /e/.test(args[0].text)) dash("echo-e", '`echo -e` prints a literal "-e" in dash, and in /bin/sh on macOS.', "Use printf.");
        else if (name === "[" && args.some((a) => a.text === "==" && !a.sq && !a.dq)) dash("==", '`==` inside [ ] is bash. dash answers "unexpected operator".', "Use a single =.");
        else if (["declare", "typeset", "shopt", "let", "pushd", "popd", "mapfile", "readarray", "disown", "complete", "compgen"].includes(name) && !word.sq && !word.dq) dash(name, `\`${name}\` is a bash builtin. dash answers "${name}: not found".`);
      }
    }
    if (c.dialect === "sh" && onLinux && appliesDash(c) && !platformFile) {
      const noQuotes = blankQuoted(code);
      const noSingle = blankQuoted(code, { double: false });
      for (const [re, what, effect, notInDocker, inDouble] of BASHISMS) {
        if (notInDocker && c.kind === "docker") continue;
        const m = re.exec(inDouble ? noSingle : noQuotes);
        if (!m) continue;
        report("sh/bashism-in-sh", m.index, what, LINUX, `${what} is bash syntax. dash, the /bin/sh on Debian and Ubuntu, ${/^[A-Z"[]/.test(effect) || /:/.test(effect) ? `answers "${effect}"` : effect}.`);
      }
    }
    if (c.dialect === "bash" && onMac && !platformFile && (c.kind !== "workflow" || c.runsOn.includes(MACOS))) {
      if (!/\bBASH_VERSINFO\b|BASH_VERSION/.test(code)) {
        const noSingle = blankQuoted(code, { double: false });
        for (const [re, what, version] of BASH4) {
          const m = re.exec(noSingle);
          if (!m) continue;
          const off = m.index + (m[0].match(/^[\s;&|(]/) ? 1 : 0);
          if (guarded(off, 4)) continue;
          report("sh/bash4-on-macos", off, what, MACOS, `${what} needs bash ${version}. macOS ships bash 3.2.`);
        }
      }
    }
  }
}
function appliesDash(c) {
  if (c.kind !== "docker") return true;
  const base = (c.meta.stage.base || "").toLowerCase();
  if (!base || /alpine|busybox|\$\{?\w/.test(base)) return false;
  return /^(?:docker\.io\/)?(?:library\/)?(?:debian|ubuntu|node|python|ruby|golang|rust|php|openjdk|eclipse-temurin|buildpack-deps|mcr\.microsoft\.com\/devcontainers|nginx|httpd|postgres|mysql|redis|mongo)(?::|$)/.test(base) && !/alpine/.test(base);
}
function snippetAt(code, offset) {
  const s = code.lastIndexOf("\n", offset - 1) + 1;
  let e = code.indexOf("\n", offset);
  if (e === -1) e = code.length;
  return code.slice(s, e).trim();
}

// src/core/rules/make.js
var make_exports = {};
__export(make_exports, {
  rules: () => rules10,
  run: () => run10
});
var rules10 = [
  defineRule({
    id: "make/needs-newer-make",
    title: "Makefile needs a newer make than macOS ships",
    breaks: [MACOS],
    summary: "The make that comes with macOS is GNU Make 3.81 (2006). .ONESHELL, `!=`, `::=`, $(file ...) and grouped targets (&:) were added later. 3.81 does not report most of them as errors: it silently does something else.",
    symptoms: ["*** missing separator.  Stop.", "*** recipe commences before first target.  Stop.", "GNU Make 3.81"],
    fix: "Avoid the newer feature, or ask macOS users to install a current make (`brew install make`, then run `gmake`) and say so in the README.",
    refs: ["https://www.gnu.org/software/make/manual/make.html#One-Shell", "https://git.savannah.gnu.org/cgit/make.git/tree/NEWS"]
  })
];
var FEATURES = [
  [/^\.ONESHELL\s*:/, ".ONESHELL", "3.82", "make 3.81 ignores it, so each recipe line still runs in its own shell and `cd` or variables do not carry over"],
  [/^\.RECIPEPREFIX\s*[:+?]?=/, ".RECIPEPREFIX", "3.82", 'make 3.81 ignores it and stops with "missing separator"'],
  [/^(?:export\s+|override\s+)?[A-Za-z_][\w.-]*\s*!=\s*\S/, "the != shell assignment", "4.0", 'make 3.81 creates a variable whose name ends in "!" and leaves yours empty'],
  [/^(?:export\s+|override\s+)?[A-Za-z_][\w.-]*\s*::=/, "the ::= assignment", "4.0", 'make 3.81 stops with "missing separator"'],
  [/\$\(file\s+[<>]/, "$(file ...)", "4.0", "make 3.81 expands it to nothing and writes no file"],
  [/^[^#\t=:]+&:(?!=)/, "grouped targets (&:)", "4.3", 'make 3.81 reads "&" as one more target name'],
  [/\$\((?:let|intcmp)\s/, "$(let ...) / $(intcmp ...)", "4.4", "make 3.81 expands it to nothing"],
  [/^\.EXTRA_PREREQS\s*[:+?]?=/, ".EXTRA_PREREQS", "4.3", "make 3.81 treats it as an ordinary variable"],
  [/^undefine\s+\S/, "the undefine directive", "3.82", 'make 3.81 stops with "missing separator"']
];
async function run10(ctx) {
  const { repo } = ctx;
  const ctxs = await collectContexts(repo);
  for (const mk of ctxs.makefiles) {
    if (/\bMAKE_VERSION\b|\bgmake\b/.test(mk.text)) continue;
    const seen = /* @__PURE__ */ new Set();
    mk.lines.forEach((line, i) => {
      if (line.startsWith("	") || /^\s*#/.test(line)) return;
      for (const [re, what, version, effect] of FEATURES) {
        if (seen.has(what) || !re.test(line)) continue;
        seen.add(what);
        ctx.report({
          rule: "make/needs-newer-make",
          file: mk.file,
          line: i + 1,
          severity: "warn",
          message: `${what} needs GNU Make ${version}. macOS ships 3.81: ${effect}.`,
          snippet: line.trim().slice(0, 140)
        });
      }
    });
  }
}

// src/core/rules/docker.js
var docker_exports = {};
__export(docker_exports, {
  rules: () => rules11,
  run: () => run11
});
var rules11 = [
  defineRule({
    id: "docker/host-docker-internal",
    title: "host.docker.internal is used without a Linux fallback",
    breaks: [LINUX],
    severity: "warn",
    summary: "Docker Desktop (macOS, Windows) creates the name host.docker.internal for you. Docker Engine on Linux, which is what servers and CI use, does not: the name fails to resolve unless the container is started with an extra host entry.",
    symptoms: ["getaddrinfo ENOTFOUND host.docker.internal", "Could not resolve host: host.docker.internal", "Temporary failure in name resolution", "Name or service not known", 'could not translate host name "host.docker.internal" to address'],
    fix: 'Add this to the service in your compose file. It works on every OS:\nextra_hosts:\n  - "host.docker.internal:host-gateway"',
    refs: ["https://docs.docker.com/reference/cli/docker/container/run/#add-host", "https://docs.docker.com/desktop/features/networking/#i-want-to-connect-from-a-container-to-a-service-on-the-host"]
  }),
  defineRule({
    id: "docker/host-network",
    title: "Container uses host networking",
    breaks: [MACOS, WINDOWS],
    severity: "warn",
    summary: 'network_mode: host shares the network of the Linux host. On Docker Desktop the "host" is a hidden VM, so the ports are not on your Mac or PC unless host networking is switched on in the settings (Docker Desktop 4.34 or later, off by default).',
    symptoms: ["localhost refused to connect", "ERR_CONNECTION_REFUSED", "Failed to connect to localhost port", "connect ECONNREFUSED 127.0.0.1"],
    fix: 'Publish the ports instead (`ports: ["3000:3000"]`), or document that Docker Desktop users must enable host networking.',
    refs: ["https://docs.docker.com/engine/network/drivers/host/#docker-desktop"]
  })
];
var COMPOSE = /(^|\/)(?:docker-)?compose[^/]*\.ya?ml$/i;
var HOSTY = /\.(ya?ml|json|jsonc|toml|ini|cfg|conf|env|properties|sh|bash)$|(^|\/)(\.env[^/]*|[^/]*Dockerfile[^/]*|Makefile|devcontainer\.json)$/i;
async function run11(ctx) {
  const { repo } = ctx;
  const composeFiles = repo.sources((p) => COMPOSE.test(p));
  let hasGateway = false;
  const gatewayFiles = repo.sources((p) => COMPOSE.test(p) || /(^|\/)devcontainer\.json$/.test(p) || /\.(sh|bash)$/.test(p) || /(^|\/)Makefile$/.test(p));
  for (const f of gatewayFiles) {
    const t = await repo.text(f.path);
    if (t && /host-gateway/.test(t)) {
      hasGateway = true;
      break;
    }
  }
  if (!hasGateway) {
    const uses = [];
    for (const f of repo.sources((p, x) => x.size < 4e5 && !isTestPath(p) && (HOSTY.test(p) || JS_EXT.test(p) || PY_EXT.test(p)))) {
      const t = await repo.text(f.path);
      if (!t) continue;
      const at = t.indexOf("host.docker.internal");
      if (at === -1) continue;
      const idx = lineIndex(t);
      const line = idx.pos(at).line;
      if (/^\s*(#|\/\/|\*|;)/.test(idx.lineText(line))) continue;
      uses.push({ file: f.path, line });
      if (uses.length >= 6) break;
    }
    if (uses.length) {
      const dockerised = composeFiles.length > 0 || repo.files.some((f) => /(^|\/)([^/]*Dockerfile[^/]*|devcontainer\.json)$/.test(f.path));
      if (dockerised) {
        ctx.report({
          rule: "docker/host-docker-internal",
          file: uses[0].file,
          line: uses[0].line,
          message: `host.docker.internal is used${uses.length > 1 ? ` in ${uses.length} files` : ""}, and nothing adds it as an extra host. It resolves on Docker Desktop but not on Docker Engine for Linux.`,
          related: uses.slice(1).map((u) => `${u.file}:${u.line}`)
        });
      }
    }
  }
  for (const f of composeFiles) {
    const t = await repo.text(f.path);
    if (!t) continue;
    const m = /^[^\S\r\n]*network_mode\s*:\s*["']?host["']?\s*(?:#.*)?$/m.exec(t);
    if (!m) continue;
    const line = lineIndex(t).pos(m.index + m[0].indexOf("network_mode")).line;
    ctx.report({
      rule: "docker/host-network",
      file: f.path,
      line,
      message: "`network_mode: host` only puts the ports on your machine when Docker runs natively on Linux. On Docker Desktop for macOS and Windows it needs a setting that is off by default.",
      snippet: m[0].trim()
    });
  }
}

// src/core/rules/ci.js
var ci_exports = {};
__export(ci_exports, {
  rules: () => rules12,
  run: () => run12,
  testedOperatingSystems: () => testedOperatingSystems
});
var WF_DOCS = "https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idstepsshell";
var rules12 = [
  defineRule({
    id: "ci/windows-default-shell",
    title: "Workflow step uses bash syntax on a Windows runner",
    breaks: [WINDOWS],
    summary: "A `run:` step without `shell:` runs in bash on Linux and macOS runners and in PowerShell on Windows runners. export, VAR=value, [ ... ], a trailing backslash, `rm -rf` and $GITHUB_OUTPUT all fail or misbehave in PowerShell.",
    symptoms: [
      "The term 'export' is not recognized as a name of a cmdlet",
      "is not recognized as a name of a cmdlet, function, script file, or executable program",
      "A parameter cannot be found that matches parameter name 'rf'",
      "A parameter cannot be found that matches parameter name 'la'",
      "Missing '(' after 'if' in if statement",
      "The '<' operator is reserved for future use",
      "Cannot bind argument to parameter 'FilePath' because it is null",
      "ParserError:",
      "Missing expression after unary operator '-'",
      "Could not find a part of the path 'D:\\dev\\null'"
      // womm-ignore machine/absolute-path
    ],
    fix: "Add `shell: bash` to the step, or set it once for the whole workflow:\ndefaults:\n  run:\n    shell: bash",
    refs: [WF_DOCS, "https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#defaultsrunshell"]
  }),
  defineRule({
    id: "ci/os-specific-step",
    title: "Workflow step runs a package manager from another OS",
    breaks: [WINDOWS, MACOS, LINUX],
    summary: "apt-get only exists on Debian and Ubuntu runners, brew on macOS runners, choco and winget on Windows runners. In a matrix job the step fails on the others unless it has an `if:`.",
    symptoms: ["sudo: apt-get: command not found", "apt-get: command not found", "The term 'sudo' is not recognized", "The term 'apt-get' is not recognized", "brew: command not found", "The term 'brew' is not recognized", "choco: command not found", "xcodebuild: command not found"],
    fix: "Guard the step: `if: runner.os == 'Linux'` (or 'macOS', 'Windows').",
    refs: ["https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#runner-context"]
  }),
  defineRule({
    id: "ci/untested-os",
    title: "CI never runs on an operating system this project breaks on",
    breaks: [],
    severity: "info",
    summary: "The findings above break an operating system that no workflow runs on, so nothing catches them before a user does.",
    fix: "Add the OS to the test matrix:\nstrategy:\n  matrix:\n    os: [ubuntu-latest, windows-latest, macos-latest]\nruns-on: ${{ matrix.os }}",
    refs: ["https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/run-job-variations"]
  })
];
var PM = {
  "apt-get": { only: LINUX, name: "apt-get" },
  apt: { only: LINUX, name: "apt" },
  dpkg: { only: LINUX, name: "dpkg" },
  yum: { only: LINUX, name: "yum" },
  dnf: { only: LINUX, name: "dnf" },
  apk: { only: LINUX, name: "apk" },
  snap: { only: LINUX, name: "snap" },
  choco: { only: WINDOWS, name: "choco" },
  winget: { only: WINDOWS, name: "winget" },
  scoop: { only: WINDOWS, name: "scoop" },
  xcodebuild: { only: MACOS, name: "xcodebuild" },
  xcrun: { only: MACOS, name: "xcrun" },
  codesign: { only: MACOS, name: "codesign" },
  hdiutil: { only: MACOS, name: "hdiutil" }
};
async function run12(ctx) {
  const { repo } = ctx;
  const ctxs = await collectContexts(repo);
  for (const c of ctxs.workflow) {
    const step = c.meta;
    if (c.dialect === "unknown") continue;
    const label = step.name ? `Step "${truncate(step.name, 50)}"` : `A step in job "${step.jobId}"`;
    if (!step.explicitShell && c.runsOn.includes(WINDOWS) && !step.osUnknown) {
      const code = maskSh(c.code).code;
      const reasons = [];
      let firstOffset = null;
      let fails = false;
      const add = (offset, text, soft = false) => {
        if (reasons.includes(text)) return;
        reasons.push(text);
        if (!soft) fails = true;
        if (firstOffset == null || offset < firstOffset) firstOffset = offset;
      };
      const looksPwsh = /\$env:|\bWrite-(?:Host|Output)\b|\bGet-(?:ChildItem|Content|Item)\b|\bSet-(?:Location|Content)\b|\bNew-Item\b|\bRemove-Item\b|\bInvoke-(?:WebRequest|Expression)\b|\| *Out-File\b|\$LASTEXITCODE\b|\bJoin-Path\b|-ErrorAction\b/i.test(code);
      if (!looksPwsh) {
        let commands = [];
        try {
          commands = allCommands(code);
        } catch {
          commands = [];
        }
        for (const { name, args, cmd, assigns, word } of commands) {
          const at = cmd.start;
          if (name === "export" && !word.sq && !word.dq) add(at, "`export` is not a PowerShell command");
          else if (assigns.length && name) add(at, `\`${truncate(assigns[0].text, 24)} command\` is bash syntax; PowerShell looks for a program with that name`);
          else if ((name === "[" || name === "[[" || name === "test") && !word.sq && !word.dq) add(at, "`[ ... ]` tests are bash syntax");
          else if (name === "set" && args.some((a) => /^[-+][a-zA-Z]+$/.test(a.text))) add(at, "`set -e` is bash; in PowerShell `set` is Set-Variable and rejects the option");
          else if (name === "source" && !word.sq && !word.dq) add(at, "`source` is not a PowerShell command");
          else if ((name === "rm" || name === "cp" || name === "mv" || name === "ls") && word.text === name) {
            const cluster = args.find((a) => !a.sq && !a.dq && /^-[a-zA-Z]{2,}$/.test(a.text));
            if (cluster) add(at, `\`${name} ${cluster.text}\` fails: in PowerShell \`${name}\` is an alias for ${{ rm: "Remove-Item", cp: "Copy-Item", mv: "Move-Item", ls: "Get-ChildItem" }[name]}, which has no "${cluster.text}" parameter`);
          }
        }
        let m;
        if (m = /\\[ \t]*\r?\n[ \t]*\S/.exec(code)) add(m.index, "a trailing `\\` does not continue a line in PowerShell (it uses a backtick)");
        if (m = />>?\s*"?\$\{?((?:GITHUB|RUNNER)_[A-Z_]+)\}?/.exec(code)) add(m.index, `\`>> $${m[1]}\` fails: the variable is empty in PowerShell, where it is written \`$env:${m[1]}\``);
        else if (m = /(?:^|[^\w$`])\$\{?((?:GITHUB|RUNNER)_[A-Z_]+)\}?/.exec(code)) add(m.index, `\`$${m[1]}\` is empty in PowerShell, where environment variables are written \`$env:${m[1]}\``, true);
        if (m = /(?:^|\n)[ \t]*(?:if|elif|while|until)\s+[^\n]*;\s*(?:then|do)\b|(?:^|\n)[ \t]*(?:then|fi|done|esac)[ \t]*(?:\n|$)|(?:^|\n)[ \t]*for\s+\w+\s+in\s[^\n]*;\s*do\b/.exec(code)) add(m.index, "`if ...; then` and `for ...; do` are bash syntax");
        if (m = /<<-?\s*['"]?\w+/.exec(code)) add(m.index, "a here-document (`<<EOF`) is not PowerShell syntax");
        if (m = /\/dev\/null/.exec(code)) add(m.index, "`/dev/null` does not exist on Windows");
      }
      if (reasons.length) {
        ctx.report({
          rule: "ci/windows-default-shell",
          file: c.file,
          line: c.lineOf(firstOffset ?? 0),
          severity: fails ? "error" : "warn",
          message: `${label} runs on a Windows runner without \`shell:\`, so PowerShell runs it: ${reasons.slice(0, 3).join("; ")}${reasons.length > 3 ? `; and ${reasons.length - 3} more` : ""}.`,
          snippet: truncate(lineAt(code, firstOffset ?? 0), 140),
          fix: "shell: bash"
        });
      }
    }
    if (c.dialect !== "pwsh" && c.dialect !== "cmd" && !step.osUnknown && c.runsOn.length) {
      const code = maskSh(c.code).code;
      if (SH_PLATFORM_GUARD.test(code.replace(/\bbrew\b|--version/g, ""))) continue;
      let commands = [];
      try {
        commands = allCommands(code);
      } catch {
        commands = [];
      }
      const reported = /* @__PURE__ */ new Set();
      for (const { name, cmd, word } of commands) {
        const pm = name === "brew" ? { only: MACOS, name: "brew", lenient: true } : Object.hasOwn(PM, name) ? PM[name] : null;
        if (!pm || word.sq || word.dq || reported.has(pm.name)) continue;
        const wrong = c.runsOn.filter((os2) => os2 !== pm.only && !(pm.lenient && os2 === LINUX));
        if (!wrong.length) continue;
        reported.add(pm.name);
        ctx.report({
          rule: "ci/os-specific-step",
          file: c.file,
          line: c.lineOf(cmd.start),
          breaks: wrong,
          message: `${label} runs \`${pm.name}\`, which only exists on ${OS_LABEL[pm.only]} runners, but the job also runs on ${wrong.map((o) => OS_LABEL[o]).join(" and ")}.`,
          snippet: truncate(lineAt(code, cmd.start), 140),
          fix: `if: runner.os == '${OS_LABEL[pm.only]}'`
        });
      }
    }
  }
}
async function testedOperatingSystems(repo) {
  const ctxs = await collectContexts(repo);
  if (!ctxs.workflows.length) return null;
  const tested = /* @__PURE__ */ new Set();
  let anyRun = false;
  for (const wf of ctxs.workflows) {
    for (const job of wf.jobs) {
      if (job.uses) return null;
      if (job.unknown && !job.os.length) return null;
      for (const os2 of job.os) tested.add(os2);
    }
    if (wf.steps.some((s) => s.run != null)) anyRun = true;
  }
  if (!anyRun || !tested.size) return null;
  return [...tested];
}
function lineAt(code, offset) {
  const s = code.lastIndexOf("\n", offset - 1) + 1;
  let e = code.indexOf("\n", offset);
  if (e === -1) e = code.length;
  return code.slice(s, e).trim();
}

// src/core/rules/index.js
var MODULES = [
  { name: "files", title: "File and folder names", mod: files_exports },
  { name: "git", title: "Line endings and file modes", mod: git_exports },
  { name: "npm", title: "package.json scripts", mod: npm_scripts_exports },
  { name: "deps", title: "Dependencies and lockfiles", mod: deps_exports },
  { name: "refs", title: "Upper and lower case in paths", mod: refs_exports },
  { name: "machine", title: "Paths from one machine", mod: machine_exports },
  { name: "js", title: "JavaScript and TypeScript", mod: js_exports },
  { name: "py", title: "Python", mod: python_exports },
  { name: "sh", title: "Shell", mod: shell_exports },
  { name: "make", title: "Makefiles", mod: make_exports },
  { name: "docker", title: "Docker", mod: docker_exports },
  { name: "ci", title: "GitHub Actions", mod: ci_exports }
];
var RULES = MODULES.flatMap((m) => m.mod.rules.map((r) => ({ ...r, group: m.name, groupTitle: m.title })));
var RULE_BY_ID = new Map(RULES.map((r) => [r.id, r]));
{
  const seen = /* @__PURE__ */ new Set();
  for (const r of RULES) {
    if (seen.has(r.id)) throw new Error("duplicate rule id " + r.id);
    seen.add(r.id);
  }
}

// src/core/engine.js
var VERSION = "1.0.0";
var OS_ALIASES = { windows: "windows", win: "windows", win32: "windows", macos: "macos", mac: "macos", darwin: "macos", osx: "macos", linux: "linux" };
function parseTargets(value) {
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
var UsageError = class extends Error {
};
function normalizeConfig(raw, where = "config") {
  const cfg = { targets: null, ignore: [], rules: {} };
  if (raw == null) return cfg;
  if (typeof raw !== "object" || Array.isArray(raw)) throw new UsageError(`${where}: expected an object.`);
  for (const key of Object.keys(raw)) {
    if (!["targets", "ignore", "rules", "$schema"].includes(key)) throw new UsageError(`${where}: unknown key "${key}". Known keys: targets, ignore, rules.`);
  }
  if (raw.targets != null) cfg.targets = parseTargets(raw.targets);
  if (raw.ignore != null) {
    if (!Array.isArray(raw.ignore) || raw.ignore.some((g) => typeof g !== "string")) throw new UsageError(`${where}: "ignore" must be a list of glob patterns.`);
    cfg.ignore = raw.ignore;
  }
  if (raw.rules != null) {
    if (typeof raw.rules !== "object" || Array.isArray(raw.rules)) throw new UsageError(`${where}: "rules" must be an object.`);
    for (const [id, level] of Object.entries(raw.rules)) {
      if (!["off", ...SEVERITIES].includes(level)) throw new UsageError(`${where}: rule "${id}" has level "${level}". Use off, error, warn or info.`);
      if (!matchRuleIds(id).length) throw new UsageError(`${where}: no rule matches "${id}". Run \`womm rules\` for the list.`);
      cfg.rules[id] = level;
    }
  }
  return cfg;
}
function matchRuleIds(pattern) {
  const p = String(pattern).trim();
  if (RULE_BY_ID.has(p)) return [p];
  const group = p.replace(/\/\*$/, "");
  if (MODULES.some((m) => m.name === group)) return RULES.filter((r) => r.group === group).map((r) => r.id);
  return [];
}
var SUPPRESS = /womm-ignore(-next-line|-file)?(?:[ \t]+([\w/*, -]+?))?[ \t]*(?:\*\/|-->|$)/;
function suppressed(finding, text, idxCache) {
  if (!text || !text.includes("womm-ignore")) return false;
  let idx = idxCache.get(finding.file);
  if (!idx) {
    idx = lineIndex(text);
    idxCache.set(finding.file, idx);
  }
  const check = (lineText, kind) => {
    const m = SUPPRESS.exec(lineText);
    if (!m) return false;
    if ((m[1] || "") !== kind) return false;
    if (!m[2]) return true;
    return m[2].split(/[,\s]+/).filter(Boolean).some((id) => id === finding.rule || matchRuleIds(id).includes(finding.rule));
  };
  for (let l = 1; l <= Math.min(10, idx.count); l++) if (check(idx.lineText(l), "-file")) return true;
  const line = finding.line || 1;
  if (check(idx.lineText(line), "")) return true;
  if (line > 1 && check(idx.lineText(line - 1), "-next-line")) return true;
  return false;
}
async function scan(repo, options = {}) {
  const started = Date.now();
  const declared = await declaredTargets(repo);
  const targets = options.targets && options.targets.length ? options.targets : declared.targets;
  const notes = options.targets && options.targets.length ? [] : [...declared.notes];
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
    }
  };
  for (const m of MODULES) {
    const wanted = m.mod.rules.some((r) => level.get(r.id) !== "off" && (!only || only.has(r.id)));
    if (!wanted) continue;
    try {
      await m.mod.run(ctx);
    } catch (err) {
      ruleErrors.push({ group: m.name, message: String(err && err.stack ? err.stack : err) });
    }
  }
  const tested = await testedOperatingSystems(repo).catch(() => null);
  const idxCache = /* @__PURE__ */ new Map();
  const seen = /* @__PURE__ */ new Set();
  const findings = [];
  let suppressedCount = 0;
  for (const f of raw) {
    const rule = RULE_BY_ID.get(f.rule);
    if (!rule) {
      ruleErrors.push({ group: "?", message: "unknown rule id reported: " + f.rule });
      continue;
    }
    if (only && !only.has(rule.id)) continue;
    const lvl = level.get(rule.id);
    if (lvl === "off") continue;
    let breaks = (f.breaks ?? rule.breaks).filter((os2) => ALL_OS.includes(os2));
    if (breaks.length && CI_DIR.test(f.file) && !WORKFLOW.test(f.file) && rule.group !== "files" && rule.group !== "git") {
      const ciOs = tested || ["linux"];
      breaks = breaks.filter((os2) => ciOs.includes(os2));
      if (!breaks.length) continue;
    }
    const hit = ALL_OS.filter((os2) => breaks.includes(os2) && targets.includes(os2));
    if (breaks.length && !hit.length) continue;
    if (ignored(f.file)) continue;
    const finding = {
      rule: rule.id,
      severity: lvl || f.severity || rule.severity,
      file: f.file,
      line: f.line || 1,
      breaks: breaks.length ? hit : [],
      message: f.message,
      fix: f.fix === void 0 ? rule.fix : f.fix,
      snippet: f.snippet || null,
      related: f.related || [],
      fixable: FIXABLE.has(rule.id) && f.fixable !== false,
      data: f.data || null,
      title: rule.title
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
  if (level.get("ci/untested-os") !== "off" && (!only || only.has("ci/untested-os"))) {
    if (tested) {
      const untested = targets.filter((os2) => !tested.includes(os2));
      for (const os2 of untested) {
        const n = findings.filter((f) => f.severity === "error" && f.breaks.includes(os2)).length;
        if (!n) continue;
        const rule = RULE_BY_ID.get("ci/untested-os");
        findings.push({
          rule: rule.id,
          severity: level.get(rule.id) || rule.severity,
          file: ".github/workflows",
          line: 1,
          breaks: [os2],
          message: `${n} ${n === 1 ? "finding breaks" : "findings break"} ${OS_LABEL[os2]}, and no workflow runs on ${OS_LABEL[os2]} (CI covers ${tested.map((o) => OS_LABEL[o]).join(" and ")}). Nothing will catch ${n === 1 ? "it" : "them"} before a user does.`,
          fix: rule.fix,
          snippet: null,
          related: [],
          fixable: false,
          title: rule.title
        });
      }
    }
  }
  const order = { error: 0, warn: 1, info: 2 };
  const worst = /* @__PURE__ */ new Map();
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
      ruleErrors
    }
  };
}
var FIXABLE = /* @__PURE__ */ new Set(["git/eol-unpinned", "git/crlf-script", "git/batch-lf", "git/exec-bit", "npm/bin-shebang"]);
function summarize(findings, targets) {
  const perOs = {};
  for (const os2 of targets) perOs[os2] = { error: 0, warn: 0, verdict: "ok" };
  const totals = { error: 0, warn: 0, info: 0 };
  for (const f of findings) {
    totals[f.severity]++;
    if (f.severity === "info") continue;
    for (const os2 of f.breaks) if (perOs[os2]) perOs[os2][f.severity]++;
  }
  for (const os2 of targets) perOs[os2].verdict = perOs[os2].error ? "breaks" : perOs[os2].warn ? "risky" : "ok";
  return { perOs, totals };
}
function fingerprint(f) {
  const text = `${f.rule}|${f.file}|${f.message.replace(/\d+/g, "#")}`;
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

// src/core/explain.js
function norm(s) {
  return String(s).toLowerCase().replace(/[\u2018\u2019\u201c\u201d`"]/g, "'").replace(/\\\\/g, "\\").replace(/\s+/g, " ").trim();
}
var INDEX = RULES.flatMap((r) => r.symptoms.map((s) => ({ rule: r, symptom: s, n: norm(s) }))).filter((e) => e.n.length >= 8);
function explain(text) {
  const hay = norm(text);
  if (!hay) return [];
  const best = /* @__PURE__ */ new Map();
  for (const e of INDEX) {
    let score = 0;
    if (hay.includes(e.n)) score = e.n.length + 20;
    else if (hay.length >= 12 && e.n.includes(hay)) score = hay.length;
    if (!score) continue;
    const prev = best.get(e.rule.id);
    if (!prev || prev.score < score) best.set(e.rule.id, { rule: e.rule, symptom: e.symptom, score });
  }
  for (const rule of RULES) {
    for (const re of rule.patterns) {
      const m = re.exec(String(text));
      if (!m) continue;
      const score = m[0].length + 30;
      const prev = best.get(rule.id);
      if (!prev || prev.score < score) best.set(rule.id, { rule, symptom: m[0], score });
    }
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, 6);
}
var SYMPTOM_COUNT = INDEX.length;

// src/core/format.js
var VERDICT_WORD = { breaks: "will break", risky: "at risk", ok: "nothing found" };
function docsUrl(ruleId) {
  return `https://github.com/aijacob/womm/blob/main/docs/rules.md#${ruleId.replace("/", "")}`;
}
function countLine(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
function makePaint(color) {
  const wrap = (a, b) => (s) => color ? `\x1B[${a}m${s}\x1B[${b}m` : String(s);
  return { red: wrap(31, 39), yellow: wrap(33, 39), green: wrap(32, 39), cyan: wrap(36, 39), dim: wrap(2, 22), bold: wrap(1, 22) };
}
function formatText(result, opts = {}) {
  const c = makePaint(!!opts.color);
  const out = [];
  const sev = { error: c.red("error"), warn: c.yellow("warn "), info: c.cyan("info ") };
  const shown = opts.quiet ? result.findings.filter((f) => f.severity === "error") : result.findings;
  let lastFile = null;
  for (const f of shown) {
    if (f.file !== lastFile) {
      out.push("");
      out.push(c.bold(f.file));
      lastFile = f.file;
    }
    const where = String(f.line).padStart(5);
    const breaks = f.breaks.length ? c.dim("  breaks " + f.breaks.map((o) => OS_LABEL[o]).join(", ")) : "";
    out.push(`${c.dim(where)}  ${sev[f.severity]}  ${f.message}`);
    if (f.snippet) out.push(`${" ".repeat(14)}${c.dim("> " + f.snippet)}`);
    if (f.fix) {
      const lines = String(f.fix).split("\n");
      out.push(`${" ".repeat(14)}${c.green("fix: ")}${lines[0]}`);
      for (const l of lines.slice(1, 6)) out.push(`${" ".repeat(19)}${l}`);
    }
    out.push(`${" ".repeat(14)}${c.dim(f.rule)}${breaks}`);
  }
  out.push("");
  const s = result.summary;
  const width = Math.max(...result.targets.map((o) => OS_LABEL[o].length));
  for (const os2 of result.targets) {
    const p = s.perOs[os2];
    const label = OS_LABEL[os2].padEnd(width);
    if (p.verdict === "breaks") out.push(`  ${c.red("FAIL")}  ${c.bold(label)}  ${countLine(p.error, "problem")} will break it${p.warn ? `, ${p.warn} more at risk` : ""}`);
    else if (p.verdict === "risky") out.push(`  ${c.yellow("RISK")}  ${c.bold(label)}  ${countLine(p.warn, "thing")} may break it`);
    else out.push(`  ${c.green(" OK ")}  ${c.bold(label)}  nothing found`);
  }
  out.push("");
  const t = s.totals;
  const bits = [];
  if (t.error) bits.push(c.red(countLine(t.error, "error")));
  if (t.warn) bits.push(c.yellow(countLine(t.warn, "warning")));
  if (t.info) bits.push(countLine(t.info, "note"));
  const fixable = result.findings.filter((f) => f.fixable).length;
  out.push(`  ${bits.length ? bits.join(", ") : c.green("No portability problems found")} in ${countLine(result.stats.files, "file")} (${result.stats.ms} ms)`);
  if (fixable && !opts.fixed) out.push(c.dim(`  ${fixable} of these can be fixed for you: womm --fix`));
  if (opts.quiet && result.findings.length > shown.length) out.push(c.dim(`  ${result.findings.length - shown.length} warnings and notes hidden by --quiet`));
  if (result.stats.suppressed) out.push(c.dim(`  ${countLine(result.stats.suppressed, "finding")} silenced by womm-ignore comments`));
  for (const n of result.notes) out.push(c.dim(`  note: ${n}`));
  if (result.stats.partial) out.push(c.yellow("  Only part of this repository was read, so this result is incomplete."));
  for (const e of result.stats.ruleErrors) out.push(c.red(`  womm bug: the ${e.group} checks crashed and were skipped. Please report it: https://github.com/aijacob/womm/issues
  ${e.message.split("\n")[0]}`));
  const hit = result.targets.filter((os2) => s.perOs[os2].error || s.perOs[os2].warn);
  if (hit.length === 1 && result.targets.length > 1 && s.perOs[hit[0]].error) {
    const rest = result.targets.filter((os2) => os2 !== hit[0]);
    out.push(c.dim(`  Not supporting ${OS_LABEL[hit[0]]}? Check the others only: womm --os ${rest.join(",")}  (or "targets" in .womm.json)`));
  }
  if (t.error || t.warn) out.push(c.dim('  Explain a rule: womm rules <id>      Silence one line: add a "womm-ignore" comment'));
  out.push("");
  return out.join("\n");
}
function formatJson(result) {
  return JSON.stringify(
    {
      womm: result.version,
      targets: result.targets,
      summary: result.summary,
      findings: result.findings.map((f) => ({ ...f, fingerprint: fingerprint(f), docs: docsUrl(f.rule) })),
      notes: result.notes,
      stats: result.stats
    },
    null,
    2
  );
}
function formatSarif(result) {
  const used = [...new Set(result.findings.map((f) => f.rule))];
  const levels = { error: "error", warn: "warning", info: "note" };
  return JSON.stringify(
    {
      $schema: "https://json.schemastore.org/sarif-2.1.0.json",
      version: "2.1.0",
      runs: [
        {
          tool: {
            driver: {
              name: "womm",
              version: result.version,
              informationUri: "https://github.com/aijacob/womm",
              rules: used.map((id) => {
                const r = RULE_BY_ID.get(id);
                return {
                  id,
                  name: id,
                  shortDescription: { text: r.title },
                  fullDescription: { text: r.summary },
                  help: { text: `${r.summary}

Fix: ${r.fix}`, markdown: `${r.summary}

**Fix:** ${r.fix}` },
                  helpUri: docsUrl(id),
                  defaultConfiguration: { level: levels[r.severity] },
                  properties: { tags: ["portability", ...r.breaks] }
                };
              })
            }
          },
          results: result.findings.map((f) => ({
            ruleId: f.rule,
            ruleIndex: used.indexOf(f.rule),
            level: levels[f.severity],
            message: { text: f.breaks.length ? `${f.message} (breaks ${f.breaks.map((o) => OS_LABEL[o]).join(", ")})` : f.message },
            locations: [{ physicalLocation: { artifactLocation: { uri: encodeURI(f.file), uriBaseId: "%SRCROOT%" }, region: { startLine: f.line } } }],
            partialFingerprints: { "womm/v1": fingerprint(f) }
          }))
        }
      ]
    },
    null,
    2
  );
}
function mdEscape(s) {
  return String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");
}
function formatMarkdown(result, opts = {}) {
  const out = [];
  const s = result.summary;
  out.push(`## womm: ${s.totals.error ? "this will not work on every machine" : s.totals.warn ? "mostly portable, with risks" : "works on every machine we checked"}`);
  out.push("");
  out.push("| | Operating system | Result |");
  out.push("|---|---|---|");
  for (const os2 of result.targets) {
    const p = s.perOs[os2];
    const icon = p.verdict === "breaks" ? "FAIL" : p.verdict === "risky" ? "RISK" : "OK";
    const detail = p.verdict === "breaks" ? `${countLine(p.error, "problem")} will break it${p.warn ? `, ${p.warn} more at risk` : ""}` : p.verdict === "risky" ? `${countLine(p.warn, "thing")} may break it` : VERDICT_WORD.ok;
    out.push(`| ${icon} | **${OS_LABEL[os2]}** | ${detail} |`);
  }
  out.push("");
  const limit = opts.limit ?? 60;
  const list = result.findings.slice(0, limit);
  if (list.length) {
    out.push("| Where | Breaks | What |");
    out.push("|---|---|---|");
    for (const f of list) {
      const sev = f.severity === "error" ? "**error**" : f.severity === "warn" ? "**warning**" : "note";
      const fix = f.fix ? `<br>**Fix:** ${String(f.fix).split("\n").map(mdEscape).join("<br>")}` : "";
      out.push(`| \`${mdEscape(f.file)}:${f.line}\` | ${f.breaks.map((o) => OS_LABEL[o]).join(", ") || "none"} | ${sev}: ${mdEscape(f.message)}${fix}<br>[\`${f.rule}\`](${docsUrl(f.rule)}) |`);
    }
    if (result.findings.length > limit) out.push(`
${result.findings.length - limit} more not shown.`);
  }
  out.push("");
  return out.join("\n");
}
function ghEscape(s, prop) {
  let v = String(s).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  if (prop) v = v.replace(/:/g, "%3A").replace(/,/g, "%2C");
  return v;
}
function formatGithub(result) {
  const cmd = { error: "error", warn: "warning", info: "notice" };
  const lines = [];
  for (const f of result.findings) {
    const breaks = f.breaks.length ? ` Breaks ${f.breaks.map((o) => OS_LABEL[o]).join(", ")}.` : "";
    const fix = f.fix ? ` Fix: ${String(f.fix).split("\n").join(" ")}` : "";
    lines.push(`::${cmd[f.severity]} file=${ghEscape(f.file, true)},line=${f.line},title=${ghEscape("womm " + f.rule, true)}::${ghEscape(f.message + breaks + fix)}`);
  }
  return lines.join("\n");
}
function badgeMarkdown(result) {
  const ok = result.targets.filter((os2) => result.summary.perOs[os2].verdict !== "breaks");
  const label = ok.length === result.targets.length ? result.targets.map((o) => OS_LABEL[o]).join(" | ") : "not everywhere yet";
  const color = ok.length === result.targets.length ? "2ea44f" : "d73a49";
  const enc = encodeURIComponent(label).replace(/-/g, "--");
  return `[![works on: ${label}](https://img.shields.io/badge/works_on-${enc}-${color})](https://github.com/aijacob/womm)`;
}
function formatRuleList(rules13, opts = {}) {
  const c = makePaint(!!opts.color);
  const out = [];
  let group = null;
  for (const r of rules13) {
    if (r.group !== group) {
      out.push("");
      out.push(c.bold(r.groupTitle));
      group = r.group;
    }
    const breaks = r.breaks.length ? r.breaks.map((o) => OS_LABEL[o]).join(", ") : "none";
    out.push(`  ${r.id.padEnd(30)} ${c.dim(r.severity.padEnd(5))} ${r.title} ${c.dim("[" + breaks + "]")}`);
  }
  out.push("");
  return out.join("\n");
}
function formatRule(r, opts = {}) {
  const c = makePaint(!!opts.color);
  const out = [];
  out.push("");
  out.push(`${c.bold(r.id)}  ${c.dim(r.severity)}`);
  out.push(r.title);
  out.push("");
  out.push(`Breaks: ${r.breaks.length ? r.breaks.map((o) => OS_LABEL[o]).join(", ") : "nothing by itself"}`);
  out.push("");
  out.push(r.summary);
  out.push("");
  out.push(c.green("Fix"));
  out.push(r.fix);
  if (r.symptoms.length) {
    out.push("");
    out.push(c.bold("What it looks like when it breaks"));
    for (const s of r.symptoms.slice(0, 8)) out.push("  " + s);
  }
  if (r.refs.length) {
    out.push("");
    out.push(c.bold("Sources"));
    for (const u of r.refs) out.push("  " + u);
  }
  out.push("");
  out.push(c.dim(`Turn it off in .womm.json: { "rules": { "${r.id}": "off" } }`));
  out.push("");
  return out.join("\n");
}

// src/node/scan-fs.js
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
var MAX_FILES = 2e5;
function git(cwd, args) {
  return execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 1024 * 1024 * 512, stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
}
function toPosix(p) {
  return path.sep === "/" ? p : p.split(path.sep).join("/");
}
function identities() {
  const out = /* @__PURE__ */ new Set();
  try {
    out.add(os.userInfo().username);
  } catch {
  }
  const home = os.homedir();
  if (home) out.add(path.basename(home));
  return [...out].filter((s) => s && s.length > 1);
}
async function repoFromDir(dir, opts = {}) {
  const root = path.resolve(dir);
  const st = await fsp.stat(root).catch(() => null);
  if (!st || !st.isDirectory()) throw new Error(`Not a folder: ${dir}`);
  let files = null;
  let source = "folder";
  if (opts.git !== false) {
    try {
      const inside2 = git(root, ["rev-parse", "--is-inside-work-tree"]).trim() === "true";
      if (inside2) {
        const tracked = git(root, ["ls-files", "-s", "-z"]).split("\0").filter(Boolean);
        const list = [];
        const seen = /* @__PURE__ */ new Set();
        for (const entry of tracked) {
          const tab = entry.indexOf("	");
          if (tab === -1) continue;
          const [mode, , stage] = entry.slice(0, tab).split(" ");
          const p = entry.slice(tab + 1);
          if (mode === "160000" || seen.has(p)) continue;
          if (stage !== "0" && stage !== "2") continue;
          seen.add(p);
          list.push({ path: p, mode, symlink: mode === "120000", size: 0 });
        }
        const untracked = git(root, ["ls-files", "-o", "--exclude-standard", "-z"]).split("\0").filter(Boolean);
        for (const p of untracked) {
          if (!seen.has(p)) list.push({ path: p, mode: null, symlink: false, size: 0, untracked: true });
        }
        files = list;
        source = "git";
      }
    } catch {
      files = null;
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
        const childRel = rel ? rel + "/" + e.name : e.name;
        if (e.isSymbolicLink()) files.push({ path: childRel, mode: null, symlink: true, size: 0 });
        else if (e.isDirectory()) {
          if (!SKIP_DIRS.has(e.name)) await walk(childRel);
        } else if (e.isFile()) files.push({ path: childRel, mode: null, symlink: false, size: 0 });
      }
    };
    await walk("");
  }
  const BATCH = 256;
  const present = [];
  for (let i = 0; i < files.length; i += BATCH) {
    const chunk = files.slice(i, i + BATCH);
    const stats = await Promise.all(chunk.map((f) => fsp.lstat(path.join(root, f.path)).catch(() => null)));
    chunk.forEach((f, k) => {
      const s = stats[k];
      if (!s) return;
      f.size = s.size;
      if (s.isSymbolicLink()) f.symlink = true;
      if (f.untracked && process.platform !== "win32" && s.isFile()) f.mode = s.mode & 73 ? "100755" : "100644";
      present.push(f);
    });
  }
  const read = async (p) => {
    const buf = await fsp.readFile(path.join(root, p));
    if (buf.length >= 2 && buf[0] === 255 && buf[1] === 254) return buf.toString("utf16le");
    return buf.toString("utf8");
  };
  return new Repo({ files: present, read, info: { source, root, identities: identities(), hasModes: source === "git" } });
}
function changedFiles(dir, ref) {
  const root = path.resolve(dir);
  try {
    const a = git(root, ["diff", "--name-only", "--relative", "-z", ref || "HEAD"]).split("\0");
    const b = git(root, ["ls-files", "-o", "--exclude-standard", "-z"]).split("\0");
    return new Set([...a, ...b].filter(Boolean).map(toPosix));
  } catch {
    return null;
  }
}

// src/node/fix.js
import fsp2 from "node:fs/promises";
import path2 from "node:path";
import { execFileSync as execFileSync2 } from "node:child_process";
function inside(root, rel) {
  const abs = path2.resolve(root, rel);
  const r = path2.resolve(root);
  if (abs !== r && !abs.startsWith(r + path2.sep)) throw new Error(`refusing to touch a path outside the project: ${rel}`);
  return abs;
}
async function applyFixes(result, root) {
  const done = [];
  const failed = [];
  const followUp = [];
  const handled = /* @__PURE__ */ new Set();
  for (const f of result.findings) {
    if (!f.fixable) continue;
    try {
      if (f.rule === "git/eol-unpinned") {
        if (handled.has("gitattributes")) continue;
        handled.add("gitattributes");
        const file = inside(root, ".gitattributes");
        const old = await fsp2.readFile(file, "utf8").catch(() => null);
        if (old == null) {
          await fsp2.writeFile(file, GITATTRIBUTES_BLOCK);
          done.push("created .gitattributes (text files stay LF on every machine, .bat and .cmd stay CRLF)");
        } else {
          const eol = old.includes("\r\n") ? "\r\n" : "\n";
          const sep = old.endsWith("\n") ? eol : eol + eol;
          await fsp2.writeFile(file, old + sep + GITATTRIBUTES_BLOCK.split("\n").join(eol));
          done.push("added line-ending rules to .gitattributes");
        }
        followUp.push("git add --renormalize .    (rewrites files already committed with CRLF)");
      } else if (f.rule === "git/crlf-script" || f.rule === "git/batch-lf") {
        if (handled.has(f.file)) continue;
        handled.add(f.file);
        const file = inside(root, f.file);
        const buf = await fsp2.readFile(file, "utf8");
        const lf = buf.replace(/\r\n/g, "\n");
        const next = f.rule === "git/crlf-script" ? lf : lf.replace(/\n/g, "\r\n");
        if (next !== buf) {
          await fsp2.writeFile(file, next);
          done.push(`${f.file}: converted to ${f.rule === "git/crlf-script" ? "LF" : "CRLF"} line endings`);
        }
      } else if (f.rule === "git/exec-bit") {
        const target = f.data && f.data.path;
        if (!target || handled.has("x:" + target)) continue;
        handled.add("x:" + target);
        inside(root, target);
        execFileSync2("git", ["update-index", "--chmod=+x", "--", target], { cwd: root, stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
        if (process.platform !== "win32") {
          const abs = inside(root, target);
          const st = await fsp2.stat(abs);
          await fsp2.chmod(abs, st.mode | 73);
        }
        done.push(`${target}: marked executable in git`);
      } else if (f.rule === "npm/bin-shebang") {
        const target = f.data && f.data.path;
        if (!target || handled.has("b:" + target)) continue;
        handled.add("b:" + target);
        const file = inside(root, target);
        const old = await fsp2.readFile(file, "utf8");
        const body = old.replace(/^\uFEFF/, "");
        if (!body.startsWith("#!")) {
          await fsp2.writeFile(file, "#!/usr/bin/env node\n" + body);
          done.push(`${target}: added #!/usr/bin/env node`);
        }
      }
    } catch (err) {
      failed.push(`${f.file}: ${err && err.message ? err.message.split("\n")[0] : err}`);
    }
  }
  return { done, failed, followUp };
}

// src/node/cli.js
var HELP = `womm ${VERSION}
"Works on my machine" is not a test result. womm finds what in a project will
break on Windows, macOS or Linux before someone else hits it.

Usage
  womm [folder]                 check a project (default: the current folder)
  womm explain "<error text>"   say why an error from another machine happens,
                                and where in this project it comes from
  womm rules [id]               list every check, or explain one
  womm init                     write a starter .womm.json

Options
  --os <list>          operating systems to check for: windows,macos,linux
                       (default: all three, or what the project declares)
  --fix                apply the safe fixes: line endings, executable bits,
                       missing #! lines
  --format <name>      text (default), json, sarif, markdown or github
  --out <file>         write the report to a file instead of the terminal
  --fail-on <level>    exit 1 on: error (default), warn, or never
  --rule <ids>         only run these checks (comma separated; "sh" or "sh/*"
                       selects a whole group)
  --ignore <glob>      skip matching paths (can be repeated)
  --changed [ref]      only report files changed since a git ref (default HEAD)
  --baseline <file>    hide findings recorded in this file
  --write-baseline <file>   record today's findings so only new ones show up
  --badge              print a README badge for the result
  --quiet              show errors only
  --no-color           plain output
  --no-git             read the folder as it is, without asking git
  --config <file>      use this config instead of .womm.json
  -v, --version        print the version
  -h, --help           print this text

Exit codes
  0  nothing at or above --fail-on      1  findings      2  womm could not run

Docs: https://github.com/aijacob/womm
`;
function parseArgs(argv) {
  const opts = { _: [], ignore: [], format: null, failOn: "error" };
  const takesValue = { "--os": "os", "--format": "format", "--out": "out", "--fail-on": "failOn", "--rule": "rule", "--ignore": "ignore", "--baseline": "baseline", "--write-baseline": "writeBaseline", "--config": "config" };
  const flags = { "--fix": "fix", "--quiet": "quiet", "-q": "quiet", "--no-color": "noColor", "--no-git": "noGit", "--badge": "badge", "--help": "help", "-h": "help", "--version": "version", "-v": "version", "--json": "json" };
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i];
    if (a === "--") {
      opts._.push(...argv.slice(i + 1));
      break;
    }
    let inline = null;
    if (a.startsWith("--") && a.includes("=")) {
      inline = a.slice(a.indexOf("=") + 1);
      a = a.slice(0, a.indexOf("="));
    }
    if (a === "--changed") {
      const next = argv[i + 1];
      if (inline != null) opts.changed = inline;
      else if (next && !next.startsWith("-") && opts._.length > 0) opts.changed = argv[++i];
      else opts.changed = "HEAD";
      continue;
    }
    if (takesValue[a]) {
      const v = inline != null ? inline : argv[++i];
      if (v == null || inline == null && v.startsWith("--")) throw new UsageError(`${a} needs a value.`);
      if (a === "--ignore") opts.ignore.push(v);
      else opts[takesValue[a]] = v;
      continue;
    }
    if (flags[a]) {
      opts[flags[a]] = true;
      continue;
    }
    if (a.startsWith("-") && a !== "-") throw new UsageError(`Unknown option ${a}. Run womm --help.`);
    opts._.push(a);
  }
  if (opts.json) opts.format = "json";
  return opts;
}
async function loadConfig(root, explicit) {
  if (explicit) {
    const p = path3.resolve(explicit);
    let raw;
    try {
      raw = JSON.parse((await fsp3.readFile(p, "utf8")).replace(/^\uFEFF/, ""));
    } catch (err) {
      throw new UsageError(`Could not read config ${explicit}: ${err.message}`);
    }
    return normalizeConfig(raw, explicit);
  }
  const file = path3.join(root, ".womm.json");
  if (fs.existsSync(file)) {
    let raw;
    try {
      raw = JSON.parse((await fsp3.readFile(file, "utf8")).replace(/^\uFEFF/, ""));
    } catch (err) {
      throw new UsageError(`.womm.json is not valid JSON: ${err.message}`);
    }
    return normalizeConfig(raw, ".womm.json");
  }
  const pkgFile = path3.join(root, "package.json");
  if (fs.existsSync(pkgFile)) {
    try {
      const pkg = JSON.parse((await fsp3.readFile(pkgFile, "utf8")).replace(/^\uFEFF/, ""));
      if (pkg && pkg.womm) return normalizeConfig(pkg.womm, 'package.json "womm"');
    } catch (err) {
      if (err instanceof UsageError) throw err;
    }
  }
  return normalizeConfig(null);
}
function wantColor(opts, stream) {
  if (opts.noColor || process.env.NO_COLOR) return false;
  if (process.env.FORCE_COLOR && process.env.FORCE_COLOR !== "0") return true;
  return !!(stream && stream.isTTY);
}
async function readStdin() {
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > 2e7) throw new UsageError("That is more than 20 MB of input. Pipe a smaller part of the log.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}
async function main(argv, io = {}) {
  const stdout = io.stdout || process.stdout;
  const stderr = io.stderr || process.stderr;
  let opts;
  try {
    opts = parseArgs(argv);
    if (opts.help) {
      stdout.write(HELP);
      return 0;
    }
    if (opts.version) {
      stdout.write(VERSION + "\n");
      return 0;
    }
    const command = ["explain", "rules", "init"].includes(opts._[0]) ? opts._.shift() : "check";
    if (command === "rules") return cmdRules(opts, stdout);
    if (command === "init") return await cmdInit(opts, stdout);
    if (command === "explain") return await cmdExplain(opts, stdout);
    return await cmdCheck(opts, stdout, stderr);
  } catch (err) {
    if (err instanceof UsageError) {
      stderr.write(`womm: ${err.message}
`);
      return 2;
    }
    throw err;
  }
}
function cmdRules(opts, stdout) {
  const color = wantColor(opts, stdout);
  const id = opts._[0];
  if (!id) {
    stdout.write(formatRuleList(RULES, { color }));
    stdout.write(`  ${RULES.length} checks. Details: womm rules <id>

`);
    return 0;
  }
  const ids = matchRuleIds(id);
  if (!ids.length) throw new UsageError(`No check is called "${id}". Run \`womm rules\` for the list.`);
  if (ids.length > 1) stdout.write(formatRuleList(ids.map((x) => RULE_BY_ID.get(x)), { color }));
  else stdout.write(formatRule(RULE_BY_ID.get(ids[0]), { color }));
  return 0;
}
async function cmdInit(opts, stdout) {
  const root = path3.resolve(opts._[0] || ".");
  const file = path3.join(root, ".womm.json");
  if (fs.existsSync(file)) {
    stdout.write(".womm.json already exists. Nothing changed.\n");
    return 0;
  }
  const config = { $schema: "https://raw.githubusercontent.com/aijacob/womm/main/schema.json", targets: ["windows", "macos", "linux"], ignore: [], rules: {} };
  await fsp3.writeFile(file, JSON.stringify(config, null, 2) + "\n");
  stdout.write(
    [
      "Wrote .womm.json",
      "",
      "  targets   the operating systems you promise to support",
      "  ignore    glob patterns for paths womm should skip",
      '  rules     set a check to "off", "info", "warn" or "error"',
      "",
      "Run it in CI (.github/workflows/womm.yml):",
      "",
      "  name: womm",
      "  on: [push, pull_request]",
      "  jobs:",
      "    womm:",
      "      runs-on: ubuntu-latest",
      "      steps:",
      "        - uses: actions/checkout@v7",
      "        - uses: aijacob/womm@v1",
      ""
    ].join("\n")
  );
  return 0;
}
async function cmdExplain(opts, stdout) {
  const color = wantColor(opts, stdout);
  const c = makePaint(color);
  let text;
  let dir = ".";
  const rest = [...opts._];
  if (rest.length && rest[rest.length - 1] !== "-" && rest.length > 1 && fs.existsSync(rest[rest.length - 1]) && fs.statSync(rest[rest.length - 1]).isDirectory()) dir = rest.pop();
  if (!rest.length || rest[0] === "-") {
    if (process.stdin.isTTY) throw new UsageError('Give the error text: womm explain "spawn npm ENOENT"   (or pipe a log: some-command 2>&1 | womm explain -)');
    text = await readStdin();
  } else text = rest.join(" ");
  const matches = explain(text);
  if (!matches.length) {
    stdout.write(
      [
        "",
        "womm does not recognise that error.",
        "",
        "It knows the messages that operating system differences produce (line endings, case,",
        "shells, missing commands, paths). This one may have another cause, or womm may be",
        "missing it. If you think it should be here, open an issue with the full message:",
        "https://github.com/aijacob/womm/issues",
        ""
      ].join("\n")
    );
    return 1;
  }
  const out = [""];
  matches.forEach((m, i) => {
    const r = m.rule;
    out.push(`${c.bold(i === 0 ? "Most likely" : "Or")}: ${r.title}  ${c.dim(r.id)}`);
    out.push(`  ${r.summary}`);
    out.push(`  ${c.dim("matched:")} ${m.symptom}`);
    out.push(`  ${c.green("fix:")} ${r.fix.split("\n").join("\n       ")}`);
    out.push("");
  });
  let found = [];
  try {
    const root = path3.resolve(dir);
    const repo = await repoFromDir(root, { git: !opts.noGit });
    if (repo.files.length) {
      const config = await loadConfig(root, opts.config);
      const result = await scan(repo, { targets: parseTargets(opts.os) || config.targets, ignore: [...config.ignore, ...opts.ignore], rules: {}, only: matches.map((m) => m.rule.id) });
      found = result.findings;
    }
  } catch {
    found = [];
  }
  if (found.length) {
    out.push(c.bold(`In this project (${found.length}):`));
    for (const f of found.slice(0, 12)) {
      out.push(`  ${f.file}:${f.line}  ${c.dim(f.rule)}`);
      out.push(`    ${f.message}`);
    }
    if (found.length > 12) out.push(c.dim(`  and ${found.length - 12} more: womm --rule ${matches[0].rule.id}`));
  } else {
    out.push(c.dim("womm did not find that pattern in this folder. Run it inside the project the error came from."));
  }
  out.push("");
  stdout.write(out.join("\n"));
  return 0;
}
async function cmdCheck(opts, stdout, stderr) {
  if (opts._.length > 1) throw new UsageError(`Give one folder to check (got ${opts._.length}).`);
  const dir = opts._[0] || ".";
  const root = path3.resolve(dir);
  if (!fs.existsSync(root)) throw new UsageError(`No such folder: ${dir}`);
  if (!fs.statSync(root).isDirectory()) throw new UsageError(`womm checks a project folder, and ${dir} is a file. Try: womm ${path3.dirname(dir) || "."}`);
  const format = opts.format || "text";
  if (!["text", "json", "sarif", "markdown", "github"].includes(format)) throw new UsageError(`Unknown format "${format}". Use text, json, sarif, markdown or github.`);
  if (!["error", "warn", "never"].includes(opts.failOn)) throw new UsageError(`--fail-on takes error, warn or never (got "${opts.failOn}").`);
  let only = null;
  if (opts.rule) {
    only = [];
    for (const id of opts.rule.split(",").map((s) => s.trim()).filter(Boolean)) {
      if (!matchRuleIds(id).length) throw new UsageError(`No check is called "${id}". Run \`womm rules\` for the list.`);
      only.push(id);
    }
  }
  const config = await loadConfig(root, opts.config);
  const scanOptions = { targets: parseTargets(opts.os) || config.targets, ignore: [...config.ignore, ...opts.ignore], rules: config.rules, only };
  let repo = await repoFromDir(root, { git: !opts.noGit });
  let result = await scan(repo, scanOptions);
  let fixReport = null;
  if (opts.fix) {
    fixReport = await applyFixes(result, root);
    if (fixReport.done.length) {
      repo = await repoFromDir(root, { git: !opts.noGit });
      result = await scan(repo, scanOptions);
    }
  }
  if (opts.changed) {
    const changed = changedFiles(root, opts.changed);
    if (!changed) throw new UsageError("--changed needs a git repository.");
    result.findings = result.findings.filter((f) => changed.has(f.file) || f.related.some((r) => changed.has(String(r).replace(/:\d+$/, ""))));
    result.summary = summarize(result.findings, result.targets);
  }
  if (opts.writeBaseline) {
    const data = { womm: VERSION, note: "Findings that existed when this file was written. womm --baseline hides them.", findings: [...new Set(result.findings.map(fingerprint))].sort() };
    await fsp3.writeFile(path3.resolve(opts.writeBaseline), JSON.stringify(data, null, 2) + "\n");
    stdout.write(`Recorded ${data.findings.length} findings in ${opts.writeBaseline}. Check with: womm --baseline ${opts.writeBaseline}
`);
    return 0;
  }
  let baselined = 0;
  if (opts.baseline) {
    let known;
    try {
      known = new Set(JSON.parse(await fsp3.readFile(path3.resolve(opts.baseline), "utf8")).findings);
    } catch (err) {
      throw new UsageError(`Could not read baseline ${opts.baseline}: ${err.message}`);
    }
    const before = result.findings.length;
    result.findings = result.findings.filter((f) => !known.has(fingerprint(f)));
    baselined = before - result.findings.length;
    result.summary = summarize(result.findings, result.targets);
  }
  const color = wantColor(opts, stdout) && !opts.out;
  let body;
  if (format === "json") body = formatJson(result) + "\n";
  else if (format === "sarif") body = formatSarif(result) + "\n";
  else if (format === "markdown") body = formatMarkdown(result);
  else if (format === "github") {
    const ann = formatGithub(result);
    body = (ann ? ann + "\n" : "") + formatText(result, { color: false, quiet: opts.quiet });
    const summaryFile = process.env.GITHUB_STEP_SUMMARY;
    if (summaryFile) {
      try {
        await fsp3.appendFile(summaryFile, formatMarkdown(result) + "\n");
      } catch {
      }
    }
  } else {
    body = formatText(result, { color, quiet: opts.quiet, fixed: !!opts.fix });
    if (fixReport) {
      const c = makePaint(color);
      const lines = [];
      if (fixReport.done.length) {
        lines.push(c.green(`  Fixed ${fixReport.done.length}:`));
        for (const d of fixReport.done) lines.push("    " + d);
      } else lines.push("  Nothing to fix automatically.");
      for (const f of fixReport.failed) lines.push(c.red("    could not fix " + f));
      if (fixReport.followUp.length) {
        lines.push("  Then run:");
        for (const f of [...new Set(fixReport.followUp)]) lines.push("    " + f);
      }
      body += lines.join("\n") + "\n\n";
    }
    if (baselined) body += `  ${baselined} known ${baselined === 1 ? "finding" : "findings"} hidden by the baseline.

`;
    if (opts.badge) body += "  README badge:\n  " + badgeMarkdown(result) + "\n\n";
  }
  if (opts.out) {
    await fsp3.writeFile(path3.resolve(opts.out), body);
    const t2 = result.summary.totals;
    stdout.write(`womm: ${t2.error} errors, ${t2.warn} warnings, ${t2.info} notes. Report written to ${opts.out}
`);
  } else stdout.write(body);
  if (result.stats.ruleErrors.length && format !== "text" && format !== "github") {
    for (const e of result.stats.ruleErrors) stderr.write(`womm bug: the ${e.group} checks crashed and were skipped: ${e.message.split("\n")[0]}
`);
  }
  const t = result.summary.totals;
  if (opts.failOn === "never") return 0;
  if (t.error || opts.failOn === "warn" && t.warn) return 1;
  return 0;
}

// cli/womm.js
main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (err) => {
    process.stderr.write(`womm hit a problem it did not expect:
${err && err.stack ? err.stack : err}
`);
    process.stderr.write("Please report it: https://github.com/aijacob/womm/issues\n");
    process.exitCode = 2;
  }
);
