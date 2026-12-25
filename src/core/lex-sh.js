// POSIX shell scanner. It splits a script (or an npm script, a Makefile recipe line, a CI
// `run:` block) into simple commands with quote-aware words. It is deliberately forgiving:
// anything it does not understand becomes a plain word.

/** Blank comments and heredoc bodies. Offsets are preserved. */
export function maskSh(src) {
  const n = src.length;
  const out = src.split('');
  const comments = [];
  const blank = (a, b) => {
    for (let k = a; k < b; k++) if (out[k] !== '\n' && out[k] !== '\r') out[k] = ' ';
  };
  let i = 0;
  const pendingHeredocs = [];
  let wordStart = true;
  while (i < n) {
    const c = src[i];
    if (c === '\\') {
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
      while (j < n && src[j] !== '"') j += src[j] === '\\' ? 2 : 1;
      i = Math.min(j + 1, n);
      wordStart = false;
      continue;
    }
    if (c === '#' && wordStart) {
      let e = src.indexOf('\n', i);
      if (e === -1) e = n;
      comments.push({ start: i, end: e, text: src.slice(i, e) });
      blank(i, e);
      i = e;
      continue;
    }
    if (c === '<' && src[i + 1] === '<' && src[i + 2] !== '<') {
      const m = /^<<(-?)\s*(?:(['"])([^'"\n]+)\2|\\?([A-Za-z_][\w.-]*))/.exec(src.slice(i, i + 200));
      if (m) {
        pendingHeredocs.push({ strip: m[1] === '-', tag: m[3] || m[4] });
        i += m[0].length;
        wordStart = false;
        continue;
      }
    }
    if (c === '\n') {
      if (pendingHeredocs.length) {
        let pos = i + 1;
        for (const h of pendingHeredocs) {
          const bodyStart = pos;
          let end = -1;
          while (pos <= n) {
            let le = src.indexOf('\n', pos);
            if (le === -1) le = n;
            let line = src.slice(pos, le).replace(/\r$/, '');
            if (h.strip) line = line.replace(/^\t+/, '');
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
    wordStart = c === ' ' || c === '\t' || c === ';' || c === '(' || c === '&' || c === '|';
    i++;
  }
  return { code: out.join(''), comments };
}

/**
 * @typedef {{text:string, raw:string, start:number, sq:boolean, dq:boolean, bare:string, subst:boolean}} Word
 *   text: value with quotes removed. bare: only the characters that were outside any quote.
 * @typedef {{start:number, end:number, words:Word[], op:string|null, nextOp:string|null}} Command
 */

/** @returns {Command[]} */
export function parseCommands(code, base = 0, out = []) {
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
    if (c === ' ' || c === '\t' || c === '\r') {
      i++;
      continue;
    }
    if (c === '\\' && (code[i + 1] === '\n' || (code[i + 1] === '\r' && code[i + 2] === '\n'))) {
      i += code[i + 1] === '\r' ? 3 : 2;
      continue;
    }
    if (c === '\n') {
      endCmd('\n', i);
      i++;
      continue;
    }
    if (c === '&' && code[i + 1] === '&') {
      endCmd('&&', i);
      i += 2;
      continue;
    }
    if (c === '|' && code[i + 1] === '|') {
      endCmd('||', i);
      i += 2;
      continue;
    }
    if (c === '|') {
      endCmd('|', i);
      i += code[i + 1] === '&' ? 2 : 1;
      continue;
    }
    if (c === ';') {
      endCmd(';', i);
      i += code[i + 1] === ';' ? 2 : 1;
      continue;
    }
    if (c === '&' && code[i + 1] !== '>') {
      endCmd('&', i);
      i++;
      continue;
    }
    if (c === '(' || c === ')') {
      endCmd(c, i);
      i++;
      continue;
    }

    // a word
    startCmd(i);
    const wStart = i;
    let text = '';
    let bare = '';
    let sq = false;
    let dq = false;
    let subst = false;
    while (i < n) {
      const ch = code[i];
      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === ';' || ch === '|' || ch === ')') break;
      if (ch === '(' && !(i > wStart && code[i - 1] === '$')) break;
      if (ch === '&') {
        const prev = code[i - 1];
        const next = code[i + 1];
        if (!(prev === '>' || prev === '<' || next === '>')) break;
        text += ch;
        bare += ch;
        i++;
        continue;
      }
      if (ch === '\\') {
        if (code[i + 1] === '\n') {
          i += 2;
          continue;
        }
        if (i + 1 < n) {
          text += code[i + 1];
          bare += '\\' + code[i + 1];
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
        let s = '';
        while (j < n && code[j] !== '"') {
          if (code[j] === '\\' && j + 1 < n) {
            s += code[j + 1];
            j += 2;
          } else if (code[j] === '$' && code[j + 1] === '(' && code[j + 2] !== '(') {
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
      if (ch === '$' && code[i + 1] === '(' && code[i + 2] !== '(') {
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
      if (ch === '$' && code[i + 1] === '(' && code[i + 2] === '(') {
        const close = code.indexOf('))', i + 3);
        const end = close === -1 ? n : close + 2;
        const s = code.slice(i, end);
        text += s;
        bare += s;
        i = end;
        continue;
      }
      if (ch === '$' && code[i + 1] === '{') {
        const close = code.indexOf('}', i + 2);
        const end = close === -1 ? n : close + 1;
        const s = code.slice(i, end);
        text += s;
        bare += s;
        i = end;
        continue;
      }
      if (ch === '`') {
        const e = code.indexOf('`', i + 1);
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
      // could not consume anything (stray character): skip it so we always make progress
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
    if (c === '\\') {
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
      while (j < code.length && code[j] !== '"') j += code[j] === '\\' ? 2 : 1;
      i = j;
      continue;
    }
    if (c === '(') depth++;
    else if (c === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

const KEYWORDS = new Set(['if', 'then', 'elif', 'else', 'fi', 'while', 'until', 'do', 'done', 'for', 'case', 'esac', '!', '{', '}', 'time', 'function', 'select', 'in']);
const WRAPPERS = new Set(['exec', 'command', 'builtin', 'nohup', 'sudo', 'doas', 'env', 'nice', 'ionice', 'stdbuf', 'setsid']);
const ASSIGN = /^[A-Za-z_][A-Za-z0-9_]*\+?=/;

/**
 * Resolve the real command of a parsed simple command.
 * @returns {{name:string, word:Word, args:Word[], assigns:Word[], wrappers:string[]} | null}
 */
export function resolveCommand(cmd) {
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
      if (w.text === 'for' || w.text === 'case' || w.text === 'select' || w.text === 'function') return null;
      i++;
      continue;
    }
    if (!w.sq && !w.dq && WRAPPERS.has(w.text)) {
      wrappers.push(w.text);
      i++;
      // skip the wrapper's own flags (and, for env, its assignments)
      while (i < words.length && (/^-/.test(words[i].text) || (w.text === 'env' && ASSIGN.test(words[i].bare)))) {
        const flag = words[i].text;
        i++;
        if (w.text === 'sudo' && /^-[ugCDhpRrTt]$/.test(flag)) i++;
      }
      continue;
    }
    break;
  }
  if (i >= words.length) return assigns.length ? { name: '', word: assigns[0], args: [], assigns, wrappers } : null;
  const word = words[i];
  if (/^\[\[?$/.test(word.text) && !word.sq && !word.dq) return { name: word.text, word, args: words.slice(i + 1), assigns, wrappers };
  let name = word.text;
  if (!name.startsWith('.') && !name.startsWith('$') && name.includes('/')) name = name.slice(name.lastIndexOf('/') + 1);
  return { name, word, args: words.slice(i + 1), assigns, wrappers };
}

/** Commands hidden inside another command: `xargs cmd`, `find -exec cmd`, `sh -c "cmd"`, `timeout 5 cmd`. */
export function nestedCommands(resolved) {
  const out = [];
  if (!resolved) return out;
  const { name, args } = resolved;
  const pseudo = (words) => {
    if (words.length) out.push({ start: words[0].start, end: words[words.length - 1].start, words, op: null, nextOp: null });
  };
  if (name === 'xargs') {
    let i = 0;
    while (i < args.length && args[i].text.startsWith('-')) {
      const f = args[i].text;
      i++;
      if (/^-(I|n|P|d|L|s|E|a)$/.test(f)) i++;
    }
    pseudo(args.slice(i));
  } else if (name === 'find') {
    for (let i = 0; i < args.length; i++) {
      if (/^-(exec|execdir|ok|okdir)$/.test(args[i].text)) {
        let j = i + 1;
        while (j < args.length && args[j].text !== ';' && args[j].text !== '+' && args[j].raw !== '\\;') j++;
        pseudo(args.slice(i + 1, j));
        i = j;
      }
    }
  } else if (name === 'timeout' || name === 'watch') {
    let i = 0;
    while (i < args.length && args[i].text.startsWith('-')) i++;
    if (name === 'timeout') i++;
    pseudo(args.slice(i));
  } else if ((name === 'sh' || name === 'bash' || name === 'zsh' || name === 'dash') && args.length) {
    const ci = args.findIndex((a) => /^-[a-z]*c$/.test(a.text));
    if (ci !== -1 && args[ci + 1] && (args[ci + 1].sq || args[ci + 1].dq)) {
      for (const c of parseCommands(args[ci + 1].text, args[ci + 1].start + 1)) out.push(c);
    }
  }
  return out;
}

/** Every command in a script, including the nested ones, each resolved. */
export function allCommands(code, base = 0) {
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

/**
 * Blank the contents of quoted strings, keeping offsets. With `double: false` only
 * single-quoted text is blanked, because "${var//a/b}" is still an expansion.
 * A $(command) inside double quotes is code again, with quoting of its own.
 */
export function blankQuoted(code, { double = true } = {}) {
  const out = code.split('');
  const n = code.length;
  /** each frame is 'dq' (inside double quotes) or a number: the paren depth inside a $( ) */
  const stack = [];
  let i = 0;
  while (i < n) {
    const c = code[i];
    const top = stack.length ? stack[stack.length - 1] : null;
    if (top === 'dq') {
      if (c === '\\') {
        if (double) {
          out[i] = ' ';
          if (i + 1 < n && code[i + 1] !== '\n') out[i + 1] = ' ';
        }
        i += 2;
      } else if (c === '"') {
        stack.pop();
        i++;
      } else if (c === '$' && code[i + 1] === '(' && code[i + 2] !== '(') {
        stack.push(0);
        i += 2;
      } else {
        if (double && c !== '\n' && c !== '$' && c !== '{' && c !== '}') out[i] = ' ';
        i++;
      }
      continue;
    }
    // code (top level, or inside a command substitution)
    if (c === '\\') {
      i += 2;
    } else if (c === "'") {
      const e = code.indexOf("'", i + 1);
      const end = e === -1 ? n : e;
      for (let k = i + 1; k < end; k++) if (out[k] !== '\n') out[k] = ' ';
      i = end + 1;
    } else if (c === '"') {
      stack.push('dq');
      i++;
    } else if (c === '$' && code[i + 1] === '(' && code[i + 2] !== '(') {
      stack.push(0);
      i += 2;
    } else if (c === '(' && typeof top === 'number') {
      stack[stack.length - 1]++;
      i++;
    } else if (c === ')' && typeof top === 'number') {
      if (top === 0) stack.pop();
      else stack[stack.length - 1]--;
      i++;
    } else i++;
  }
  return out.join('');
}
