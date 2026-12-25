// "It works on my machine" usually arrives as one line of someone else's error output.
// This matches that line against the error messages each rule is known to produce.

import { RULES } from './rules/index.js';

function norm(s) {
  return String(s)
    .toLowerCase()
    .replace(/[\u2018\u2019\u201c\u201d`"]/g, "'")
    .replace(/\\\\/g, '\\')
    .replace(/\s+/g, ' ')
    .trim();
}

const INDEX = RULES.flatMap((r) => r.symptoms.map((s) => ({ rule: r, symptom: s, n: norm(s) }))).filter((e) => e.n.length >= 8);

/**
 * @param {string} text an error message, a few lines of a log, or a whole CI log
 * @returns {{rule:object, symptom:string, score:number}[]} best match first, one entry per rule
 */
export function explain(text) {
  const hay = norm(text);
  if (!hay) return [];
  const best = new Map();
  for (const e of INDEX) {
    let score = 0;
    if (hay.includes(e.n)) score = e.n.length + 20;
    else if (hay.length >= 12 && e.n.includes(hay)) score = hay.length;
    if (!score) continue;
    const prev = best.get(e.rule.id);
    if (!prev || prev.score < score) best.set(e.rule.id, { rule: e.rule, symptom: e.symptom, score });
  }
  // messages whose middle part varies ('MY_VAR' is not recognized ...) are matched by pattern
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

export const SYMPTOM_COUNT = INDEX.length;
