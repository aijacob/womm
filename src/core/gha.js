// Just enough of GitHub Actions to answer one question: on which operating systems does this
// step run? That needs the matrix expanded into its combinations and each `if:` evaluated
// against them. Anything that depends on data womm cannot see (github.*, inputs.*, secrets.*)
// evaluates to UNKNOWN, and an unknown condition is treated as "may run".

import { WINDOWS, MACOS, LINUX } from './meta.js';

export const UNKNOWN = Symbol('unknown');
const RUNNER_OS = { windows: 'Windows', macos: 'macOS', linux: 'Linux' };

export function osOfLabel(label) {
  const s = String(label);
  if (/windows/i.test(s)) return WINDOWS;
  if (/macos|mac-os|\bmac\b|darwin|\bosx\b/i.test(s)) return MACOS;
  if (/ubuntu|linux|debian|fedora|alpine|centos|\barch\b|buildjet|depot|blacksmith|namespace-profile|warp-|ubicloud/i.test(s)) return LINUX;
  return null;
}

// ---------------------------------------------------------------- expressions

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
      let s = '';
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
      out.push({ t: 'str', v: s });
      i = j + 1;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (['==', '!=', '&&', '||', '<=', '>='].includes(two)) {
      out.push({ t: 'op', v: two });
      i += 2;
      continue;
    }
    if ('()!,<>[].'.includes(c)) {
      out.push({ t: 'op', v: c });
      i++;
      continue;
    }
    let m = /^-?\d+(?:\.\d+)?/.exec(src.slice(i));
    if (m) {
      out.push({ t: 'num', v: Number(m[0]) });
      i += m[0].length;
      continue;
    }
    m = /^[A-Za-z_][\w-]*/.exec(src.slice(i));
    if (m) {
      out.push({ t: 'id', v: m[0] });
      i += m[0].length;
      continue;
    }
    throw new Error('unexpected character ' + c);
  }
  return out;
}

function truthy(v) {
  if (v === UNKNOWN) return UNKNOWN;
  return !(v === false || v === null || v === undefined || v === 0 || v === '' || (typeof v === 'number' && Number.isNaN(v)));
}

function looseEq(a, b) {
  if (a === UNKNOWN || b === UNKNOWN) return UNKNOWN;
  if (typeof a === 'string' && typeof b === 'string') return a.toLowerCase() === b.toLowerCase();
  if (a == null && b == null) return true;
  if (typeof a === 'object' || typeof b === 'object') return a === b;
  const num = (v) => (v === null || v === undefined ? 0 : v === true ? 1 : v === false ? 0 : v === '' ? 0 : Number(v));
  if (typeof a !== typeof b) return num(a) === num(b);
  return a === b;
}

/**
 * Evaluate a GitHub Actions expression.
 * @param {string} expr with or without the ${{ }} wrapper
 * @param {{matrix?:object, runnerOs?:string|null}} scope
 * @returns the value, or UNKNOWN
 */
export function evaluate(expr, scope = {}) {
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
  const isOp = (v) => peek() && peek().t === 'op' && peek().v === v;
  const eat = (v) => {
    if (!isOp(v)) throw new Error('expected ' + v);
    pos++;
  };

  function parseOr() {
    let left = parseAnd();
    while (isOp('||')) {
      pos++;
      const right = parseAnd();
      const lt = truthy(left);
      if (lt === true) continue; // short circuit: keep left
      if (lt === false) left = right;
      else left = truthy(right) === true ? right : UNKNOWN;
    }
    return left;
  }
  function parseAnd() {
    let left = parseEq();
    while (isOp('&&')) {
      pos++;
      const right = parseEq();
      const lt = truthy(left);
      if (lt === false) continue; // keep the falsy left
      if (lt === true) left = right;
      else left = truthy(right) === false ? right : UNKNOWN;
    }
    return left;
  }
  function parseEq() {
    let left = parseUnary();
    while (peek() && peek().t === 'op' && ['==', '!=', '<', '>', '<=', '>='].includes(peek().v)) {
      const op = tokens[pos++].v;
      const right = parseUnary();
      if (op === '==') left = looseEq(left, right);
      else if (op === '!=') {
        const e = looseEq(left, right);
        left = e === UNKNOWN ? UNKNOWN : !e;
      } else if (left === UNKNOWN || right === UNKNOWN) left = UNKNOWN;
      else {
        const a = Number(left);
        const b = Number(right);
        left = op === '<' ? a < b : op === '>' ? a > b : op === '<=' ? a <= b : a >= b;
      }
    }
    return left;
  }
  function parseUnary() {
    if (isOp('!')) {
      pos++;
      const v = truthy(parseUnary());
      return v === UNKNOWN ? UNKNOWN : !v;
    }
    return parsePrimary();
  }
  function parsePrimary() {
    const t = tokens[pos++];
    if (!t) throw new Error('unexpected end');
    if (t.t === 'str' || t.t === 'num') return t.v;
    if (t.t === 'op' && t.v === '(') {
      const v = parseOr();
      eat(')');
      return v;
    }
    if (t.t !== 'id') throw new Error('unexpected token');
    if (t.v === 'true') return true;
    if (t.v === 'false') return false;
    if (t.v === 'null') return null;
    if (isOp('(')) {
      pos++;
      const args = [];
      while (!isOp(')')) {
        args.push(parseOr());
        if (isOp(',')) pos++;
        else if (!isOp(')')) throw new Error('bad call');
      }
      pos++;
      return call(t.v.toLowerCase(), args);
    }
    // a context: matrix.os, runner.os, matrix['os'], github.event_name ...
    let value = t.v === 'matrix' ? (scope.matrix ?? UNKNOWN) : t.v === 'runner' ? { os: scope.runnerOs ? RUNNER_OS[scope.runnerOs] : UNKNOWN } : UNKNOWN;
    let first = true;
    while (isOp('.') || isOp('[')) {
      let key;
      if (isOp('.')) {
        pos++;
        const k = tokens[pos++];
        if (!k || (k.t !== 'id' && k.t !== 'op')) throw new Error('bad property');
        key = k.v;
        if (key === '*') {
          value = UNKNOWN;
          continue;
        }
      } else {
        pos++;
        const k = parseOr();
        eat(']');
        key = k;
      }
      if (value === UNKNOWN || key === UNKNOWN) value = UNKNOWN;
      else if (value && typeof value === 'object') {
        const has = Object.prototype.hasOwnProperty.call(value, key);
        // a matrix key that no combination defines is an empty value; unknown runner fields are unknown
        value = has ? value[key] : t.v === 'matrix' ? null : UNKNOWN;
      } else value = first && t.v !== 'matrix' ? UNKNOWN : null;
      first = false;
    }
    return value;
  }
  function call(name, args) {
    const str = (v) => (v === null || v === undefined ? '' : String(v));
    if (name === 'always') return true;
    if (name === 'success') return true; // the usual case; a failed earlier step is not our concern
    if (name === 'failure' || name === 'cancelled') return UNKNOWN;
    if (args.includes(UNKNOWN)) return UNKNOWN;
    if (name === 'contains') {
      if (Array.isArray(args[0])) return args[0].some((x) => looseEq(x, args[1]) === true);
      return str(args[0]).toLowerCase().includes(str(args[1]).toLowerCase());
    }
    if (name === 'startswith') return str(args[0]).toLowerCase().startsWith(str(args[1]).toLowerCase());
    if (name === 'endswith') return str(args[0]).toLowerCase().endsWith(str(args[1]).toLowerCase());
    if (name === 'format') return str(args[0]).replace(/\{(\d+)\}/g, (_, n) => str(args[Number(n) + 1]));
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

/** true, false or UNKNOWN for a step or job `if:`. */
export function evalCondition(expr, scope) {
  if (expr == null || expr === '') return true;
  return truthy(evaluate(expr, scope));
}

/** Replace every ${{ ... }} in a string. Returns UNKNOWN if any part is unknown. */
export function interpolate(text, scope) {
  let unknown = false;
  const out = String(text).replace(/\$\{\{([\s\S]*?)\}\}/g, (_, e) => {
    const v = evaluate(e, scope);
    if (v === UNKNOWN) {
      unknown = true;
      return '';
    }
    return v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  });
  return unknown ? UNKNOWN : out;
}

// ---------------------------------------------------------------- matrix

function sameValue(a, b) {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Expand `strategy.matrix` into its combinations, following GitHub's include and exclude rules.
 * Returns null when the matrix is built at run time (an expression) and cannot be known.
 */
export function expandMatrix(matrix) {
  if (matrix == null) return [{}];
  if (typeof matrix !== 'object' || Array.isArray(matrix)) return null;
  const keys = Object.keys(matrix).filter((k) => k !== 'include' && k !== 'exclude');
  for (const k of keys) {
    if (!Array.isArray(matrix[k])) {
      if (typeof matrix[k] === 'string' && matrix[k].includes('${{')) return null;
      matrix = { ...matrix, [k]: [matrix[k]] };
    }
  }
  if ((typeof matrix.include === 'string' && matrix.include.includes('${{')) || (typeof matrix.exclude === 'string' && matrix.exclude.includes('${{'))) return null;
  let combos = keys.length ? [{}] : [];
  for (const k of keys) combos = combos.flatMap((c) => matrix[k].map((v) => ({ ...c, [k]: v })));
  for (const ex of Array.isArray(matrix.exclude) ? matrix.exclude : []) {
    if (!ex || typeof ex !== 'object') continue;
    combos = combos.filter((c) => !Object.keys(ex).every((k) => sameValue(c[k], ex[k])));
  }
  const added = [];
  for (const inc of Array.isArray(matrix.include) ? matrix.include : []) {
    if (!inc || typeof inc !== 'object') continue;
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

/**
 * Operating system of one matrix combination, from the job's `runs-on`.
 * @returns {string|null} windows, macos, linux, or null when it cannot be told
 */
export function runnerOs(runsOn, combo) {
  const labels = [];
  const walk = (v) => {
    if (v == null) return;
    if (Array.isArray(v)) v.forEach(walk);
    else if (typeof v === 'object') walk(v.labels ?? v.group ?? Object.values(v));
    else labels.push(String(v));
  };
  walk(runsOn);
  let found = null;
  for (const raw of labels) {
    let label = raw;
    if (raw.includes('${{')) {
      const whole = /^\s*\$\{\{([\s\S]*)\}\}\s*$/.exec(raw);
      const v = whole ? evaluate(whole[1], { matrix: combo }) : interpolate(raw, { matrix: combo });
      if (v === UNKNOWN || v == null) continue;
      if (Array.isArray(v) || typeof v === 'object') {
        const inner = runnerOs(v, combo);
        if (inner) found = found || inner;
        continue;
      }
      label = String(v);
    }
    const os = osOfLabel(label);
    if (os) found = found || os;
  }
  return found;
}
