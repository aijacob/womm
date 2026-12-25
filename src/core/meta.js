// Shared vocabulary: operating systems, severities, and the command tables the shell rules use.

export const WINDOWS = 'windows';
export const MACOS = 'macos';
export const LINUX = 'linux';
export const ALL_OS = [WINDOWS, MACOS, LINUX];
export const OS_LABEL = { windows: 'Windows', macos: 'macOS', linux: 'Linux' };

export const SEVERITIES = ['error', 'warn', 'info'];

/** A rule's static description. `run` functions live next to it in src/core/rules. */
export function defineRule(rule) {
  if (!rule.id || !rule.title || !rule.breaks) throw new Error('rule needs id, title and breaks: ' + JSON.stringify(rule.id));
  return Object.freeze({ severity: 'error', symptoms: [], patterns: [], refs: [], ...rule });
}

/**
 * Commands that do not exist in cmd.exe, the shell npm uses for scripts on Windows.
 * tar, curl, ssh, where, whoami, hostname, ping, echo, cd, mkdir, rmdir, move, copy, type, del and
 * exit do exist there and are left out (mkdir has its own check for -p).
 */
export const POSIX_ONLY_COMMANDS = new Set([
  'rm', 'cp', 'mv', 'cat', 'ls', 'grep', 'egrep', 'fgrep', 'sed', 'awk', 'gawk', 'touch', 'chmod', 'chown', 'chgrp', 'ln', 'which',
  'export', 'source', '.', 'sh', 'bash', 'zsh', 'dash', 'ksh', 'sleep', 'kill', 'pkill', 'killall', 'xargs', 'tee', 'head', 'tail',
  'wc', 'tr', 'cut', 'pwd', 'printenv', 'env', 'test', '[', '[[', 'true', 'false', ':', 'clear', 'open', 'xdg-open', 'sudo', 'make',
  'nohup', 'time', 'uname', 'tput', 'read', 'unset', 'alias', 'basename', 'dirname', 'realpath', 'readlink', 'mktemp', 'unzip',
  'zip', 'gzip', 'gunzip', 'md5sum', 'sha1sum', 'sha256sum', 'shasum', 'wget', 'rsync', 'printf', 'seq', 'uniq', 'diff', 'patch',
  'date', 'df', 'du', 'ps', 'lsof', 'pgrep', 'stat', 'file', 'id', 'yes', 'trap', 'eval', 'exec', 'wait', 'jq', 'envsubst', 'nproc',
  'pbcopy', 'pbpaste', 'osascript', 'say', 'defaults',
]);

/** What to use instead, shown in the fix line. */
export const POSIX_ALTERNATIVES = {
  rm: 'rimraf, or node -e "fs.rmSync(p,{recursive:true,force:true})"',
  cp: 'cpy-cli, shx cp, or fs.cpSync in a small Node script',
  mv: 'shx mv, or fs.renameSync in a small Node script',
  mkdir: 'mkdirp, or node -e "fs.mkdirSync(p,{recursive:true})"',
  cat: 'shx cat, or a small Node script',
  ls: 'shx ls',
  touch: 'shx touch',
  chmod: 'a Node script with fs.chmodSync (and it is a no-op on Windows anyway)',
  which: 'the `which` package from npm',
  export: 'cross-env',
  sleep: 'node -e "setTimeout(()=>{},1000)"',
  open: 'the `open-cli` package',
  'xdg-open': 'the `open-cli` package',
  sh: 'a Node script, so nobody needs a Unix shell',
  bash: 'a Node script, so nobody needs a Unix shell',
  make: 'npm scripts or a Node script (make is not installed on Windows)',
  kill: 'the `kill-port` or `tree-kill` package',
  true: 'exit 0 in a Node script, or run-s/concurrently flags that ignore failures',
  grep: 'a Node script',
  sed: 'a Node script, or the `replace-in-file` package',
};

/** Commands the Bun shell implements itself, so they work in `bun run` on Windows. */
export const BUN_BUILTINS = new Set(['cd', 'ls', 'rm', 'echo', 'pwd', 'bun', 'cat', 'touch', 'mkdir', 'which', 'mv', 'exit', 'true', 'false', 'yes', 'seq', 'dirname', 'basename']);

/** Builtins of Yarn's portable shell (Yarn 2+ and pnpm with shell-emulator). */
export const YARN_BUILTINS = new Set(['cd', 'pwd', 'true', 'false', 'exit', 'echo', 'test', '[', 'sleep', 'unset', ':', 'export']);

/** Windows-only commands (cmd.exe builtins and tools). Used when they turn up in code that also runs elsewhere. */
export const WINDOWS_ONLY_COMMANDS = new Set(['cls', 'del', 'dir', 'copy', 'xcopy', 'robocopy', 'move', 'ren', 'rd', 'rmdir', 'type', 'where', 'taskkill', 'tasklist', 'reg', 'wmic', 'ver', 'ipconfig', 'start', 'cmd', 'cmd.exe', 'powershell', 'powershell.exe', 'pause', 'title', 'chcp', 'attrib', 'icacls', 'sc', 'net', 'schtasks', 'setx', 'explorer', 'explorer.exe', 'notepad', 'clip']);

/** macOS-only commands. */
export const MACOS_ONLY_COMMANDS = new Set(['pbcopy', 'pbpaste', 'osascript', 'say', 'defaults', 'launchctl', 'sw_vers', 'diskutil', 'hdiutil', 'mdfind', 'mdls', 'plutil', 'scutil', 'networksetup', 'pmset', 'caffeinate', 'xattr', 'codesign', 'xcrun', 'xcodebuild', 'security', 'sips', 'textutil', 'afplay', 'screencapture', 'open']);

/** Linux-only commands (not on macOS, not on Windows). */
export const LINUX_ONLY_COMMANDS = new Set(['xdg-open', 'systemctl', 'journalctl', 'service', 'apt', 'apt-get', 'dpkg', 'yum', 'dnf', 'pacman', 'apk', 'zypper', 'snap', 'lsb_release', 'free', 'lscpu', 'lsblk', 'pidof', 'ip', 'iptables', 'update-alternatives', 'notify-send', 'xclip', 'xsel', 'useradd', 'usermod', 'groupadd', 'ldconfig', 'modprobe', 'setenforce', 'getenforce']);

/** GNU coreutils and friends that macOS does not ship. */
export const MISSING_ON_MACOS = {
  timeout: 'macOS has no timeout command. Use `perl -e "alarm shift; exec @ARGV" 10 cmd`, or install coreutils (gtimeout).',
  nproc: 'macOS has no nproc. `getconf _NPROCESSORS_ONLN` works on both.',
  tac: 'macOS has no tac. `tail -r` is the BSD equivalent; `awk \'{a[NR]=$0} END{for(i=NR;i>0;i--)print a[i]}\'` works on both.',
  shuf: 'macOS has no shuf. `sort -R` works on both.',
  flock: 'macOS has no flock command. Use mkdir as a lock, or shlock.',
  setsid: 'macOS has no setsid command.',
  pidof: 'macOS has no pidof. `pgrep -x name` works on both.',
  free: 'macOS has no free. Use vm_stat on macOS.',
  wget: 'macOS does not ship wget. `curl -fsSLO url` works on both.',
  watch: 'macOS does not ship watch.',
  envsubst: 'macOS does not ship envsubst (it is part of gettext).',
  lscpu: 'macOS has no lscpu. Use sysctl on macOS.',
  ip: 'macOS has no ip command. Use ifconfig or route on macOS.',
  'xdg-open': 'xdg-open is Linux only. macOS uses `open`.',
  systemctl: 'systemctl is Linux only.',
  'apt-get': 'apt-get is Debian and Ubuntu only.',
  apt: 'apt is Debian and Ubuntu only.',
  lsb_release: 'lsb_release is Linux only. `uname -s` works on both.',
};

/** A platform check close to a finding means the author already knows; we stay quiet. */
export const JS_PLATFORM_GUARD = /process\.platform|os\.platform\s*\(|os\.type\s*\(|\bisWindows\b|\bisWin\b|\bisWin32\b|\bIS_WINDOWS\b|\bisMac\b|\bisMacOS\b|\bisLinux\b|\bisDarwin\b|['"`]win32['"`]|['"`]darwin['"`]|navigator\.platform|\bIS_WIN\b|\bisPosix\b|\bisUnix\b/;
export const PY_PLATFORM_GUARD = /sys\.platform|os\.name\b|platform\.system\s*\(|platform\.platform\s*\(|\bIS_WINDOWS\b|\bis_windows\b|\bisWindows\b|\bWINDOWS\b|\bis_win\b|\bIS_WIN\b|\bis_posix\b|\bIS_POSIX\b|\bis_linux\b|\bis_mac\b|\bis_darwin\b|\bIS_MAC\b|\bIS_LINUX\b|sys\.getwindowsversion|['"]nt['"]|['"]win32['"]|['"]Windows['"]|['"]Darwin['"]|['"]posix['"]|\bhasattr\s*\(\s*(os|signal|socket|select|time)\b/;
export const SH_PLATFORM_GUARD = /\buname\b|\$OSTYPE|\$\{OSTYPE|\$MACHTYPE|\bdarwin\b|\bDarwin\b|\bLinux\b|\blinux-gnu\b|command -v|\btype -[pP]?\b|\bhash \w|\bwhich \w|runner\.os|RUNNER_OS|\bIS_MAC\b|\bIS_LINUX\b|\bbrew\b|\bgsed\b|\bggrep\b|\bgdate\b|\bgstat\b|--version/;

/**
 * Commands people reach for to do something every OS can do (delete a folder, open a URL,
 * clear the screen). These are the ones worth pointing out in exec() and subprocess calls.
 * System tools such as reg, hdiutil or systemctl are left out on purpose: code that calls
 * them is written for one OS and its author knows it.
 */
const TASK_WINDOWS = new Set(['cls', 'del', 'copy', 'xcopy', 'robocopy', 'move', 'ren', 'rd', 'where', 'start', 'pause', 'clip', 'explorer', 'notepad']);
const TASK_MACOS = new Set(['open', 'pbcopy', 'pbpaste', 'say']);
const TASK_LINUX = new Set(['xdg-open', 'xclip', 'xsel', 'notify-send']);
const TASK_POSIX = new Set([
  'rm', 'cp', 'mv', 'cat', 'ls', 'grep', 'egrep', 'sed', 'awk', 'touch', 'chmod', 'chown', 'ln', 'which', 'sh', 'bash', 'zsh', 'sleep', 'kill', 'pkill',
  'killall', 'xargs', 'tee', 'head', 'tail', 'wc', 'tr', 'cut', 'pwd', 'clear', 'make', 'unzip', 'zip', 'gzip', 'gunzip', 'wget', 'rsync', 'mktemp',
  'realpath', 'readlink', 'basename', 'dirname', 'df', 'du', 'ps', 'lsof', 'pgrep', 'md5sum', 'sha1sum', 'sha256sum', 'shasum', 'sudo', 'nohup',
  'printenv', 'export', 'source', 'nproc',
]);

/** @returns {{only:string, breaks:string[]} | null} */
export function classifyTaskCommand(name) {
  if (!name) return null;
  const n = String(name).toLowerCase();
  if (TASK_WINDOWS.has(n)) return { only: 'Windows', breaks: [MACOS, LINUX] };
  if (TASK_MACOS.has(n)) return { only: 'macOS', breaks: [WINDOWS, LINUX] };
  if (TASK_LINUX.has(n)) return { only: 'Linux', breaks: [WINDOWS, MACOS] };
  if (TASK_POSIX.has(n)) return { only: 'macOS and Linux', breaks: [WINDOWS] };
  return null;
}
