// Python scanner: blanks comments and the contents of triple-quoted strings (docstrings are
// full of example code that must not be linted). Single-line strings are kept.

/**
 * @returns {{code:string, comments:{start:number,end:number,text:string}[]}}
 */
export function maskPy(src) {
  const n = src.length;
  const out = src.split('');
  const comments = [];
  const blank = (a, b) => {
    for (let k = a; k < b; k++) if (out[k] !== '\n' && out[k] !== '\r') out[k] = ' ';
  };
  let i = 0;
  while (i < n) {
    const c = src[i];
    if (c === '#') {
      let e = src.indexOf('\n', i);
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
          if (src[e] === '\\') {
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
        if (ch === '\\') {
          j += 2;
          continue;
        }
        if (ch === c || ch === '\n') break;
        j++;
      }
      i = Math.min(j + 1, n);
      continue;
    }
    i++;
  }
  return { code: out.join(''), comments };
}

/** Leading whitespace width of the line containing `offset` (tabs count as 8). */
export function indentAt(text, lineStart) {
  let w = 0;
  for (let i = lineStart; i < text.length; i++) {
    const c = text[i];
    if (c === ' ') w++;
    else if (c === '\t') w += 8 - (w % 8);
    else break;
  }
  return w;
}
