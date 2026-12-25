// A small JavaScript/TypeScript scanner. It does not build a syntax tree. It only answers
// "is this character code, a comment or a string?", which is what lets regex rules stay precise.

const REGEX_AFTER_CHAR = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '<', '>', '~', '^']);
const REGEX_AFTER_WORD = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);

function isIdent(c) {
  return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c === '_' || c === '$';
}

/**
 * @returns {{code:string, bare:string, comments:{start:number,end:number,text:string}[]}}
 *   code: source with comments blanked (strings kept)
 *   bare: source with comments and string contents blanked (quotes kept)
 * Offsets and line numbers are identical in all three.
 */
export function maskJs(src) {
  const n = src.length;
  const code = src.split('');
  const bare = src.split('');
  const comments = [];
  const blank = (arr, a, b) => {
    for (let k = a; k < b; k++) if (arr[k] !== '\n' && arr[k] !== '\r') arr[k] = ' ';
  };

  let i = 0;
  let lastSig = ''; // last significant character
  let lastWord = ''; // identifier that ended just before the current position
  const tpl = []; // stack of brace depths for `${ ... }` inside template literals

  // shebang
  if (src.startsWith('#!')) {
    const e = src.indexOf('\n');
    const end = e === -1 ? n : e;
    comments.push({ start: 0, end, text: src.slice(0, end) });
    blank(code, 0, end);
    blank(bare, 0, end);
    i = end;
  }

  const readTemplate = (start) => {
    // start is the index after the opening backtick or after a closing `}` of an expression
    let j = start;
    while (j < n) {
      const c = src[j];
      if (c === '\\') {
        j += 2;
        continue;
      }
      if (c === '`') {
        blank(bare, start, j);
        return { end: j + 1, expr: false };
      }
      if (c === '$' && src[j + 1] === '{') {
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

    if (c === '/' && d === '/') {
      let e = src.indexOf('\n', i);
      if (e === -1) e = n;
      comments.push({ start: i, end: e, text: src.slice(i, e) });
      blank(code, i, e);
      blank(bare, i, e);
      i = e;
      continue;
    }
    if (c === '/' && d === '*') {
      let e = src.indexOf('*/', i + 2);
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
        if (ch === '\\') {
          j += 2;
          continue;
        }
        if (ch === c || ch === '\n') break;
        j++;
      }
      blank(bare, i + 1, Math.min(j, n));
      i = Math.min(j + 1, n);
      lastSig = '"';
      lastWord = '';
      continue;
    }
    if (c === '`') {
      const r = readTemplate(i + 1);
      i = r.end;
      if (r.expr) tpl.push(0);
      lastSig = r.expr ? '{' : '"';
      lastWord = '';
      continue;
    }
    if (tpl.length) {
      if (c === '{') tpl[tpl.length - 1]++;
      else if (c === '}') {
        if (tpl[tpl.length - 1] === 0) {
          tpl.pop();
          const r = readTemplate(i + 1);
          i = r.end;
          if (r.expr) tpl.push(0);
          lastSig = r.expr ? '{' : '"';
          lastWord = '';
          continue;
        }
        tpl[tpl.length - 1]--;
      }
    }
    if (c === '/') {
      const regexOk = lastSig === '' || REGEX_AFTER_CHAR.has(lastSig) || (lastWord && REGEX_AFTER_WORD.has(lastWord));
      if (regexOk) {
        let j = i + 1;
        let inClass = false;
        let ok = false;
        while (j < n) {
          const ch = src[j];
          if (ch === '\\') {
            j += 2;
            continue;
          }
          if (ch === '\n') break;
          if (ch === '[') inClass = true;
          else if (ch === ']') inClass = false;
          else if (ch === '/' && !inClass) {
            ok = true;
            break;
          }
          j++;
        }
        if (ok) {
          j++;
          while (j < n && isIdent(src[j])) j++; // flags
          i = j;
          lastSig = '"';
          lastWord = '';
          continue;
        }
      }
    }
    if (isIdent(c)) {
      let j = i + 1;
      while (j < n && isIdent(src[j])) j++;
      lastWord = src.slice(i, j);
      lastSig = 'a';
      i = j;
      continue;
    }
    if (c !== ' ' && c !== '\t' && c !== '\n' && c !== '\r') {
      lastSig = c;
      lastWord = '';
    }
    i++;
  }
  return { code: code.join(''), bare: bare.join(''), comments };
}
