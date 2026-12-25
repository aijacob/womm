// Shell code: script files, npm scripts, Makefile recipes, CI steps and Dockerfile RUN lines.
// macOS ships BSD tools and bash 3.2 from 2007. Linux ships GNU tools, and /bin/sh on Debian
// and Ubuntu is dash, not bash. A script written on one fails on the other in a handful of
// well-known ways, and those are what this file looks for.

import { defineRule, MACOS, LINUX, MISSING_ON_MACOS, SH_PLATFORM_GUARD } from '../meta.js';
import { truncate, lineIndex, enclosing } from '../util.js';
import { collectContexts } from '../contexts.js';
import { allCommands, maskSh, blankQuoted } from '../lex-sh.js';

export const rules = [
  defineRule({
    id: 'sh/sed-in-place',
    title: 'sed -i is written for one flavour of sed',
    breaks: [MACOS, LINUX],
    summary: 'GNU sed (Linux) takes `sed -i "s/a/b/" file`. BSD sed (macOS) requires a backup suffix argument: `sed -i "" "s/a/b/" file`. Each form fails on the other system.',
    patterns: [/sed: 1: "[^"]*": (?:invalid command code|extra characters at the end|undefined label|command [a-z] expects)/, /sed: can't read s\//],
    symptoms: ['sed: 1: "', 'invalid command code', 'extra characters at the end of', "sed: can't read s/", 'sed: -i may not be used with stdin', 'undefined label', 'backup files named -e', 'sed: -e expression #1, char'],
    fix: 'Use the one form both accept, a suffix attached to -i: `sed -i.bak "s/a/b/" file && rm file.bak`. Or use `perl -pi -e`.',
    refs: ['https://www.gnu.org/software/sed/manual/sed.html#Command_002dLine-Options', 'https://man.freebsd.org/cgi/man.cgi?query=sed'],
  }),
  defineRule({
    id: 'sh/gnu-option',
    title: 'Command uses an option that only GNU tools have',
    breaks: [MACOS],
    summary: 'macOS ships BSD versions of grep, date, stat, head, find, xargs, cp and friends. They do not have grep -P, date -d, stat -c, head -n -1, find -printf, xargs -d or cp -t, and most of them accept no --long-option.',
    symptoms: ['grep: invalid option -- P', 'date: illegal option -- d', 'usage: date [-jnRu]', 'stat: illegal option -- c', 'head: illegal line count', 'find: illegal option -- n', 'find: -printf: unknown primary or operator', 'xargs: illegal option -- d', 'cp: illegal option -- t', 'illegal option -- -', 'mkdir: illegal option -- -', 'rm: illegal option -- -'],
    fix: 'Use the POSIX form both systems accept, or a tool that behaves the same everywhere (perl, python3, node).',
    refs: ['https://pubs.opengroup.org/onlinepubs/9799919799/idx/utilities.html', 'https://www.gnu.org/software/coreutils/manual/coreutils.html'],
  }),
  defineRule({
    id: 'sh/bsd-option',
    title: 'Command uses an option that only BSD and macOS tools have',
    breaks: [LINUX],
    summary: 'date -v, date -j -f, stat -f "%z" and tail -r exist on macOS and the BSDs. GNU tools on Linux reject them or do something else.',
    symptoms: ["date: invalid option -- 'v'", "date: invalid option -- 'j'", "stat: cannot read file system information for '%", "tail: invalid option -- 'r'", 'md5: command not found', 'gsed: command not found'],
    fix: 'Use the POSIX form both systems accept, or branch on `uname -s`.',
    refs: ['https://pubs.opengroup.org/onlinepubs/9799919799/idx/utilities.html', 'https://man.freebsd.org/cgi/man.cgi?query=date'],
  }),
  defineRule({
    id: 'sh/missing-command',
    title: 'Command is not installed on every OS',
    breaks: [MACOS, LINUX],
    severity: 'warn',
    summary: 'timeout, nproc, tac, shuf, flock and setsid are GNU or Linux tools that macOS does not ship. pbcopy, osascript and `open` are macOS only.',
    symptoms: ['timeout: command not found', 'nproc: command not found', 'tac: command not found', 'shuf: command not found', 'flock: command not found', 'pbcopy: command not found', 'open: command not found', 'wget: command not found', 'setsid: command not found'],
    fix: 'Use a portable alternative, or check with `command -v` and fall back.',
    refs: ['https://pubs.opengroup.org/onlinepubs/9799919799/idx/utilities.html'],
  }),
  defineRule({
    id: 'sh/bash4-on-macos',
    title: 'Script needs a newer bash than macOS has',
    breaks: [MACOS],
    summary: 'The bash that ships with macOS is 3.2 (2007) and will stay there for licence reasons. Associative arrays, mapfile, ${var,,}, ${var^^}, &>>, |& and globstar all need bash 4 or later.',
    symptoms: ['declare: -A: invalid option', 'mapfile: command not found', 'readarray: command not found', 'bad substitution', 'syntax error near unexpected token `>\'', 'syntax error near unexpected token `&\'', 'shopt: globstar: invalid shell option name', 'coproc: command not found', 'wait: -n: invalid option', 'local: -n: invalid option', 'conditional binary operator expected'],
    fix: 'Rewrite the line for bash 3.2 (tr for case changes, a while-read loop for mapfile), or switch the script to a language that is the same everywhere.',
    refs: ['https://www.gnu.org/software/bash/manual/bash.html#Arrays', 'https://tiswww.case.edu/php/chet/bash/NEWS'],
  }),
  defineRule({
    id: 'sh/bashism-in-sh',
    title: 'bash syntax in a place that runs /bin/sh',
    breaks: [LINUX],
    summary: 'On macOS /bin/sh is bash in disguise, so [[ ]], source, arrays and `set -o pipefail` work. On Debian and Ubuntu /bin/sh is dash, which has none of them and prints the -e of `echo -e` as text. npm scripts, Makefile recipes, Dockerfile RUN lines and #!/bin/sh scripts all use /bin/sh.',
    symptoms: ['[[: not found', 'source: not found', 'Syntax error: "(" unexpected', 'set: Illegal option -o pipefail', 'Syntax error: redirection unexpected', 'Bad substitution', '[: unexpected operator', 'function: not found', 'Syntax error: Bad fd number', 'declare: not found', 'pushd: not found', 'let: not found'],
    fix: 'Write POSIX sh ([ ] instead of [[ ]], `.` instead of source, printf instead of echo -e), or run the code with bash explicitly.',
    refs: ['https://wiki.ubuntu.com/DashAsBinSh', 'https://pubs.opengroup.org/onlinepubs/9799919799/utilities/V3_chap02.html'],
  }),
];

const PLATFORM_FILE = /(^|[/_.-])(linux|ubuntu|debian|centos|fedora|alpine|rhel|arch|archlinux|suse|gentoo|nixos|termux|darwin|macos|osx|mac|bsd|freebsd|netbsd|openbsd|android|wsl|windows|win|mingw|msys|cygwin|docker|container|apt|yum|dnf|pacman|brew|homebrew|macports|systemd|deb|rpm)([/_.-]|$)/i;

// BSD userland tools that reject every GNU `--long-option`
const NO_LONG_OPTIONS = new Set(['cp', 'mv', 'rm', 'mkdir', 'rmdir', 'ln', 'chmod', 'chown', 'touch', 'head', 'tail', 'cut', 'tr', 'wc', 'du', 'df', 'sed', 'date', 'stat', 'xargs', 'tee', 'basename', 'dirname', 'readlink', 'install', 'cat', 'mktemp', 'tac', 'uniq', 'nl', 'paste', 'fold', 'expand', 'realpath', 'seq', 'sleep', 'env', 'printenv', 'hostname', 'whoami', 'id', 'uname']);
const MISSING_ON_LINUX = {
  pbcopy: 'pbcopy is macOS only. On Linux use xclip or wl-copy.',
  pbpaste: 'pbpaste is macOS only. On Linux use xclip or wl-paste.',
  osascript: 'osascript is macOS only.',
  say: 'say is macOS only.',
  defaults: 'defaults is macOS only.',
  sw_vers: 'sw_vers is macOS only. `uname -s` works on both.',
  open: '`open` is the macOS launcher. Linux uses xdg-open.',
  md5: 'md5 is the BSD command. Linux has md5sum.',
  gsed: 'gsed is the Homebrew name for GNU sed. On Linux it is just sed.',
  ggrep: 'ggrep is the Homebrew name for GNU grep. On Linux it is just grep.',
  gdate: 'gdate is the Homebrew name for GNU date. On Linux it is just date.',
  gstat: 'gstat is the Homebrew name for GNU stat. On Linux it is just stat.',
  gtimeout: 'gtimeout is the Homebrew name for GNU timeout. On Linux it is just timeout.',
  greadlink: 'greadlink is the Homebrew name for GNU readlink. On Linux it is just readlink.',
  gfind: 'gfind is the Homebrew name for GNU find. On Linux it is just find.',
  caffeinate: 'caffeinate is macOS only.',
  launchctl: 'launchctl is macOS only. Linux uses systemctl.',
  diskutil: 'diskutil is macOS only.',
  mdfind: 'mdfind is macOS only.',
  sips: 'sips is macOS only.',
};

const BASH4 = [
  [/(?:^|[\s;&|(])(?:declare|local|typeset|readonly|export)\s+-[a-zA-Z]*A\b/m, 'associative arrays (declare -A)', '4.0'],
  [/(?:^|[\s;&|(])(?:mapfile|readarray)\s/m, 'mapfile / readarray', '4.0'],
  [/\$\{(?:[A-Za-z_][\w[\]@*]*|\d+|[@*])(?:\^\^?|,,?)(?:[^}]*)?\}/, 'case conversion (${var^^} or ${var,,})', '4.0'],
  [/\$\{[A-Za-z_][\w[\]@*]*@[QEPAaUuLKk]\}/, 'parameter transformation (${var@Q})', '4.4'],
  [/&>>/, 'the &>> redirect', '4.0'],
  [/\|&/, 'the |& pipe', '4.0'],
  [/(?:^|[\s;&|(])coproc\s/m, 'coproc', '4.0'],
  [/\bshopt\s+-s\s+(?:[\w\s]*\s)?(?:globstar|lastpipe|inherit_errexit|autocd|dirspell|checkjobs|globasciiranges|localvar_inherit|assoc_expand_once)\b/, 'shopt -s globstar / lastpipe / inherit_errexit', '4.0'],
  [/(?:^|[\s;&|(])wait\s+-n\b/m, 'wait -n', '4.3'],
  [/(?:^|[\s;&|(])(?:declare|local|typeset)\s+-[a-zA-Z]*n\s+\w/m, 'name references (declare -n)', '4.3'],
  [/\$\{[A-Za-z_]\w*\[\s*-\d+\s*\]\}/, 'negative array indexes', '4.3'],
  [/printf\s+(?:-v\s+\w+\s+)?["']%\([^)]*\)T/, 'printf "%(fmt)T" time format', '4.2'],
  [/\[\[\s+-v\s+\w/, '[[ -v var ]]', '4.2'],
  [/\$\{?(?:EPOCHSECONDS|EPOCHREALTIME|BASH_ARGV0)\b/, '$EPOCHSECONDS / $EPOCHREALTIME', '5.0'],
  [/;;&|;&\s*$/m, 'case fall-through (;& or ;;&)', '4.0'],
  [/(?:^|[\s;&|(])read\s+(?:-\w+\s+)*-[a-zA-Z]*N\s/m, 'read -N', '4.1'],
];

// [pattern, what, effect, skip in Dockerfiles, still syntax inside double quotes]
const BASHISMS = [
  [/(?:^|[\s;&|(])[A-Za-z_]\w*\+?=\((?!\()/m, 'an array (name=(...))', 'Syntax error: "(" unexpected'],
  [/(?:^|[;&|]\s*|\n\s*)function\s+[\w:-]+/m, 'the `function` keyword', 'function: not found'],
  [/<<<(?!<)/, 'a here-string (<<<)', 'Syntax error: redirection unexpected'],
  [/(?:^|[^>0-9&])&>(?!&)/m, 'the &> redirect', 'runs the command in the background and truncates the file'],
  [/\$\{[A-Za-z_]\w*(?:\/\/?[^}]*|:\s*\d[^}]*|: +-\d[^}]*|\^\^?|,,?)\}/, 'bash parameter expansion (${var//a/b}, ${var:0:1})', 'Bad substitution', false, true],
  [/\$\{![A-Za-z_]/, 'indirect expansion (${!var})', 'Bad substitution', false, true],
  [/(?:^|[\s=(])\$'[^']*'/m, "ANSI-C quoting ($'...')", 'prints a literal $'],
  [/\{-?\d+\.\.-?\d+(?:\.\.-?\d+)?\}/, 'a brace range ({1..10})', 'is not expanded'],
  [/[<>]\((?=[^)]*\w)/, 'process substitution (<(...))', 'Syntax error: "(" unexpected'],
  [/\$\{?(?:RANDOM|BASH_SOURCE|BASH_VERSION|PIPESTATUS|FUNCNAME|BASHPID|OSTYPE|HOSTTYPE)\b/, 'a bash-only variable ($RANDOM, $BASH_SOURCE, $OSTYPE...)', 'leaves it empty', true, true],
];

// tools that run another command: only the options before that command are theirs
const WRAPPER_TOOLS = new Set(['xargs', 'env', 'timeout', 'nice', 'nohup', 'sudo', 'time', 'watch', 'stdbuf', 'ionice', 'chroot', 'su', 'exec', 'command']);
const SH_BLOCK_GUARD = /win32|windows|darwin|macos|\bmac\b|\bosx\b|linux|\bbsd\b|cygwin|msys|mingw|ostype|uname|runner_os|command -v|\btype \w|\bhash \w|\bwhich \w|--version|brew|\bg(?:sed|grep|date|stat|timeout|readlink|find)\b/i;

export async function run(ctx) {
  const { repo } = ctx;
  const ctxs = await collectContexts(repo);

  const all = [...ctxs.npm, ...ctxs.make, ...ctxs.workflow, ...ctxs.docker, ...ctxs.script];
  for (const c of all) {
    if (c.dialect === 'pwsh' || c.dialect === 'cmd') continue;
    if (c.kind === 'npm' && c.meta.pm.shell === 'custom') continue;
    const onMac = c.runsOn.includes(MACOS);
    const onLinux = c.runsOn.includes(LINUX);
    if (!onMac && !onLinux) continue;
    const isScript = c.kind === 'script';
    // a test helper that nothing calls is the test suite's business
    if (isScript && c.meta.test && !c.meta.definiteOn.size) continue;
    const code = isScript ? c.code : maskSh(c.code).code;
    if (code.length > 300_000) continue;
    const idx = lineIndex(code);
    const platformFile = isScript && PLATFORM_FILE.test(c.file);
    const osAware = isScript && /\buname\b|\$\{?OSTYPE\b|\bdarwin\b|\bDarwin\b/.test(code);
    const guarded = (offset, radius = 8) => {
      const line = idx.pos(offset).line;
      if (SH_PLATFORM_GUARD.test(idx.span(line - radius, line + radius))) return true;
      return enclosing(idx, line, SH_BLOCK_GUARD) === 'guard';
    };
    const where = c.kind === 'npm' ? `Script "${c.name}"` : c.kind === 'make' ? `Target "${c.name}"` : c.kind === 'workflow' ? `Step "${c.name ?? c.meta.jobId}"` : c.kind === 'docker' ? 'RUN' : null;
    const label = (msg) => (where ? `${where}: ${msg}` : msg);
    // how sure are we that this code really runs on that OS?
    const sure = (os) => !isScript || c.meta.definiteOn.has(os);
    const seen = new Set();
    const report = (rule, offset, key, os, message, extra = {}) => {
      if (seen.has(rule + key)) return;
      seen.add(rule + key);
      ctx.report({ rule, file: c.file, line: c.lineOf(offset), severity: sure(os) ? 'error' : 'warn', breaks: [os], message: label(message), snippet: truncate(snippetAt(code, offset), 140), ...extra });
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
      // options belong to this tool until its first operand, when it is a wrapper around another command
      let own = args;
      if (WRAPPER_TOOLS.has(name)) {
        const firstOperand = args.findIndex((a, i) => !/^-/.test(a.text) && !(i > 0 && /^-(?:I|n|P|d|L|s|E|a|u|g|k)$/.test(args[i - 1].text)) && !/^[A-Za-z_]\w*=/.test(a.text));
        own = firstOperand === -1 ? args : args.slice(0, firstOperand);
      }
      const flags = own.filter((a) => !a.sq && !a.dq && /^-/.test(a.text));
      const hasShort = (ch) => flags.some((a) => new RegExp('^-[a-zA-Z0-9]*' + ch).test(a.text) && !a.text.startsWith('--'));
      const longOpt = flags.find((a) => /^--[a-z][\w-]+/.test(a.text) && !/^--(?:help|version)$/.test(a.text));

      // ---- sed -i
      if (name === 'sed') {
        for (let k = 0; k < args.length; k++) {
          const a = args[k];
          if ((a.sq || a.dq) && !/^-i/.test(a.raw)) continue;
          const isLong = /^--in-place(?:=|$)/.test(a.text);
          const cluster = /^-[a-zA-Z]*i$/.test(a.text) && !a.text.startsWith('--');
          if (!isLong && !cluster) continue;
          if (isLong) {
            if (onMac && !guarded(at) && !platformFile) report('sh/sed-in-place', at, 'gnu', MACOS, 'sed --in-place is GNU only. The sed on macOS has no long options.');
            break;
          }
          const next = args[k + 1];
          if (!next) break;
          const emptyNext = next.text === '' && (next.sq || next.dq);
          const suffixNext = !next.sq && !next.dq && /^\.[A-Za-z0-9_~-]{1,8}$/.test(next.text) && args[k + 2];
          const attachedEmpty = a.raw !== a.text; // -i'' is just -i
          if ((emptyNext || suffixNext) && !attachedEmpty) {
            if (onLinux && !guarded(at) && !platformFile) {
              report('sh/sed-in-place', at, 'bsd', LINUX, emptyNext ? "`sed -i ''` is the macOS form. GNU sed on Linux reads the empty string as the script and fails with \"can't read s/...\"." : `\`sed -i ${next.text}\` with a separate suffix is the macOS form. GNU sed on Linux reads "${next.text}" as the script.`, { fix: "sed -i.bak 's/a/b/' file && rm file.bak" });
            }
          } else if (onMac && !guarded(at) && !platformFile) {
            report('sh/sed-in-place', at, 'gnu', MACOS, next.text === '-e' ? '`sed -i -e` is the GNU form. The sed on macOS takes "-e" as the backup suffix and leaves files named "file-e" behind.' : '`sed -i` without a suffix is the GNU form. The sed on macOS takes the next argument as a backup suffix and fails with "invalid command code".', { fix: "sed -i.bak 's/a/b/' file && rm file.bak" });
          }
          break;
        }
      }

      // `stat -c %s f 2>/dev/null || stat -f %z f` and `if date -d ...; then` try one form and fall back to the other
      const probing = cmd.op === '||' || cmd.nextOp === '||' || /^(?:if|elif|while|until|!)$/.test(cmd.words[0].text);

      if (onMac && !platformFile && !probing && !guarded(at)) {
        // ---- GNU-only options
        const gnu = (key, message, fix) => report('sh/gnu-option', at, key, MACOS, message, { fix });
        if ((name === 'grep' || name === 'egrep' || name === 'fgrep') && (hasShort('P') || flags.some((a) => a.text === '--perl-regexp'))) gnu('grep-P', 'grep -P (Perl regex) is GNU only. The grep on macOS answers "invalid option -- P".', 'Use grep -E, or perl -ne.');
        if (name === 'date') {
          if (flags.some((a) => a.text === '-d' || /^--date(?:=|$)/.test(a.text)) || args.some((a, i) => /^-[a-zA-Z]*d$/.test(a.text) && !a.sq && !a.dq && args[i + 1])) gnu('date-d', 'date -d is GNU only. On macOS -d sets the kernel daylight saving value and the command fails.', 'Use date -u +%s arithmetic, or python3/perl for date maths.');
          if (args.some((a) => /%[0-9]*N/.test(a.text))) gnu('date-N', 'date +%N (nanoseconds) is GNU only. On macOS it prints a literal "N".', 'Use python3 or perl -MTime::HiRes for sub-second time.');
        }
        if (name === 'stat' && (hasShort('c') || flags.some((a) => /^--(?:format|printf)/.test(a.text)))) gnu('stat-c', 'stat -c is GNU only. The stat on macOS uses -f with different format letters.', 'Use wc -c < file for size, or branch on uname.');
        if (name === 'head' && args.some((a, i) => (/^-n$/.test(a.text) && args[i + 1] && /^-\d/.test(args[i + 1].text)) || /^-n-\d/.test(a.text) || /^--lines=-\d/.test(a.text))) gnu('head-neg', 'head -n -N (all but the last N lines) is GNU only. macOS answers "illegal line count".', "Use sed '$d' for the last line, or awk.");
        if (name === 'find') {
          const first = args[0];
          if (first && !first.sq && !first.dq && /^-[a-z]{2,}/.test(first.text)) gnu('find-nopath', 'find without a starting folder is GNU only. The find on macOS answers "illegal option".', 'Write the folder: find . -name ...');
          if (flags.some((a) => /^-(?:printf|regextype|readable|writable|executable|fprintf)$/.test(a.text))) gnu('find-printf', 'find -printf / -regextype / -executable are GNU only.', 'Use -exec, or pipe to another tool.');
        }
        if (name === 'xargs' && flags.some((a) => /^-d$/.test(a.text) || /^--delimiter/.test(a.text) || /^-d.+/.test(a.text))) gnu('xargs-d', 'xargs -d is GNU only.', "Use tr '\\n' '\\0' | xargs -0.");
        if ((name === 'cp' || name === 'mv' || name === 'ln' || name === 'install') && flags.some((a) => /^-[a-su-zA-Z]*t$/.test(a.text) && !a.text.startsWith('--'))) gnu('cp-t', `${name} -t (target folder first) is GNU only.`, 'Put the target folder last.');
        if (name === 'install' && flags.some((a) => /^-[a-zA-Z]*D/.test(a.text) && !a.text.startsWith('--'))) gnu('install-D', 'install -D (create parent folders) is GNU only. On macOS -D means something else.', 'Run mkdir -p first.');
        if (name === 'tar' && flags.some((a) => /^--(?:wildcards|transform|xform|sort)\b/.test(a.text))) gnu('tar-gnu', 'tar --wildcards / --transform / --sort are GNU tar options. macOS ships bsdtar.', 'bsdtar matches wildcards by default and uses -s for renaming.');
        if (name === 'awk' && args.some((a) => (a.sq || a.dq) && /\b(?:gensub|asorti?|strtonum)\s*\(|\bPROCINFO\b/.test(a.text))) gnu('awk-gawk', 'gensub, asort, strtonum and PROCINFO are gawk extensions. The awk on macOS (and mawk on Ubuntu) does not have them.', 'Use gsub/sub, or call gawk explicitly and document it.');
        if (longOpt && NO_LONG_OPTIONS.has(name)) gnu('long-' + name, `${name} ${longOpt.text.split('=')[0]} is a GNU long option. The ${name} on macOS answers "illegal option -- -".`, 'Use the short option.');

        // ---- commands macOS does not have
        if (Object.hasOwn(MISSING_ON_MACOS, name) && !osAware && !word.sq && !word.dq) {
          const linuxOnlyTool = ['wget', 'watch', 'envsubst', 'apt', 'apt-get', 'systemctl', 'xdg-open', 'lsb_release', 'ip', 'lscpu'].includes(name);
          // system tools of Linux in a loose script mean the script is for Linux; say so only when it surely runs on a Mac
          if (!(linuxOnlyTool && (isScript || c.kind === 'workflow'))) {
            report('sh/missing-command', at, 'mac-' + name, MACOS, MISSING_ON_MACOS[name], linuxOnlyTool ? { severity: 'warn' } : {});
          }
        }
      }

      if (onLinux && !platformFile && !probing && !guarded(at)) {
        // ---- BSD-only options
        const bsd = (key, message, fix) => report('sh/bsd-option', at, key, LINUX, message, { fix });
        if (name === 'date' && (flags.some((a) => /^-v[+-]?\d/.test(a.text) || a.text === '-v') || (hasShort('j') && hasShort('f')))) bsd('date-v', 'date -v and date -j -f are BSD only. GNU date on Linux answers "invalid option".', 'Use python3 or perl for date maths.');
        if (name === 'stat' && args.some((a, i) => a.text === '-f' && !a.sq && args[i + 1] && /%/.test(args[i + 1].text))) bsd('stat-f', 'stat -f "%..." is the BSD format option. On Linux -f means "file system status" and the format is read as a file name.', 'Use wc -c < file for size, or branch on uname.');
        if (name === 'tail' && flags.some((a) => /^-[a-qs-zA-Z0-9]*r$/.test(a.text) && !a.text.startsWith('--'))) bsd('tail-r', 'tail -r (reverse) is BSD only.', "Use awk '{a[NR]=$0} END{for(i=NR;i>0;i--)print a[i]}'.");
        // a loose script full of macOS system tools is a macOS script; only call it out where it surely runs on Linux
        if (Object.hasOwn(MISSING_ON_LINUX, name) && !osAware && !word.sq && !word.dq && c.kind !== 'workflow' && sure(LINUX)) {
          report('sh/missing-command', at, 'linux-' + name, LINUX, MISSING_ON_LINUX[name]);
        }
      }

      // ---- bashisms that are commands
      if (c.dialect === 'sh' && onLinux && appliesDash(c)) {
        const dash = (key, message, fix) => report('sh/bashism-in-sh', at, key, LINUX, message, { fix });
        if (name === '[[') dash('[[', '[[ ]] is bash. dash, the /bin/sh on Debian and Ubuntu, answers "[[: not found".', 'Use [ ] with quoted variables.');
        else if (name === 'source' && !word.sq && !word.dq) dash('source', '`source` is bash. dash answers "source: not found".', 'Use `. file`.');
        else if (name === 'set' && args.some((a, i) => (/^-[a-zA-Z]*o$/.test(a.text) && args[i + 1] && args[i + 1].text === 'pipefail') || a.text === 'pipefail')) dash('pipefail', '`set -o pipefail` is not supported by dash before 0.5.13 (Ubuntu 24.04 and Debian 12 ship older). It answers "Illegal option -o pipefail".', 'Run the script with bash, or drop pipefail.');
        else if (name === 'echo' && args[0] && !args[0].sq && !args[0].dq && /^-[neE]{1,3}$/.test(args[0].text) && /e/.test(args[0].text)) dash('echo-e', '`echo -e` prints a literal "-e" in dash, and in /bin/sh on macOS.', 'Use printf.');
        else if (name === '[' && args.some((a) => a.text === '==' && !a.sq && !a.dq)) dash('==', '`==` inside [ ] is bash. dash answers "unexpected operator".', 'Use a single =.');
        else if (['declare', 'typeset', 'shopt', 'let', 'pushd', 'popd', 'mapfile', 'readarray', 'disown', 'complete', 'compgen'].includes(name) && !word.sq && !word.dq) dash(name, `\`${name}\` is a bash builtin. dash answers "${name}: not found".`);
      }
    }

    // ---- bash-only syntax, by pattern
    if (c.dialect === 'sh' && onLinux && appliesDash(c) && !platformFile) {
      const noQuotes = blankQuoted(code);
      const noSingle = blankQuoted(code, { double: false });
      for (const [re, what, effect, notInDocker, inDouble] of BASHISMS) {
        if (notInDocker && c.kind === 'docker') continue; // ARG and ENV can define any name
        const m = re.exec(inDouble ? noSingle : noQuotes);
        if (!m) continue;
        report('sh/bashism-in-sh', m.index, what, LINUX, `${what} is bash syntax. dash, the /bin/sh on Debian and Ubuntu, ${/^[A-Z"[]/.test(effect) || /:/.test(effect) ? `answers "${effect}"` : effect}.`);
      }
    }
    if (c.dialect === 'bash' && onMac && !platformFile && (c.kind !== 'workflow' || c.runsOn.includes(MACOS))) {
      if (!/\bBASH_VERSINFO\b|BASH_VERSION/.test(code)) {
        const noSingle = blankQuoted(code, { double: false });
        for (const [re, what, version] of BASH4) {
          const m = re.exec(noSingle);
          if (!m) continue;
          const off = m.index + (m[0].match(/^[\s;&|(]/) ? 1 : 0);
          if (guarded(off, 4)) continue;
          report('sh/bash4-on-macos', off, what, MACOS, `${what} needs bash ${version}. macOS ships bash 3.2.`);
        }
      }
    }
  }
}

/** dash is the /bin/sh of Debian and Ubuntu. Alpine and BusyBox images use ash, which accepts more. */
function appliesDash(c) {
  if (c.kind !== 'docker') return true;
  const base = (c.meta.stage.base || '').toLowerCase();
  if (!base || /alpine|busybox|\$\{?\w/.test(base)) return false;
  return /^(?:docker\.io\/)?(?:library\/)?(?:debian|ubuntu|node|python|ruby|golang|rust|php|openjdk|eclipse-temurin|buildpack-deps|mcr\.microsoft\.com\/devcontainers|nginx|httpd|postgres|mysql|redis|mongo)(?::|$)/.test(base) && !/alpine/.test(base);
}

function snippetAt(code, offset) {
  const s = code.lastIndexOf('\n', offset - 1) + 1;
  let e = code.indexOf('\n', offset);
  if (e === -1) e = code.length;
  return code.slice(s, e).trim();
}
