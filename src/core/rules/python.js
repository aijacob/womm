// Python. Most of these come from one fact: Windows is not POSIX, and before Python 3.15 its
// default text encoding is not UTF-8.

import { defineRule, WINDOWS, MACOS, LINUX, ALL_OS, PY_PLATFORM_GUARD, classifyTaskCommand } from '../meta.js';
import { matchBracket, splitArgs, literalValue, isTestPath, isFixturePath, truncate, guardedNearby, posix, skipString, enclosing, OS_WORDS, dict, plural } from '../util.js';
import { PY_EXT } from '../model.js';
import { indentAt } from '../lex-py.js';
import { shellSyntaxProblems } from '../shellsyntax.js';

export const rules = [
  defineRule({
    id: 'py/open-encoding',
    title: 'Text file opened without an encoding',
    breaks: [WINDOWS],
    severity: 'warn',
    summary: 'Before Python 3.15, open() without encoding= uses the system locale: UTF-8 on macOS and Linux, a legacy code page such as cp1252 on Windows. The same file reads differently, or not at all.',
    symptoms: ["UnicodeDecodeError: 'charmap' codec can't decode byte", "UnicodeEncodeError: 'charmap' codec can't encode character", "UnicodeDecodeError: 'cp950' codec can't decode", "UnicodeDecodeError: 'gbk' codec can't decode byte", 'cp1252'],
    fix: 'Pass encoding="utf-8" (use "utf-8-sig" to tolerate a BOM).',
    refs: ['https://peps.python.org/pep-0597/', 'https://peps.python.org/pep-0686/', 'https://docs.python.org/3/library/functions.html#open'],
  }),
  defineRule({
    id: 'py/csv-newline',
    title: 'CSV file opened for writing without newline=""',
    breaks: [WINDOWS],
    summary: 'The csv module writes \\r\\n itself. On Windows, text mode then turns the \\n into \\r\\n again, and every row is followed by a blank line.',
    symptoms: ['blank line between rows in csv', 'extra blank rows in CSV on Windows', '\\r\\r\\n'],
    fix: 'open(path, "w", newline="", encoding="utf-8")',
    refs: ['https://docs.python.org/3/library/csv.html#id4'],
  }),
  defineRule({
    id: 'py/platform-import',
    title: 'Module that exists on one operating system is imported unconditionally',
    breaks: ALL_OS,
    summary: 'fcntl, pwd, grp, termios, resource and curses do not exist on Windows. winreg, msvcrt and winsound exist only there. A top-level import makes the whole module fail to load on the other side.',
    patterns: [/No module named '(?:fcntl|pwd|grp|termios|tty|pty|resource|syslog|_curses|readline|winreg|msvcrt|winsound|win32\w+|pywintypes|pythoncom)'/],
    symptoms: ["ModuleNotFoundError: No module named 'fcntl'", "ModuleNotFoundError: No module named 'pwd'", "ModuleNotFoundError: No module named 'termios'", "ModuleNotFoundError: No module named 'resource'", "ModuleNotFoundError: No module named '_curses'", "ModuleNotFoundError: No module named 'winreg'", "ModuleNotFoundError: No module named 'msvcrt'", "ModuleNotFoundError: No module named 'grp'", "No module named 'readline'", "ModuleNotFoundError: No module named 'win32api'"],
    fix: 'Import it inside `if sys.platform == "win32":` (or `!=`), or inside try/except ImportError with a fallback.',
    refs: ['https://docs.python.org/3/library/unix.html', 'https://docs.python.org/3/library/windows.html'],
  }),
  defineRule({
    id: 'py/posix-only-api',
    title: 'os or signal function that does not exist on every OS',
    breaks: [WINDOWS],
    summary: 'os.fork, os.getuid, os.uname, os.killpg, signal.SIGKILL and signal.alarm are missing on Windows, and loop.add_signal_handler raises NotImplementedError there. os.startfile is missing everywhere else.',
    patterns: [/module 'os' has no attribute '(?:fork|forkpty|getuid|geteuid|getgid|getegid|uname|killpg|setsid|getpgid|chown|mkfifo|startfile|sched_getaffinity|WNOHANG)'/, /module 'signal' has no attribute 'SIG[A-Z0-9]+'/],
    symptoms: ["AttributeError: module 'os' has no attribute 'fork'", "AttributeError: module 'os' has no attribute 'getuid'", "AttributeError: module 'os' has no attribute 'uname'", "AttributeError: module 'signal' has no attribute 'SIGKILL'", "AttributeError: module 'signal' has no attribute 'SIGALRM'", "AttributeError: module 'os' has no attribute 'startfile'", "AttributeError: module 'os' has no attribute 'killpg'", 'NotImplementedError', "AttributeError: module 'os' has no attribute 'sched_getaffinity'", "AttributeError: module 'os' has no attribute 'geteuid'"],
    fix: 'Guard it with sys.platform, or use a portable equivalent (platform.uname(), getpass.getuser(), subprocess, process.terminate()).',
    refs: ['https://docs.python.org/3/library/os.html#process-parameters', 'https://docs.python.org/3/library/signal.html#signal.SIGKILL', 'https://docs.python.org/3/library/asyncio-platforms.html#windows'],
  }),
  defineRule({
    id: 'py/strftime-flag',
    title: 'strftime format uses a platform-specific flag',
    breaks: [WINDOWS],
    summary: '"%-d" (no zero padding) is a glibc and BSD extension that the Windows C runtime rejects. Windows spells it "%#d", which Linux and macOS accept but ignore, so the zero stays there.',
    symptoms: ['ValueError: Invalid format string'],
    fix: 'Format the number yourself: f"{d.day}", or str(d.day).',
    refs: ['https://docs.python.org/3/library/datetime.html#strftime-and-strptime-behavior'],
  }),
  defineRule({
    id: 'py/interpreter-name',
    title: 'Python or pip is started by a hard-coded command name',
    breaks: ALL_OS,
    severity: 'warn',
    summary: 'There is no "python3" on a standard Windows install and no "python" on macOS or most Linux systems. Either way it may also be a different interpreter than the one running the script.',
    symptoms: ["FileNotFoundError: [WinError 2] The system cannot find the file specified", "FileNotFoundError: [Errno 2] No such file or directory: 'python'", "'python3' is not recognized as an internal or external command", 'Python was not found; run without arguments to install from the Microsoft Store', 'python: command not found'],
    fix: 'Use sys.executable: subprocess.run([sys.executable, "-m", "pip", ...]).',
    refs: ['https://docs.python.org/3/library/sys.html#sys.executable'],
  }),
  defineRule({
    id: 'py/shell-command',
    title: 'Subprocess runs a command that exists on one OS only',
    breaks: ALL_OS,
    summary: 'os.system("clear"), subprocess.run(["rm", "-rf", ...]) and os.system("cls") each work on some operating systems and not on others.',
    symptoms: ["'clear' is not recognized as an internal or external command", "'rm' is not recognized as an internal or external command", "'ls' is not recognized as an internal or external command", 'sh: 1: cls: not found', 'sh: cls: command not found', "FileNotFoundError: [WinError 2] The system cannot find the file specified", "FileNotFoundError: [Errno 2] No such file or directory: 'open'"],
    fix: 'Use the standard library instead: shutil.rmtree, shutil.copy, os.makedirs(exist_ok=True), shutil.which, webbrowser.open. Or branch on sys.platform.',
    refs: ['https://docs.python.org/3/library/shutil.html', 'https://docs.python.org/3/library/subprocess.html#subprocess.run'],
  }),
  defineRule({
    id: 'py/subprocess-string',
    title: 'subprocess is given a command as one string',
    breaks: [MACOS, LINUX],
    summary: 'subprocess.run("git status") works on Windows, where the string is the command line. On macOS and Linux, without shell=True, the whole string is taken as the name of the program.',
    symptoms: ["FileNotFoundError: [Errno 2] No such file or directory: 'git status'", "FileNotFoundError: [Errno 2] No such file or directory: 'pip install", "No such file or directory: 'python "],
    fix: 'Pass a list: subprocess.run(["git", "status"]).',
    refs: ['https://docs.python.org/3/library/subprocess.html#popen-constructor'],
  }),
  defineRule({
    id: 'py/exec-shell-syntax',
    title: 'Shell command string uses Unix shell syntax',
    breaks: [WINDOWS],
    summary: 'os.system() and shell=True hand the string to /bin/sh on macOS and Linux and to cmd.exe on Windows. cmd.exe does not understand single quotes, $VAR, $(command), NAME=value prefixes or /dev/null.',
    symptoms: ["error: pathspec '", 'did not match any file(s) known to git', 'The system cannot find the path specified.'],
    fix: 'Pass a list without shell=True, so no shell is involved: subprocess.run(["git", "commit", "-m", message]).',
    refs: ['https://docs.python.org/3/library/subprocess.html#frequently-used-arguments', 'https://docs.python.org/3/library/subprocess.html#converting-an-argument-sequence-to-a-string-on-windows'],
  }),
  defineRule({
    id: 'py/env-var',
    title: 'Environment variable that only exists on some operating systems',
    breaks: ALL_OS,
    summary: 'HOME, USER, TMPDIR and PWD are not set in cmd.exe or PowerShell. USERPROFILE, APPDATA, TEMP and USERNAME are not set on macOS or Linux. os.environ["HOME"] raises KeyError on the other side.',
    patterns: [/KeyError: '(?:HOME|USER|LOGNAME|TMPDIR|PWD|USERPROFILE|APPDATA|LOCALAPPDATA|USERNAME|TEMP)'/],
    symptoms: ["KeyError: 'HOME'", "KeyError: 'USER'", "KeyError: 'USERPROFILE'", "KeyError: 'APPDATA'", "KeyError: 'TMPDIR'", "KeyError: 'USERNAME'", "KeyError: 'LOCALAPPDATA'", 'expected str, bytes or os.PathLike object, not NoneType'],
    fix: 'Use Path.home(), getpass.getuser(), tempfile.gettempdir() and os.getcwd().',
    refs: ['https://docs.python.org/3/library/pathlib.html#pathlib.Path.home', 'https://docs.python.org/3/library/getpass.html#getpass.getuser', 'https://docs.python.org/3/library/tempfile.html#tempfile.gettempdir'],
  }),
  defineRule({
    id: 'py/hardcoded-path',
    title: 'Unix-only path is hard-coded',
    breaks: [WINDOWS],
    severity: 'warn',
    summary: '/tmp and /dev/null do not exist on Windows.',
    symptoms: ["FileNotFoundError: [Errno 2] No such file or directory: '/tmp/", "No such file or directory: '/dev/null'"],
    fix: 'Use tempfile.gettempdir() or tempfile.mkdtemp() for temp files, and os.devnull or subprocess.DEVNULL instead of /dev/null.',
    refs: ['https://docs.python.org/3/library/tempfile.html', 'https://docs.python.org/3/library/os.html#os.devnull'],
  }),
  defineRule({
    id: 'py/path-separator',
    title: 'Real file path is split or matched on "/"',
    breaks: [WINDOWS],
    severity: 'warn',
    summary: '__file__, os.getcwd() and os.path functions return backslash paths on Windows. Splitting them on "/" returns the whole path as one piece there.',
    symptoms: [],
    fix: 'Use os.path.basename / os.path.dirname, or pathlib: Path(p).name, .parent, .parts.',
    refs: ['https://docs.python.org/3/library/pathlib.html#accessing-individual-parts', 'https://docs.python.org/3/library/os.path.html'],
  }),
  defineRule({
    id: 'py/backslash-path',
    title: 'Path is written with backslashes',
    breaks: [MACOS, LINUX],
    summary: 'A backslash separates folders on Windows only. On macOS and Linux "data\\\\raw\\\\x.csv" is one file name.',
    symptoms: ["FileNotFoundError: [Errno 2] No such file or directory: 'data\\\\", "No such file or directory: '.\\\\"],
    fix: 'Use forward slashes, which Windows accepts too, or pathlib: Path("data") / "raw" / "x.csv".',
    refs: ['https://docs.python.org/3/library/pathlib.html'],
  }),
  defineRule({
    id: 'py/multiprocessing-guard',
    title: 'Processes are started at import time, outside `if __name__ == "__main__":`',
    breaks: [WINDOWS, MACOS],
    summary: 'Windows and macOS start worker processes by importing the script again. Without the guard each worker starts more workers. Linux moved away from fork as its default in Python 3.14, so it is affected too.',
    symptoms: ['RuntimeError: An attempt has been made to start a new process before the current process has finished its bootstrapping phase', 'freeze_support()', 'BrokenProcessPool'],
    fix: 'Move the code that creates Pool, Process or ProcessPoolExecutor under `if __name__ == "__main__":`.',
    refs: ['https://docs.python.org/3/library/multiprocessing.html#the-spawn-and-forkserver-start-methods', 'https://docs.python.org/3/whatsnew/3.14.html#multiprocessing'],
  }),
  defineRule({
    id: 'py/timestamp-filename',
    title: 'File name is built from a timestamp that contains colons',
    breaks: [WINDOWS],
    summary: 'datetime.now().isoformat() and str(datetime.now()) contain ":". A colon is not allowed in a Windows file name.',
    symptoms: ['OSError: [Errno 22] Invalid argument', "[WinError 123] The filename, directory name, or volume label syntax is incorrect"],
    fix: 'Use strftime("%Y-%m-%d_%H-%M-%S").',
    refs: ['https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file#naming-conventions'],
  }),
  defineRule({
    id: 'py/locale-name',
    title: 'Locale is set by a Unix-style name',
    breaks: [WINDOWS],
    severity: 'warn',
    summary: 'locale.setlocale(locale.LC_ALL, "en_US.UTF-8") uses a POSIX locale name. Windows names locales differently, and slim Linux images often do not have that locale installed.',
    symptoms: ['locale.Error: unsupported locale setting'],
    fix: 'Use locale.setlocale(locale.LC_ALL, "") for the user\'s default, wrap it in try/except locale.Error, or format with Babel.',
    refs: ['https://docs.python.org/3/library/locale.html#locale.setlocale'],
  }),
];

const UNIX_MODULES = new Set(['fcntl', 'pwd', 'grp', 'termios', 'tty', 'pty', 'resource', 'syslog', 'posix', 'spwd', 'crypt', 'nis', 'ossaudiodev', 'readline', 'curses', 'posixpath_only']);
const WIN_MODULES = new Set(['winreg', '_winreg', 'msvcrt', 'winsound', '_winapi', 'nt', 'win32api', 'win32con', 'win32gui', 'win32com', 'pythoncom', 'pywintypes', 'win32file', 'win32process', 'win32service', 'win32serviceutil', 'win32event', 'win32clipboard', 'win32pipe', 'win32security', 'win32print', 'win32ui', 'winerror', 'wmi', 'win32timezone', 'win32crypt', 'win32job', 'win32net', 'win32pdh', 'win32ts']);
const MAC_MODULES = new Set(['AppKit', 'Foundation', 'Quartz', 'CoreFoundation', 'objc', 'Cocoa', 'CoreServices', 'rumps', 'ScriptingBridge']);

const OS_POSIX_FUNCS = 'fork|forkpty|getuid|geteuid|getgid|getegid|getgroups|setuid|seteuid|setgid|setegid|setsid|getsid|getpgid|getpgrp|setpgid|setpgrp|killpg|uname|mkfifo|mknod|chown|lchown|fchown|chroot|nice|getloadavg|sysconf|confstr|ttyname|openpty|getresuid|getresgid|initgroups|wait3|wait4|WNOHANG|getppid_unused';
const OS_LINUX_FUNCS = 'sched_getaffinity|sched_setaffinity|posix_fadvise|memfd_create|eventfd|pipe2|getrandom_unused|setns|unshare';
const SIGNALS = 'SIGKILL|SIGALRM|SIGUSR1|SIGUSR2|SIGHUP|SIGQUIT|SIGSTOP|SIGTSTP|SIGCONT|SIGCHLD|SIGPIPE|SIGWINCH|SIGBUS|SIGTTIN|SIGTTOU|SIGVTALRM|SIGPROF';

const PY_UNIX_ENV = dict({
  HOME: ['Path.home()', /USERPROFILE|expanduser|Path\.home|HOMEPATH/],
  USER: ['getpass.getuser()', /USERNAME|getuser|LOGNAME/],
  LOGNAME: ['getpass.getuser()', /USERNAME|getuser|\bUSER\b/],
  TMPDIR: ['tempfile.gettempdir()', /\bTEMP\b|\bTMP\b|gettempdir/],
  PWD: ['os.getcwd()', /getcwd|\bCD\b/],
});
const PY_WIN_ENV = dict({
  USERPROFILE: ['Path.home()', /\bHOME\b|expanduser|Path\.home/],
  APPDATA: ['the platformdirs package', /XDG_|\bHOME\b|expanduser|Library/],
  LOCALAPPDATA: ['the platformdirs package', /XDG_|\bHOME\b|expanduser|Library/],
  USERNAME: ['getpass.getuser()', /\bUSER\b|getuser|LOGNAME/],
  TEMP: ['tempfile.gettempdir()', /TMPDIR|gettempdir/],
  HOMEDRIVE: ['Path.home()', /\bHOME\b|expanduser/],
  HOMEPATH: ['Path.home()', /\bHOME\b|expanduser/],
  PROGRAMFILES: ['a sys.platform check', /never-matches/],
  ProgramFiles: ['a sys.platform check', /never-matches/],
  SYSTEMROOT: ['a sys.platform check', /never-matches/],
  SystemRoot: ['a sys.platform check', /never-matches/],
  COMPUTERNAME: ['socket.gethostname()', /gethostname|HOSTNAME/],
});

const PLATFORM_FILE = /(^|[/_.-])(win|win32|windows|nt|posix|unix|linux|darwin|macos|osx|mac|bsd|freebsd|android|cygwin|wsl)([/_.-]|$)/i;

function classify(name) {
  if (!name || /^(?:python3?|pip3?|py)$/i.test(name)) return null;
  return classifyTaskCommand(name);
}

const PY_FIX = Object.assign(Object.create(null), {
  rm: 'shutil.rmtree(path) or os.remove(path)',
  cp: 'shutil.copy2 or shutil.copytree',
  mv: 'shutil.move',
  mkdir: 'os.makedirs(path, exist_ok=True)',
  ls: 'os.listdir or pathlib.Path.iterdir',
  cat: 'pathlib.Path(path).read_text(encoding="utf-8")',
  touch: 'pathlib.Path(path).touch()',
  which: 'shutil.which',
  clear: 'print("\\033c", end="") or the rich library',
  cls: 'print("\\033c", end="") or the rich library',
  open: 'webbrowser.open (URLs) or a platform branch',
  'xdg-open': 'webbrowser.open (URLs) or a platform branch',
  start: 'webbrowser.open (URLs) or os.startfile behind a platform check',
  pause: 'input("Press Enter to continue...")',
  sleep: 'time.sleep',
  kill: 'process.terminate() or os.kill behind a platform check',
  taskkill: 'process.terminate() or the psutil library',
  chmod: 'os.chmod',
  grep: 'the re module',
  unzip: 'zipfile or shutil.unpack_archive',
  tar: 'tarfile or shutil.unpack_archive',
  pwd: 'os.getcwd()',
  whoami: 'getpass.getuser()',
});

export async function run(ctx) {
  const { repo } = ctx;
  // Python 3.15 makes UTF-8 the default; a project that requires it has nothing to fix
  let utf8Default = false;
  if (repo.has('pyproject.toml')) {
    const t = (await repo.text('pyproject.toml')) || '';
    const m = /requires-python\s*=\s*["']\s*>=\s*3\.(\d+)/.exec(t);
    if (m && Number(m[1]) >= 15) utf8Default = true;
  }

  const encodingHits = []; // one finding for the whole project, not one per file
  for (const f of repo.sources((p) => PY_EXT.test(p) && !isFixturePath(p))) {
    const src = await repo.source(f.path, 'py');
    if (!src) continue;
    const { code, idx } = src;
    if (code.length > 600_000) continue;
    const isTest = isTestPath(f.path);
    const lineOf = (o) => idx.pos(o).line;
    // quiet when a platform check sits close by, or an enclosing if / function / decorator / try deals with it
    const guarded = (line, radius = 6) => guardedNearby(idx, line, radius, PY_PLATFORM_GUARD) || enclosing(idx, line, OS_WORDS) !== null;
    const platformFile = PLATFORM_FILE.test(f.path);
    const lineStartOf = (o) => code.lastIndexOf('\n', o - 1) + 1;

    // ---- open() without encoding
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
        const modeArg = args.find((a) => /^mode\s*=/.test(a))?.replace(/^mode\s*=\s*/, '') ?? (args[1] && !/^\w+\s*=/.test(args[1]) ? args[1] : null);
        if (modeArg != null) {
          const mode = literalValue(modeArg);
          if (mode == null || mode.includes('b')) continue;
        }
        if (args.length > 3 && !/^\w+\s*=/.test(args[3])) continue; // encoding passed positionally
        // def open(...) and method definitions
        if (/\bdef\s+$/.test(code.slice(Math.max(0, m.index - 6), m.index))) continue;
        // an fd, not a path: open(0), open(fd, ...)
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
        if (m[1] === 'read_text' && args.length >= 1 && !/^\w+\s*=/.test(args[0])) continue;
        if (m[1] === 'write_text' && args.length >= 2 && !/^\w+\s*=/.test(args[1])) continue;
        count++;
        if (!first) first = { index: m.index, args };
      }
      if (first && !isTest) encodingHits.push({ file: f.path, line: lineOf(first.index), count, snippet: idx.lineText(lineOf(first.index)).trim() });
    }

    // ---- csv.writer on a file opened without newline=""
    if (/\bcsv\b/.test(code) && /\b(?:writer|DictWriter)\s*\(/.test(code)) {
      for (const m of code.matchAll(/(?<![\w.])open\s*\(/g)) {
        const open = m.index + m[0].length - 1;
        const close = matchBracket(code, open);
        if (close === -1) continue;
        const args = splitArgs(code.slice(open + 1, close));
        if (args.some((a) => /^newline\s*=/.test(a) || /^\*\*/.test(a))) continue;
        const modeArg = args.find((a) => /^mode\s*=/.test(a))?.replace(/^mode\s*=\s*/, '') ?? args[1];
        const mode = modeArg ? literalValue(modeArg) : null;
        if (!mode || !/[wax+]/.test(mode) || mode.includes('b')) continue;
        // is this handle given to csv.writer?  with open(...) as f:  ...  csv.writer(f
        const tail = code.slice(close + 1, close + 30);
        const asVar = /^\s*as\s+(\w+)/.exec(tail);
        const before = code.slice(lineStartOf(m.index), m.index);
        const assignVar = /(\w+)\s*=\s*$/.exec(before);
        const inline = /(?:csv\.)?(?:writer|DictWriter)\s*\(\s*$/.test(code.slice(Math.max(0, m.index - 24), m.index));
        const v = asVar ? asVar[1] : assignVar ? assignVar[1] : null;
        const line = lineOf(m.index);
        const window = idx.span(line, line + 25);
        if (inline || (v && new RegExp('(?:csv\\.)?(?:writer|DictWriter)\\s*\\(\\s*' + v + '\\b').test(window))) {
          ctx.report({ rule: 'py/csv-newline', file: f.path, line, severity: isTest ? 'warn' : 'error', message: 'This file is written with the csv module but opened without newline="". On Windows every row is followed by an empty row.', fix: `open(${truncate(args[0], 30)}, "${mode}", newline="", encoding="utf-8")`, snippet: idx.lineText(line).trim() });
        }
      }
    }

    // ---- top-level imports of single-OS modules
    if (!platformFile) {
      for (const m of code.matchAll(/^(?:import\s+([\w.]+(?:\s*,\s*[\w.]+)*)|from\s+([\w.]+)\s+import\b)/gm)) {
        const names = m[1] ? m[1].split(',').map((s) => s.trim().split(/\s+as\s+/)[0].split('.')[0]) : [m[2].split('.')[0]];
        for (const name of names) {
          const unix = UNIX_MODULES.has(name);
          const win = WIN_MODULES.has(name);
          const mac = MAC_MODULES.has(name);
          if (!unix && !win && !mac) continue;
          const line = lineOf(m.index);
          // file-level guard before this import: if sys.platform ...: raise / sys.exit / pytest.skip
          const head = code.slice(0, m.index);
          if (/(?:sys\.platform|os\.name|platform\.system\(\))[^\n]*\n\s+(?:raise|sys\.exit|exit|quit|pytest\.skip|pytestmark|return)\b/.test(head) || /pytest\.importorskip|pytestmark\s*=\s*pytest\.mark\.skipif/.test(head)) continue;
          ctx.report({
            rule: 'py/platform-import',
            file: f.path,
            line,
            breaks: unix ? [WINDOWS] : win ? [MACOS, LINUX] : [WINDOWS, LINUX],
            severity: isTest ? 'warn' : 'error',
            message: unix ? `"${name}" does not exist on Windows. This top-level import makes the whole module fail to load there.` : win ? `"${name}" only exists on Windows. This top-level import makes the whole module fail to load on macOS and Linux.` : `"${name}" only exists on macOS. This top-level import makes the whole module fail to load elsewhere.`,
            fix: unix ? `if sys.platform != "win32":\n    import ${name}` : win ? `if sys.platform == "win32":\n    import ${name}` : `if sys.platform == "darwin":\n    import ${name}`,
            snippet: idx.lineText(line).trim(),
          });
        }
      }
    }

    // ---- os.* and signal.* that are not everywhere
    if (!platformFile) {
      const seenApi = new Set();
      const seenLine = new Set();
      const apiRe = new RegExp('\\bos\\.(' + OS_POSIX_FUNCS + ')\\b|\\bos\\.(' + OS_LINUX_FUNCS + ')\\b|\\bos\\.(startfile)\\b|\\bsignal\\.(' + SIGNALS + '|alarm|pause|setitimer|pthread_kill|sigwait)\\b|\\.(add_signal_handler|remove_signal_handler)\\s*\\(', 'g');
      for (const m of code.matchAll(apiRe)) {
        const api = m[1] ? 'os.' + m[1] : m[2] ? 'os.' + m[2] : m[3] ? 'os.' + m[3] : m[4] ? 'signal.' + m[4] : 'loop.' + m[5];
        if (seenApi.has(api)) continue;
        const line = lineOf(m.index);
        if (seenLine.has(line) || guarded(line, 8)) continue;
        const around = idx.span(line - 6, line + 6);
        if (/except\s*\(?[^:\n]*(?:AttributeError|NotImplementedError|OSError|Exception)|getattr\s*\(\s*(?:os|signal)\b/.test(around)) continue;
        seenApi.add(api);
        seenLine.add(line);
        const breaks = m[2] ? [WINDOWS, MACOS] : m[3] ? [MACOS, LINUX] : [WINDOWS];
        ctx.report({
          rule: 'py/posix-only-api',
          file: f.path,
          line,
          breaks,
          severity: isTest ? 'warn' : 'error',
          message: m[2] ? `${api} exists on Linux only.` : m[3] ? `${api} exists on Windows only.` : m[5] ? `${api}() is not implemented on Windows (it raises NotImplementedError).` : `${api} does not exist on Windows.`,
          snippet: idx.lineText(line).trim(),
        });
      }
    }

    // ---- strftime flags
    for (const m of code.matchAll(/strftime\s*\(\s*[rRfFbBuU]{0,2}(['"])((?:\\.|(?!\1).)*)\1/g)) {
      const fmt = m[2];
      const gnu = /%-[dmHIMSyjUWYe]/.exec(fmt);
      const win = /%#[dmHIMSyjUWYe]/.exec(fmt);
      if (!gnu && !win) continue;
      const line = lineOf(m.index);
      if (guarded(line, 4)) continue;
      ctx.report({
        rule: 'py/strftime-flag',
        file: f.path,
        line,
        breaks: gnu ? [WINDOWS] : [MACOS, LINUX],
        severity: isTest || !gnu ? 'warn' : 'error',
        message: gnu ? `"${gnu[0]}" in a strftime format is not supported on Windows ("ValueError: Invalid format string").` : `"${win[0]}" in a strftime format drops the leading zero on Windows only. On macOS and Linux the zero stays.`,
        snippet: idx.lineText(line).trim(),
      });
    }

    // ---- subprocess / os.system
    const subRe = /\b(?:subprocess\.(?:run|call|check_call|check_output|Popen|getoutput|getstatusoutput)|os\.(?:system|popen)|(?:asyncio\.)?create_subprocess_(?:exec|shell))\s*\(/g;
    for (const m of code.matchAll(subRe)) {
      const open = m.index + m[0].length - 1;
      const close = matchBracket(code, open);
      if (close === -1) continue;
      const args = splitArgs(code.slice(open + 1, close));
      if (!args.length) continue;
      const line = lineOf(m.index);
      let name = null;
      let shown = '';
      const a0 = args[0];
      const lit = literalValue(a0);
      if (lit != null) {
        const isExec = /create_subprocess_exec/.test(m[0]);
        const s = lit.trim().replace(/^(?:cd\s+\S+\s*(?:&&|;)\s*|sudo\s+)/, '');
        name = isExec ? s : (/^([A-Za-z0-9_.+-]+)/.exec(s) || [])[1] ?? null;
        shown = lit;
      } else if (/^\[/.test(a0)) {
        const inner = splitArgs(a0.slice(1, a0.lastIndexOf(']')));
        const firstLit = inner[0] ? literalValue(inner[0]) : null;
        if (firstLit != null && !/[\\/\s]/.test(firstLit)) {
          name = firstLit;
          shown = firstLit;
        }
      } else {
        // "open " + path, or "cls" if os.name == "nt" else "clear": take the text it starts with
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
          rule: 'py/interpreter-name',
          file: f.path,
          line,
          breaks: lower.endsWith('3') ? [WINDOWS] : [MACOS, LINUX],
          severity: isTest ? 'info' : 'warn',
          message: lower.endsWith('3') ? `"${name}" is started by name. A standard Windows install has no "${name}" command.` : `"${name}" is started by name. macOS and most Linux systems only have "${name}3", and it may not be the interpreter running this script.`,
          fix: lower.startsWith('pip') ? '[sys.executable, "-m", "pip", ...]' : '[sys.executable, ...]',
          snippet: idx.lineText(line).trim(),
        });
        continue;
      }
      const cls = classify(name);
      if (!cls || guarded(line, 7) || platformFile) continue;
      const fix = PY_FIX[lower];
      ctx.report({
        rule: 'py/shell-command',
        file: f.path,
        line,
        breaks: cls.breaks,
        severity: isTest ? 'warn' : 'error',
        message: `${m[0].replace(/\s*\($/, '')}(${truncate(JSON.stringify(shown), 40)}) runs "${name}", which exists on ${cls.only} only.`,
        fix: fix ? `Use ${fix}.` : undefined,
        snippet: idx.lineText(line).trim(),
      });
    }

    // ---- subprocess given one string, and Unix syntax in shell strings
    for (const m of code.matchAll(/\b(?:subprocess\.(run|call|check_call|check_output|Popen|getoutput|getstatusoutput)|os\.(system|popen)|(?:asyncio\.)?create_subprocess_(shell))\s*\(/g)) {
      const open = m.index + m[0].length - 1;
      const close = matchBracket(code, open);
      if (close === -1) continue;
      const args = splitArgs(code.slice(open + 1, close));
      if (!args.length) continue;
      const lit = literalValue(args[0]);
      if (lit == null) continue;
      const isF = /^[rRbBuU]?[fF]/.test(args[0].trim());
      const text = isF ? lit.replace(/\{\{|\}\}/g, '').replace(/\{[^{}]*\}/g, 'X') : lit;
      const line = lineOf(m.index);
      const shellKw = args.find((a) => /^shell\s*=/.test(a));
      const viaShell = !!(m[2] || m[3] || m[1] === 'getoutput' || m[1] === 'getstatusoutput' || (shellKw && /=\s*True\b/.test(shellKw)));
      if (!viaShell && !shellKw && m[1] && /\S\s+\S/.test(text.trim()) && !args.some((a) => /^\*\*/.test(a))) {
        if (!guarded(line, 5) && !platformFile) {
          const parts = text.trim().split(/\s+/);
          ctx.report({
            rule: 'py/subprocess-string',
            file: f.path,
            line,
            severity: isTest ? 'warn' : 'error',
            message: `subprocess.${m[1]}("${truncate(text.trim(), 40)}") passes the command as one string without shell=True. Windows accepts that. macOS and Linux look for a program literally named "${truncate(text.trim(), 30)}".`,
            fix: parts.length <= 6 && !isF ? `subprocess.${m[1]}([${parts.map((p) => JSON.stringify(p)).join(', ')}])` : 'Pass the command as a list of arguments.',
            snippet: idx.lineText(line).trim(),
          });
        }
        continue;
      }
      if (viaShell && !guarded(line, 6) && !platformFile) {
        const { reasons, severe } = shellSyntaxProblems(text);
        if (reasons.length) {
          ctx.report({
            rule: 'py/exec-shell-syntax',
            file: f.path,
            line,
            severity: severe && !isTest ? 'error' : 'warn',
            message: `This string goes through cmd.exe on Windows: ${reasons.slice(0, 2).join('; ')}.`,
            snippet: idx.lineText(line).trim(),
          });
        }
      }
    }

    // ---- environment variables
    if (!platformFile) {
      const seenVar = new Set();
      for (const m of code.matchAll(/\bos\.environ\s*\[\s*(['"])(\w+)\1\s*\]|\bos\.(?:getenv|environ\.get)\s*\(\s*(['"])(\w+)\3\s*([,)])/g)) {
        const name = m[2] || m[4];
        const unix = PY_UNIX_ENV[name];
        const win = PY_WIN_ENV[name];
        if ((!unix && !win) || seenVar.has(name)) continue;
        const subscript = !!m[2];
        if (!subscript && m[5] === ',') continue; // has a default
        if (isTest) continue;
        if (win && !subscript) continue; // .get() of a Windows variable is how code asks "am I on Windows?"
        const line = lineOf(m.index);
        const after = code.slice(m.index + m[0].length, m.index + m[0].length + 12);
        if (/^\s*(?:=(?!=)|\bor\b)/.test(after)) continue; // assignment, or already has a fallback
        const stmt = idx.span(line - 1, line + 1).replace(m[0], '');
        const [use, peer] = unix || win;
        if (peer.test(stmt) || guarded(line, 5)) continue;
        const around = idx.span(line - 5, line + 5);
        if (/except\s*\(?[^:\n]*(?:KeyError|Exception)|['"]\s*in\s+os\.environ/.test(around)) continue;
        seenVar.add(name);
        ctx.report({
          rule: 'py/env-var',
          file: f.path,
          line,
          breaks: unix ? [WINDOWS] : [MACOS, LINUX],
          severity: isTest ? 'info' : subscript ? 'error' : 'warn',
          message: unix
            ? subscript
              ? `os.environ["${name}"] raises KeyError on Windows: ${name} is not set in cmd.exe or PowerShell.`
              : `${name} is not set in cmd.exe or PowerShell, so this returns None on Windows.`
            : subscript
              ? `os.environ["${name}"] raises KeyError on macOS and Linux: ${name} only exists on Windows.`
              : `${name} only exists on Windows, so this returns None on macOS and Linux.`,
          fix: `Use ${use}.`,
          snippet: idx.lineText(line).trim(),
        });
      }
    }

    // ---- hard-coded /tmp, /dev/null, /proc, /dev/shm
    if (!platformFile) {
      const seenPath = new Set();
      for (const m of code.matchAll(/(['"])(\/tmp(?:\/[^'"\n]*)?|\/var\/tmp(?:\/[^'"\n]*)?|\/dev\/null)\1/g)) {
        const p = m[2];
        const kind = p === '/dev/null' ? 'null' : 'tmp';
        const line = lineOf(m.index);
        if (isTest || seenPath.has(kind) || guarded(line, 6)) continue;
        if (/exists\s*\(|is_dir\s*\(|isdir\s*\(|isfile\s*\(|is_file\s*\(|\.access\s*\(/.test(idx.lineText(line))) continue; // a check for whether it is there
        seenPath.add(kind);
        ctx.report({
          rule: 'py/hardcoded-path',
          file: f.path,
          line,
          severity: isTest ? 'info' : 'warn',
          message: kind === 'null' ? '"/dev/null" does not exist on Windows.' : `"${truncate(p, 40)}" does not exist on Windows (Python resolves it to C:\\tmp, which is usually missing).`,
          fix: kind === 'null' ? 'Use os.devnull, or subprocess.DEVNULL for child processes.' : 'Use tempfile.gettempdir(), tempfile.mkdtemp() or tempfile.NamedTemporaryFile().',
          snippet: idx.lineText(line).trim(),
        });
      }
    }

    // ---- real paths split on "/"
    if (!platformFile) {
      const seenSep = new Set();
      for (const m of code.matchAll(/(__file__|os\.getcwd\(\)|os\.path\.(?:abspath|realpath|dirname|join|expanduser|normpath)\((?:[^()\n]|\([^()\n]*\))*\))\s*\.\s*(split|rsplit|rpartition|partition|rfind|find|rindex|index|endswith|startswith)\s*\(\s*(['"])([^'"\n]*\/[^'"\n]*)\3/g)) {
        const line = lineOf(m.index);
        if (seenSep.has(m[2]) || guarded(line, 4)) continue;
        if (/\.replace\s*\(\s*(?:os\.sep|['"]\\\\['"])|as_posix/.test(idx.lineText(line))) continue;
        seenSep.add(m[2]);
        ctx.report({
          rule: 'py/path-separator',
          file: f.path,
          line,
          severity: isTest ? 'info' : 'warn',
          message: `${truncate(m[1], 30)}.${m[2]}("${m[4]}") assumes "/" separators. On Windows this path uses backslashes, so nothing is split.`,
          fix: 'os.path.basename(p), os.path.dirname(p) or Path(p).parts',
          snippet: idx.lineText(line).trim(),
        });
      }
    }

    // ---- start methods and time zones that are Unix only
    if (!platformFile) {
      const fm = /\b(?:set_start_method|get_context)\s*\(\s*(['"])(fork|forkserver)\1/.exec(code);
      if (fm && !guarded(lineOf(fm.index), 8)) {
        const line = lineOf(fm.index);
        ctx.report({ rule: 'py/posix-only-api', file: f.path, line, breaks: [WINDOWS], severity: isTest ? 'warn' : 'error', message: `The "${fm[2]}" start method does not exist on Windows (only "spawn" does). This raises ValueError there.`, snippet: idx.lineText(line).trim() });
      }
      const tz = /\btime\.tzset\s*\(/.exec(code);
      if (tz && !guarded(lineOf(tz.index), 8) && !/hasattr\s*\(\s*time\s*,\s*['"]tzset['"]/.test(code)) {
        const line = lineOf(tz.index);
        ctx.report({ rule: 'py/posix-only-api', file: f.path, line, breaks: [WINDOWS], severity: isTest ? 'warn' : 'error', message: 'time.tzset() does not exist on Windows.', snippet: idx.lineText(line).trim() });
      }
    }

    // ---- backslash paths passed to file APIs
    for (const m of code.matchAll(/(?<!\w)(?:open|Path|PurePath|read_csv|read_excel|read_json|read_parquet|to_csv|imread|imwrite|loadtxt|savetxt|listdir|makedirs|mkdir|exists|isfile|isdir|rmtree|copy|copyfile|move|glob|load|save|savefig|ZipFile)\s*\(\s*([rR]?)(['"])((?:\.{1,2}\\\\?|[\w-]+\\\\?)(?:[\w .-]+\\\\?)*[\w .-]+)\2/g)) {
      const raw = m[1] !== '';
      const body = m[3];
      const hasSep = raw ? /[\w.]\\[\w.]/.test(body) : /[\w.]\\\\[\w.]/.test(body);
      if (!hasSep) continue;
      const line = lineOf(m.index);
      if (guarded(line, 4)) continue;
      ctx.report({ rule: 'py/backslash-path', file: f.path, line, severity: isTest ? 'warn' : 'error', message: `"${truncate(body, 50)}" uses backslashes as separators. On macOS and Linux that is one file name, and it is not found.`, fix: `"${body.replace(/\\\\?/g, '/')}"`, snippet: idx.lineText(line).trim() });
    }

    // ---- process creation at import time
    if (/multiprocessing|concurrent\.futures|ProcessPoolExecutor/.test(code)) {
      for (const m of code.matchAll(/^(?:with\s+)?(?:[\w.]+\s*=\s*)?(?:(?:multiprocessing|mp)\.)?(?:Pool|ProcessPoolExecutor|(?:concurrent\.)?futures\.ProcessPoolExecutor)\s*\(|^(?:[\w.]+\s*=\s*)?(?:(?:multiprocessing|mp)\.)?Process\s*\([^\n]*\)\s*\.start\s*\(|^\w+\.start\s*\(\s*\)/gm)) {
        if (indentAt(code, m.index) !== 0) continue;
        if (/^\w+\.start/.test(m[0])) {
          const v = m[0].split('.')[0];
          if (!new RegExp('^' + v + '\\s*=\\s*(?:(?:multiprocessing|mp)\\.)?Process\\s*\\(', 'm').test(code)) continue;
        }
        const line = lineOf(m.index);
        ctx.report({ rule: 'py/multiprocessing-guard', file: f.path, line, severity: isTest ? 'warn' : 'error', message: 'A process pool or Process is started at the top level of the module. On Windows and macOS each worker imports the module again and starts its own workers.', snippet: idx.lineText(line).trim() });
        break;
      }
    }

    // ---- timestamps in file names
    for (const m of code.matchAll(/\.isoformat\s*\(\s*\)|\bstr\s*\(\s*(?:datetime\.)?datetime\.(?:now|utcnow|today)\s*\([^)]*\)\s*\)|\{\s*(?:datetime\.)?datetime\.(?:now|utcnow)\s*\([^)]*\)\s*\}|\.strftime\s*\(\s*(['"])[^'"\n]*%[HMST]:[^'"\n]*\1\s*\)|\.strftime\s*\(\s*(['"])[^'"\n]*%[XcT][^'"\n]*\2\s*\)|\btime\.ctime\s*\(|\btime\.asctime\s*\(/g)) {
      const line = lineOf(m.index);
      const lt = idx.lineText(line);
      const stmt = idx.span(line, line + 1);
      if (/\.replace\s*\(\s*['"]:['"]|re\.sub\s*\(|translate\s*\(/.test(stmt)) continue;
      if (/\.isoformat\s*\(\s*\)\s*\[\s*:?\s*10\s*\]|\.date\s*\(\s*\)\s*\.isoformat|date\.today\s*\(\s*\)\s*\.isoformat/.test(lt)) continue;
      const inName = /\.(?:json|log|txt|csv|md|html|png|jpe?g|zip|tar|gz|sql|bak|db|xml|ya?ml|pdf|pkl|pickle|pt|pth|ckpt|h5|npy|npz|parquet|xlsx|out|err|tmp|wav|mp4)\b['"]/.test(lt);
      const sink = /(?<![\w.])(?:open|Path)\s*\(|os\.path\.join\s*\(|\.to_csv\s*\(|\.to_excel\s*\(|\.savefig\s*\(|\.save\s*\(|\bmakedirs\s*\(|\bmkdir\s*\(|\b\w*(?:file|path|name|dir|dest|output|log|backup|report|checkpoint|ckpt)\w*\s*=/i.test(lt);
      if (!inName || !sink) continue;
      ctx.report({ rule: 'py/timestamp-filename', file: f.path, line, severity: isTest ? 'warn' : 'error', message: 'A file name is built from a timestamp that contains ":". Windows cannot create that file.', fix: 'datetime.now().strftime("%Y-%m-%d_%H-%M-%S")', snippet: lt.trim() });
    }

    // ---- POSIX locale names
    for (const m of code.matchAll(/\bsetlocale\s*\(\s*[\w.]+\s*,\s*(['"])([a-z]{2,3}_[A-Z]{2}(?:\.[\w-]+)?)\1/g)) {
      const line = lineOf(m.index);
      const around = idx.span(line - 3, line + 4);
      if (guarded(line, 5) || /except\s*\(?[^:\n]*(?:locale\.Error|Exception)/.test(around)) continue;
      ctx.report({ rule: 'py/locale-name', file: f.path, line, severity: isTest ? 'info' : 'warn', message: `setlocale(..., "${m[2]}") uses a POSIX locale name. Windows raises "unsupported locale setting", and so do slim Linux images without that locale.`, snippet: idx.lineText(line).trim() });
    }
  }

  if (encodingHits.length) {
    const calls = encodingHits.reduce((n, h) => n + h.count, 0);
    const h = encodingHits[0];
    ctx.report({
      rule: 'py/open-encoding',
      file: h.file,
      line: h.line,
      message:
        encodingHits.length === 1
          ? `${calls === 1 ? 'A text file is' : `${calls} text files are`} opened without encoding=${calls === 1 ? '' : ' (first one here)'}. On Windows (Python 3.14 and older) that means the local code page, not UTF-8.`
          : `${calls} text files are opened without encoding= across ${plural(encodingHits.length, 'Python file')} (first one here). On Windows (Python 3.14 and older) that means the local code page, not UTF-8.`,
      fix: 'encoding="utf-8"',
      snippet: h.snippet,
      related: encodingHits.slice(1, 13).map((x) => `${x.file}:${x.line}`),
    });
  }
}

export { posix };
