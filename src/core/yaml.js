// A compact YAML reader for the files womm cares about: GitHub workflows, conda environments,
// pnpm and yarn settings, compose files. It keeps line numbers, which a general YAML library
// would make awkward. It covers block maps and sequences, flow collections, quoted and plain
// scalars, block scalars, anchors, aliases and merge keys. It is checked against the `yaml`
// package on several hundred real workflow files in the test suite.

/**
 * @typedef {{t:'map', line:number, entries:{key:string, line:number, value:YNode|null}[]}} YMap
 * @typedef {{t:'seq', line:number, items:(YNode|null)[]}} YSeq
 * @typedef {{t:'scalar', line:number, v:any, block?:boolean, bodyLine?:number, quoted?:boolean}} YScalar
 * @typedef {YMap|YSeq|YScalar} YNode
 */

export function parseYaml(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const anchors = new Map();
  let pos = 0;

  const indentOf = (line) => {
    let i = 0;
    while (i < line.length && line[i] === ' ') i++;
    return i;
  };
  const isBlank = (line) => {
    const t = line.trim();
    return t === '' || t[0] === '#' || t === '---' || t === '...' || /^%[A-Z]/.test(t);
  };
  const skipBlank = () => {
    while (pos < lines.length && isBlank(lines[pos])) pos++;
  };

  function parseNode(minIndent) {
    skipBlank();
    if (pos >= lines.length) return null;
    const line = lines[pos];
    const ind = indentOf(line);
    if (ind < minIndent) return null;
    const content = line.slice(ind);
    if (content === '-' || content.startsWith('- ')) return parseSeq(ind);
    if (findKeySplit(content) !== -1) return parseMap(ind);
    const lineNo = pos + 1;
    pos++;
    return parseValue(stripComment(content).trim(), ind - 1, lineNo);
  }

  function parseMap(indent) {
    /** @type {YMap} */
    const node = { t: 'map', line: pos + 1, entries: [] };
    while (true) {
      skipBlank();
      if (pos >= lines.length) break;
      const line = lines[pos];
      if (indentOf(line) !== indent) break;
      const content = line.slice(indent);
      if (content === '-' || content.startsWith('- ')) break;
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
    /** @type {YSeq} */
    const node = { t: 'seq', line: pos + 1, items: [] };
    while (true) {
      skipBlank();
      if (pos >= lines.length) break;
      const line = lines[pos];
      if (indentOf(line) !== indent) break;
      const content = line.slice(indent);
      if (!(content === '-' || content.startsWith('- '))) break;
      const after = content.slice(1);
      const rest = after.trimStart();
      const itemIndent = indent + 1 + (after.length - rest.length);
      const restNoComment = stripComment(rest).trim();
      if (restNoComment === '') {
        pos++;
        node.items.push(parseNode(indent + 1));
      } else if (rest === '-' || rest.startsWith('- ')) {
        lines[pos] = ' '.repeat(itemIndent) + rest;
        node.items.push(parseSeq(itemIndent));
      } else if (!/^[[{|>&*!]/.test(rest) && findKeySplit(rest) !== -1) {
        lines[pos] = ' '.repeat(itemIndent) + rest;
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
    // anchors, aliases, tags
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

    if (rest === '') {
      skipBlank();
      if (pos >= lines.length) return scalar(null, lineNo);
      const next = lines[pos];
      const ind = indentOf(next);
      if (ind > parentIndent) return parseNode(parentIndent + 1);
      const c = next.slice(ind);
      if (ind === parentIndent && (c === '-' || c.startsWith('- '))) return parseSeq(ind);
      return scalar(null, lineNo);
    }

    if (rest[0] === '|' || rest[0] === '>') {
      const hm = /^([|>])([+-]?)(\d?)([+-]?)\s*$/.exec(rest);
      if (hm) return parseBlockScalar(hm[1], hm[2] || hm[4], hm[3] ? Number(hm[3]) : 0, parentIndent, lineNo);
    }

    if (rest[0] === '[' || rest[0] === '{') {
      let buf = rest;
      while (!flowBalanced(buf) && pos < lines.length) {
        buf += ' ' + stripComment(lines[pos]).trim();
        pos++;
      }
      const fp = { s: buf, i: 0 };
      const node = parseFlow(fp, lineNo);
      return node;
    }

    if (rest[0] === '"' || rest[0] === "'") {
      let buf = rest;
      let guard = 0;
      while (closingQuote(buf) === -1 && pos < lines.length && guard++ < 200) {
        buf += ' ' + lines[pos].trim();
        pos++;
      }
      const end = closingQuote(buf);
      if (end !== -1) {
        const node = scalar(unquote(buf.slice(0, end + 1)), lineNo);
        node.quoted = true;
        return node;
      }
      return scalar(buf, lineNo);
    }

    // plain scalar, possibly continued on more-indented lines
    let buf = rest;
    while (pos < lines.length) {
      const next = lines[pos];
      if (next.trim() === '') {
        // a blank line ends the scalar unless more indented text follows
        let look = pos;
        while (look < lines.length && lines[look].trim() === '') look++;
        if (look < lines.length && indentOf(lines[look]) > parentIndent && !isBlank(lines[look]) && parentIndent >= 0) {
          pos = look;
          continue;
        }
        break;
      }
      if (indentOf(next) <= parentIndent || parentIndent < 0) break;
      if (next.trim()[0] === '#') {
        pos++;
        continue;
      }
      buf += ' ' + stripComment(next).trim();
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
      if (line.trim() === '') {
        body.push('');
        pos++;
        continue;
      }
      const ind = indentOf(line);
      if (blockIndent === -1) {
        if (ind <= parentIndent) break;
        blockIndent = ind;
      }
      if (ind < blockIndent) break;
      body.push(line.slice(blockIndent));
      pos++;
    }
    // trailing blank lines belong to the chomping indicator
    let trailing = 0;
    while (body.length && body[body.length - 1] === '') {
      body.pop();
      trailing++;
    }
    pos -= trailing; // let the caller see those blank lines again (harmless)
    let v;
    if (style === '|') v = body.join('\n');
    else {
      v = '';
      for (let i = 0; i < body.length; i++) {
        const cur = body[i];
        if (i === 0) v = cur;
        else if (cur === '') v += '\n';
        else if (body[i - 1] === '' || /^\s/.test(cur) || /^\s/.test(body[i - 1])) v += (body[i - 1] === '' ? '' : '\n') + cur;
        else v += ' ' + cur;
      }
    }
    if (chomp !== '-' && body.length) v += '\n';
    if (chomp === '+') v += '\n'.repeat(trailing);
    const node = scalar(v, lineNo);
    node.block = true;
    node.bodyLine = bodyLine;
    node.literal = style === '|';
    return node;
  }

  function parseFlow(fp, lineNo) {
    skipWs(fp);
    const c = fp.s[fp.i];
    if (c === '[') {
      fp.i++;
      /** @type {YSeq} */
      const node = { t: 'seq', line: lineNo, items: [] };
      while (fp.i < fp.s.length) {
        skipWs(fp);
        if (fp.s[fp.i] === ']') {
          fp.i++;
          break;
        }
        node.items.push(parseFlow(fp, lineNo));
        skipWs(fp);
        if (fp.s[fp.i] === ',') fp.i++;
        else if (fp.s[fp.i] === ']') {
          fp.i++;
          break;
        } else if (fp.i >= fp.s.length) break;
      }
      return node;
    }
    if (c === '{') {
      fp.i++;
      /** @type {YMap} */
      const node = { t: 'map', line: lineNo, entries: [] };
      while (fp.i < fp.s.length) {
        skipWs(fp);
        if (fp.s[fp.i] === '}') {
          fp.i++;
          break;
        }
        const key = flowScalar(fp, true);
        skipWs(fp);
        let value = scalar(null, lineNo);
        if (fp.s[fp.i] === ':') {
          fp.i++;
          value = parseFlow(fp, lineNo);
        }
        node.entries.push({ key: String(key.v), line: lineNo, value });
        skipWs(fp);
        if (fp.s[fp.i] === ',') fp.i++;
        else if (fp.s[fp.i] === '}') {
          fp.i++;
          break;
        } else if (fp.i >= fp.s.length) break;
      }
      return node;
    }
    if (c === '*') {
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
    let depth = 0; // tolerate ${{ ... }} expressions, which contain braces and commas
    while (j < fp.s.length) {
      const ch = fp.s[j];
      if (ch === '$' && fp.s[j + 1] === '{' && fp.s[j + 2] === '{') {
        const e = fp.s.indexOf('}}', j);
        j = e === -1 ? fp.s.length : e + 2;
        continue;
      }
      if (ch === '{' || ch === '[') depth++;
      if ((ch === '}' || ch === ']') && depth > 0) {
        depth--;
        j++;
        continue;
      }
      if (depth === 0 && (ch === ',' || ch === ']' || ch === '}')) break;
      if (depth === 0 && isKey && ch === ':' && (fp.s[j + 1] === ' ' || j + 1 >= fp.s.length)) break;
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
  return { t: 'scalar', line, v };
}

function skipWs(fp) {
  while (fp.i < fp.s.length && /\s/.test(fp.s[fp.i])) fp.i++;
}

function typed(s) {
  if (s === '' || s === '~' || s === 'null' || s === 'Null' || s === 'NULL') return null;
  if (s === 'true' || s === 'True' || s === 'TRUE') return true;
  if (s === 'false' || s === 'False' || s === 'FALSE') return false;
  // numbers the way the YAML 1.2 core schema reads them
  if (/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/.test(s)) return Number(s);
  if (/^0x[0-9a-fA-F]+$/.test(s)) return parseInt(s.slice(2), 16);
  if (/^0o[0-7]+$/.test(s)) return parseInt(s.slice(2), 8);
  if (/^[-+]?\.(?:inf|Inf|INF)$/.test(s)) return s[0] === '-' ? -Infinity : Infinity;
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
    } else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') depth--;
  }
  return depth <= 0;
}

/** Index of the closing quote of a string that starts at s[0], or -1. */
function closingQuote(s) {
  const q = s[0];
  for (let i = 1; i < s.length; i++) {
    if (q === '"' && s[i] === '\\') {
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

const DQ_ESCAPES = { 0: '\0', a: '\x07', b: '\b', t: '\t', n: '\n', v: '\v', f: '\f', r: '\r', e: '\x1b', N: '\x85', _: '\xa0', L: '\u2028', P: '\u2029' };

function unquote(s) {
  if (s.length >= 2 && s[0] === '"' && s[s.length - 1] === '"') {
    return s.slice(1, -1).replace(/\\(x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|[\s\S])/g, (whole, c) => {
      if (c.length > 1) {
        const code = parseInt(c.slice(1), 16);
        return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
      }
      return DQ_ESCAPES[c] ?? c;
    });
  }
  if (s.length >= 2 && s[0] === "'" && s[s.length - 1] === "'") return s.slice(1, -1).replace(/''/g, "'");
  return s;
}

/** Position of the `:` that ends a mapping key at the start of `content`, or -1. */
function findKeySplit(content) {
  let i = 0;
  const c0 = content[0];
  if (c0 === '"' || c0 === "'") {
    const e = closingQuote(content);
    if (e === -1) return -1;
    i = e + 1;
    while (content[i] === ' ') i++;
    return content[i] === ':' && (i + 1 >= content.length || content[i + 1] === ' ') ? i : -1;
  }
  if (c0 === '[' || c0 === '{' || c0 === '|' || c0 === '>' || c0 === '#' || c0 === '&' || c0 === '*' || c0 === '!' || c0 === '%' || c0 === '@' || c0 === '`') {
    if (c0 !== '&' && c0 !== '*' && c0 !== '!') return -1;
  }
  for (; i < content.length; i++) {
    const c = content[i];
    if (c === '#' && i > 0 && content[i - 1] === ' ') return -1;
    if (c === ':' && (i + 1 >= content.length || content[i + 1] === ' ')) return i;
    if (c === '$' && content[i + 1] === '{' && content[i + 2] === '{') {
      const e = content.indexOf('}}', i);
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
      if (c === '\\') i++;
      else if (c === '"') inD = false;
    } else if (inS) {
      if (c === "'") inS = false;
    } else if (c === '"' && (i === 0 || /[\s[{,:]/.test(s[i - 1]))) inD = true;
    else if (c === "'" && (i === 0 || /[\s[{,:]/.test(s[i - 1]))) inS = true;
    else if (c === '#' && (i === 0 || s[i - 1] === ' ' || s[i - 1] === '\t')) return s.slice(0, i);
  }
  return s;
}

/** Plain JS value for a node (merge keys applied). */
export function toJS(node) {
  if (!node) return null;
  if (node.t === 'scalar') return node.v;
  if (node.t === 'seq') return node.items.map(toJS);
  const out = {};
  for (const e of node.entries) {
    if (e.key === '<<') {
      const merged = toJS(e.value);
      for (const part of Array.isArray(merged) ? merged : [merged]) {
        if (part && typeof part === 'object') for (const k of Object.keys(part)) if (!(k in out)) out[k] = part[k];
      }
    } else out[e.key] = toJS(e.value);
  }
  return out;
}

/** Walk into nested maps: yget(root, 'jobs', 'build', 'steps'). */
export function yget(node, ...keys) {
  let cur = node;
  for (const k of keys) {
    if (!cur || cur.t !== 'map') return null;
    const e = cur.entries.find((x) => x.key === k);
    if (!e) return null;
    cur = e.value;
  }
  return cur;
}

export function yentries(node) {
  return node && node.t === 'map' ? node.entries : [];
}

export function yitems(node) {
  return node && node.t === 'seq' ? node.items.filter(Boolean) : [];
}
