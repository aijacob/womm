// Makefiles. The recipes are shell and are checked by the shell rules. This file checks the
// Makefile language itself: macOS ships GNU Make 3.81 from 2006.

import { defineRule, MACOS } from '../meta.js';
import { collectContexts } from '../contexts.js';

export const rules = [
  defineRule({
    id: 'make/needs-newer-make',
    title: 'Makefile needs a newer make than macOS ships',
    breaks: [MACOS],
    summary: 'The make that comes with macOS is GNU Make 3.81 (2006). .ONESHELL, `!=`, `::=`, $(file ...) and grouped targets (&:) were added later. 3.81 does not report most of them as errors: it silently does something else.',
    symptoms: ['*** missing separator.  Stop.', '*** recipe commences before first target.  Stop.', 'GNU Make 3.81'],
    fix: 'Avoid the newer feature, or ask macOS users to install a current make (`brew install make`, then run `gmake`) and say so in the README.',
    refs: ['https://www.gnu.org/software/make/manual/make.html#One-Shell', 'https://git.savannah.gnu.org/cgit/make.git/tree/NEWS'],
  }),
];

const FEATURES = [
  [/^\.ONESHELL\s*:/, '.ONESHELL', '3.82', 'make 3.81 ignores it, so each recipe line still runs in its own shell and `cd` or variables do not carry over'],
  [/^\.RECIPEPREFIX\s*[:+?]?=/, '.RECIPEPREFIX', '3.82', 'make 3.81 ignores it and stops with "missing separator"'],
  [/^(?:export\s+|override\s+)?[A-Za-z_][\w.-]*\s*!=\s*\S/, 'the != shell assignment', '4.0', 'make 3.81 creates a variable whose name ends in "!" and leaves yours empty'],
  [/^(?:export\s+|override\s+)?[A-Za-z_][\w.-]*\s*::=/, 'the ::= assignment', '4.0', 'make 3.81 stops with "missing separator"'],
  [/\$\(file\s+[<>]/, '$(file ...)', '4.0', 'make 3.81 expands it to nothing and writes no file'],
  [/^[^#\t=:]+&:(?!=)/, 'grouped targets (&:)', '4.3', 'make 3.81 reads "&" as one more target name'],
  [/\$\((?:let|intcmp)\s/, '$(let ...) / $(intcmp ...)', '4.4', 'make 3.81 expands it to nothing'],
  [/^\.EXTRA_PREREQS\s*[:+?]?=/, '.EXTRA_PREREQS', '4.3', 'make 3.81 treats it as an ordinary variable'],
  [/^undefine\s+\S/, 'the undefine directive', '3.82', 'make 3.81 stops with "missing separator"'],
];

export async function run(ctx) {
  const { repo } = ctx;
  const ctxs = await collectContexts(repo);
  for (const mk of ctxs.makefiles) {
    if (/\bMAKE_VERSION\b|\bgmake\b/.test(mk.text)) continue;
    const seen = new Set();
    mk.lines.forEach((line, i) => {
      if (line.startsWith('\t') || /^\s*#/.test(line)) return;
      for (const [re, what, version, effect] of FEATURES) {
        if (seen.has(what) || !re.test(line)) continue;
        seen.add(what);
        ctx.report({
          rule: 'make/needs-newer-make',
          file: mk.file,
          line: i + 1,
          severity: 'warn',
          message: `${what} needs GNU Make ${version}. macOS ships 3.81: ${effect}.`,
          snippet: line.trim().slice(0, 140),
        });
      }
    });
  }
}
