// Small helpers shared by every rule. No Node imports here: this folder also runs in the browser.

/** All repo paths inside womm are forward-slash, relative to the scan root. */
export const posix = {
  normalize(p) {
    const abs = p.startsWith('/');
    const out = [];
    for (const seg of p.split('/')) {
      if (seg === '' || seg === '.') continue;
      if (seg === '..') {
        if (out.length && out[out.length - 1] !== '..') out.pop();
        else if (!abs) out.push('..');
        continue;
      }
      out.push(seg);
    }
    return (abs ? '/' : '') + out.join('/');
  },
  join(...parts) {
    return posix.normalize(parts.filter((p) => p !== '' && p != null).join('/'));
  },
  dirname(p) {
    const i = p.lastIndexOf('/');
    return i === -1 ? '' : p.slice(0, i);
  },
  basename(p) {
    const i = p.lastIndexOf('/');
    return i === -1 ? p : p.slice(i + 1);
  },
  extname(p) {
    const b = posix.basename(p);
    const i = b.lastIndexOf('.');
    return i <= 0 ? '' : b.slice(i);
  },
};

/** Offset -> 1-based line and column, built once per file. */
export function lineIndex(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return {
    starts,
    count: starts.length,
    pos(offset) {
      let lo = 0;
      let hi = starts.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (starts[mid] <= offset) lo = mid;
        else hi = mid - 1;
      }
      return { line: lo + 1, col: offset - starts[lo] + 1 };
    },
    lineText(line) {
      const s = starts[line - 1];
      if (s === undefined) return '';
      const e = line < starts.length ? starts[line] - 1 : text.length;
      return text.slice(s, e).replace(/\r$/, '');
    },
    /** Text of lines [from, to], clamped. */
    span(from, to) {
      const a = starts[Math.max(1, from) - 1] ?? 0;
      const b = to >= starts.length ? text.length : starts[to];
      return text.slice(a, b);
    },
  };
}

/**
 * Minimal glob: `**` any depth, `*` within a segment, `?` one char, `{a,b}` alternation.
 * A pattern with no slash matches the basename at any depth (like .gitignore).
 */
export function globToRegExp(glob) {
  let g = glob.trim();
  let anchored = false;
  if (g.startsWith('/')) {
    anchored = true;
    g = g.slice(1);
  }
  const dirOnly = g.endsWith('/');
  if (dirOnly) g = g.slice(0, -1);
  const hasSlash = g.includes('/');
  let re = '';
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === '*') {
      if (g[i + 1] === '*') {
        if (g[i + 2] === '/') {
          re += '(?:.*/)?';
          i += 2;
        } else {
          re += '.*';
          i += 1;
        }
      } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else if (c === '{') {
      const end = g.indexOf('}', i);
      if (end === -1) re += '\\{';
      else {
        re += '(?:' + g.slice(i + 1, end).split(',').map(escapeRe).join('|') + ')';
        i = end;
      }
    } else re += escapeRe(c);
  }
  const prefix = anchored || hasSlash ? '^' : '^(?:.*/)?';
  return new RegExp(prefix + re + (dirOnly ? '(?:/.*)$' : '(?:/.*)?$'));
}

export function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

export function makeMatcher(globs) {
  const res = (globs || []).map(globToRegExp);
  return (p) => res.some((r) => r.test(p));
}

/**
 * Index of the bracket that closes the one at `open`, skipping quoted strings.
 * Works on JS, Python and shell-ish text. Returns -1 when unbalanced.
 */
export function matchBracket(text, open) {
  const pairs = { '(': ')', '[': ']', '{': '}' };
  const want = pairs[text[open]];
  if (!want) return -1;
  const stack = [want];
  const limit = Math.min(text.length, open + 20000);
  for (let i = open + 1; i < limit; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === '`') {
      i = skipString(text, i);
      if (i === -1) return -1;
      continue;
    }
    if (pairs[c]) stack.push(pairs[c]);
    else if (c === ')' || c === ']' || c === '}') {
      if (stack[stack.length - 1] !== c) return -1;
      stack.pop();
      if (!stack.length) return i;
    }
  }
  return -1;
}

/** Index of the closing quote for the string that opens at `i` (same quote char). */
export function skipString(text, i) {
  const q = text[i];
  // Python triple quotes
  if ((q === '"' || q === "'") && text[i + 1] === q && text[i + 2] === q) {
    const end = text.indexOf(q + q + q, i + 3);
    return end === -1 ? -1 : end + 2;
  }
  for (let j = i + 1; j < text.length; j++) {
    const c = text[j];
    if (c === '\\') {
      j++;
      continue;
    }
    if (c === q) return j;
    if (c === '\n' && q !== '`') return j - 1; // unterminated: stop at end of line
  }
  return -1;
}

/** Split call arguments on top-level commas. */
export function splitArgs(argText) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < argText.length; i++) {
    const c = argText[i];
    if (c === '"' || c === "'" || c === '`') {
      const e = skipString(argText, i);
      if (e === -1) break;
      i = e;
    } else if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') depth--;
    else if (c === ',' && depth === 0) {
      out.push(argText.slice(start, i).trim());
      start = i + 1;
    }
  }
  const last = argText.slice(start).trim();
  if (last) out.push(last);
  return out;
}

/** If `s` is exactly one plain string literal, return its contents; otherwise null. */
export function literalValue(s) {
  const t = s.trim();
  const m = /^(?:[rRbBuUfF]{0,2})?(['"`])([\s\S]*)\1$/.exec(t);
  if (!m) return null;
  const body = m[2];
  if (m[1] === '`' && body.includes('${')) return null;
  // reject "a" + "b" style accidental matches
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '\\') {
      i++;
      continue;
    }
    if (body[i] === m[1]) return null;
  }
  return body;
}

const TEST_PATH = /(^|\/)(tests?|__tests__|__mocks__|spec|specs|e2e|fixtures?|__fixtures__|testdata|test-data|mocks?|stubs?|cypress|playwright|testing|integration-tests?|tests-[\w-]+|test-[\w-]+|playground)(\/|$)|\.(test|spec|e2e|stories|bench|tst)\.[cm]?[jt]sx?$|(^|\/)(test_[^/]*|[^/]*_tests?|conftest|tests?)\.(py|rs|go|rb|php)$|(^|\/)[^/]*Tests?\.(java|kt|cs|swift)$|_spec\.rb$/i;
export function isTestPath(p) {
  return TEST_PATH.test(p);
}

// Test data: files that are inputs to tests, not code anyone runs. Checks skip them entirely.
const FIXTURE_PATH = /(^|\/)(\.?fixtures?|__fixtures__|testdata|test-data|test_data|__snapshots__|snapshots?|golden|goldens|cassettes|samples|testcases|test-cases|test_cases|cases|[a-z]+Cases|expected|corpus|vectors)(\/|$)/;
export function isFixturePath(p) {
  return FIXTURE_PATH.test(p);
}

const VENDOR_PATH = /(^|\/)(node_modules|vendor|vendors|third_party|third-party|bower_components|dist|build|out|coverage|\.next|\.nuxt|\.svelte-kit|\.output|\.cache|\.turbo|\.venv|venv|site-packages|__pycache__|\.tox|\.mypy_cache|target|Pods|\.gradle|\.yarn|\.pnpm-store|\.git)(\/|$)|\.min\.(js|css)$|[.-]bundle\.js$|\.map$/i;
export function isVendorPath(p) {
  return VENDOR_PATH.test(p);
}

export function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many ?? one + 's'}`;
}

export function uniq(arr) {
  return [...new Set(arr)];
}

/** True when a platform check sits within `radius` lines of `line`. */
export function guardedNearby(idx, line, radius, re) {
  const text = idx.span(line - radius, line + radius);
  return re.test(text);
}

export function truncate(s, n = 120) {
  const one = String(s).replace(/\s+/g, ' ').trim();
  return one.length > n ? one.slice(0, n - 3) + '...' : one;
}

/** Looks binary if there is a NUL in the first chunk. */
export function looksBinary(text) {
  const n = Math.min(text.length, 4096);
  for (let i = 0; i < n; i++) if (text.charCodeAt(i) === 0) return true;
  return false;
}

/** A lookup table that does not inherit "constructor", "toString" and friends from Object. */
export function dict(obj) {
  return Object.assign(Object.create(null), obj);
}

function indentOf(line) {
  let w = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === ' ') w++;
    else if (line[i] === '\t') w += 8 - (w % 8);
    else break;
  }
  return w;
}

/**
 * Walks outward from `line` through the blocks that enclose it (found by indentation) and
 * returns the first enclosing line that matches one of the tests:
 *   'guard' when an enclosing if / case / function / decorator names an operating system,
 *   'try'   when the line sits inside a try block.
 * Returns null when neither encloses it.
 */
export function enclosing(idx, line, guardRe, maxLines = 400) {
  let cur = indentOf(idx.lineText(line));
  const stop = Math.max(1, line - maxLines);
  for (let l = line - 1; l >= stop; l--) {
    const text = idx.lineText(l);
    if (!text.trim()) continue;
    const ind = indentOf(text);
    if (ind >= cur) continue;
    cur = ind;
    const t = text.trim();
    if (/^(?:try\b|\}?\s*try\s*\{|try:)/.test(t)) return 'try';
    if (guardRe.test(t)) return 'guard';
    // decorators sit above the def at the same indent
    if (/^(?:async\s+)?(?:def|class)\s/.test(t)) {
      for (let d = l - 1; d >= stop; d--) {
        const dt = idx.lineText(d);
        if (!dt.trim()) continue;
        if (indentOf(dt) !== ind || !dt.trim().startsWith('@')) break;
        if (guardRe.test(dt)) return 'guard';
      }
    }
    if (ind === 0) break;
  }
  return null;
}

/**
 * Words that mark a line as OS-specific when they appear in an enclosing if, case or function
 * name: `if (isWindows)`, `case "$OSTYPE" in`, `function openOnMac()`, `def _kill_win32():`.
 */
const OS_WORDS_ANY_CASE = /win32|windows|iswin|\bwin\b|_win\b|\bnt\b|darwin|macos|\bmac\b|ismac|\bosx\b|linux|posix|unix|cygwin|msys|mingw|\bbsd\b|platform|ostype|uname|runner_os|runner\.os/i;
const OS_WORDS_CAMEL = /(?:^|[a-z0-9_])(?:Win|Mac|Osx|OSX)(?![a-z])/;
export const OS_WORDS = { test: (s) => OS_WORDS_ANY_CASE.test(s) || OS_WORDS_CAMEL.test(s) };

/** Folders that hold installed or generated files, never the project's own source. Skipped when walking a folder without git. */
export const SKIP_DIRS = new Set(['.git', 'node_modules', '.venv', 'venv', '__pycache__', '.tox', '.mypy_cache', '.pytest_cache', 'dist', 'build', 'target', '.next', '.nuxt', '.svelte-kit', '.turbo', '.cache', '.gradle', 'Pods', '.idea', '.yarn', 'coverage', '.pnpm-store', 'bower_components']);
