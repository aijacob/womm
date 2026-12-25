const NODE = "import fs from 'node:fs';\nimport path from 'node:path';\nimport os from 'node:os';\n";
const CP = "import { spawn, spawnSync, exec, execSync, execFileSync } from 'node:child_process';\n";

export default [
  {
    rule: 'js/file-url-path',
    bad: [
      { name: 'new URL(...).pathname', files: { 'load.mjs': NODE + "const p = new URL('./data.json', import.meta.url).pathname;\nfs.readFileSync(p);\n" }, line: 4 },
      { name: 'dirname of the module URL', files: { 'a.mjs': NODE + 'const here = path.dirname(new URL(import.meta.url).pathname);\n' } },
      { name: 'stripping file:// by hand', files: { 'a.mjs': NODE + "const file = import.meta.url.replace('file://', '');\n" } },
      { name: 'slice(7)', files: { 'a.mjs': NODE + 'const file = import.meta.url.slice(7);\n' } },
    ],
    good: [
      { name: 'fileURLToPath', files: { 'a.mjs': NODE + "import { fileURLToPath } from 'node:url';\nconst here = path.dirname(fileURLToPath(import.meta.url));\nconst d = fileURLToPath(new URL('./data.json', import.meta.url));\n" } },
      { name: 'href and other URLs', files: { 'a.mjs': "const u = new URL('./worker.js', import.meta.url).href;\nconst p = new URL(location.href).pathname;\n" } },
      { name: 'browser code, where the URL is http', files: { 'src/asset.js': "export const icon = new URL('./icon.svg', import.meta.url).pathname;\n" } },
      { name: 'import.meta.dirname', files: { 'a.mjs': NODE + "const d = path.join(import.meta.dirname, 'data');\n" } },      { name: 'the pattern quoted in a message', files: { 'a.mjs': NODE + "const help = 'Do not use new URL(import.meta.url).pathname, it breaks on Windows';\nfs.writeFileSync('help.txt', help);\n" } },
    ],
  },
  {
    rule: 'js/esm-import-path',
    bad: [
      { name: 'import(path.resolve(...))', files: { 'load.mjs': NODE + "const mod = await import(path.resolve(process.cwd(), 'womm.config.js'));\n" }, line: 4 },
      { name: 'through a variable', files: { 'load.mjs': NODE + "const file = path.join(process.cwd(), 'plugins', name + '.js');\nconst plugin = await import(file);\n" }, line: 5 },
    ],
    good: [
      { name: 'pathToFileURL', files: { 'load.mjs': NODE + "import { pathToFileURL } from 'node:url';\nconst file = path.resolve('config.js');\nconst mod = await import(pathToFileURL(file).href);\n" } },
      { name: 'relative and package specifiers', files: { 'a.mjs': "const a = await import('./x.js');\nconst b = await import(`./locales/${lang}.js`);\nconst c = await import(name);\n" } },
      { name: 'a same-named variable elsewhere in the file', files: { 'r.mjs': NODE + "async function engine(self) {\n  const name = self.engineName;\n  return import(name);\n}\nfunction rel(root, file) {\n  const name = path.relative(root, file);\n  return name;\n}\n" } },
      { name: 'test files, where the runner resolves paths', files: { 'src/__tests__/load.spec.ts': NODE + "const mod = await import(path.join(import.meta.dirname, 'fixtures/a.js'));\n" } },
    ],
  },
  {
    rule: 'js/spawn-shim',
    bad: [
      { name: "spawn('npm')", files: { 'build.mjs': CP + "spawn('npm', ['run', 'build'], { stdio: 'inherit' });\n" }, line: 2, match: /ENOENT/ },
      { name: 'require style', files: { 'build.js': "const cp = require('child_process');\ncp.spawnSync('npx', ['tsc']);\n" } },
      { name: "execFileSync('yarn')", files: { 'b.mjs': CP + "execFileSync('yarn', ['install']);\n" } },
      { name: "the old npm.cmd workaround", files: { 'b.mjs': CP + "const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';\nspawn(npm, ['ci']);\n" }, match: /EINVAL/ },
      { name: 'inline ternary', files: { 'b.mjs': CP + "spawnSync(/^win/.test(process.platform) ? 'npx.cmd' : 'npx', ['jest']);\n" }, match: /EINVAL/ },
    ],
    good: [
      { name: 'shell: true', files: { 'b.mjs': CP + "spawn('npm', ['run', 'build'], { shell: true });\n" } },
      { name: 'real programs', files: { 'b.mjs': CP + "spawn('node', ['x.js']);\nspawnSync('git', ['status']);\n" } },
      { name: 'cross-spawn', files: { 'b.mjs': "import spawn from 'cross-spawn';\nspawn('npm', ['ci']);\n" } },
      { name: 'exec goes through a shell anyway', files: { 'b.mjs': CP + "execSync('npm run build');\n" } },
    ],
  },
  {
    rule: 'js/shell-command',
    bad: [
      { name: "execSync('rm -rf')", files: { 'clean.mjs': CP + "execSync('rm -rf dist');\n" }, breaks: ['windows'], line: 2 },
      { name: "spawn('rm')", files: { 'clean.mjs': CP + "spawnSync('rm', ['-rf', 'dist']);\n" } },
      { name: 'open, built by concatenation', files: { 'o.mjs': CP + "exec('open ' + url);\n" }, breaks: ['linux', 'windows'] },
      { name: 'xdg-open in a template', files: { 'o.mjs': CP + 'exec(`xdg-open ${url}`);\n' }, breaks: ['macos', 'windows'] },
      { name: 'cls', files: { 'o.mjs': CP + "execSync('cls', { stdio: 'inherit' });\n" }, breaks: ['linux', 'macos'] },
      { name: 'python3 by name', files: { 'o.mjs': CP + "spawn('python3', ['tool.py']);\n" }, severity: 'warn' },
    ],
    good: [
      { name: 'programs that exist everywhere', files: { 'b.mjs': CP + "execSync('git status');\nexecSync('node build.js');\nspawn('docker', ['ps']);\n" } },
      { name: 'behind a platform check', files: { 'o.mjs': CP + "if (process.platform === 'darwin') {\n  exec('open ' + url);\n}\n" } },
      { name: 'the Node API', files: { 'clean.mjs': NODE + "fs.rmSync('dist', { recursive: true, force: true });\n" } },
      { name: 'a file without child_process', files: { 'x.js': "function exec(s) { return s; }\nexec('rm -rf dist');\n" } },
      { name: 'system tools of one OS are deliberate', files: { 'dmg.mjs': CP + "execFileSync('hdiutil', ['attach', dmg]);\nexecSync('reg query HKCU');\nspawn('systemctl', ['restart', 'demo']);\n" } },
      { name: 'a Windows command in a file that checks for win32', files: { 'kill.mjs': CP + "const isWindows = process.platform === 'win32';\n\n\n\n\n\n\n\n\nfunction killWindows(pid) {\n  return execSync(`start /b taskkill /pid ${pid}`);\n}\n" } },
      { name: 'code inside a string is text', files: { 'payload.test.mjs': CP + "const payload = `x; require('child_process').execSync('touch /tmp/pwned');`;\n" } },
      { name: 'a function named for its platform', files: { 'o.mjs': CP + "function openOnMac(url) {\n  const a = 1;\n  const b = 2;\n  const c = 3;\n  const d = 4;\n  const e = 5;\n  const f = 6;\n  const g = 7;\n  return exec('open ' + url);\n}\n" } },
    ],
  },
  {
    rule: 'js/exec-shell-syntax',
    bad: [
      { name: 'single quotes with a space', files: { 'r.mjs': CP + 'execSync("git commit -m \'release notes\'");\n' }, severity: 'error' },
      { name: 'git format in single quotes', files: { 'r.mjs': CP + 'const sha = execSync("git log -1 --format=\'%H\'").toString();\n' }, severity: 'warn' },
      { name: '$HOME', files: { 'r.mjs': CP + "exec('echo $HOME');\n" } },
      { name: 'VAR=value prefix', files: { 'r.mjs': CP + "execSync('NODE_ENV=test jest');\n" }, severity: 'error' },
      { name: '/dev/null', files: { 'r.mjs': CP + "execSync('git diff --quiet 2>/dev/null');\n" } },
    ],
    good: [
      { name: 'plain commands', files: { 'r.mjs': CP + "execSync('git status --short');\nexecSync(`git tag v${version}`);\n" } },
      { name: 'execFile with an argument list', files: { 'r.mjs': CP + "execFileSync('git', ['commit', '-m', 'release notes']);\n" } },
      { name: 'double quotes', files: { 'r.mjs': CP + "execSync('git commit -m \"release notes\"');\n" } },
    ],
  },
  {
    rule: 'js/env-var',
    bad: [
      { name: 'HOME', files: { 'cfg.mjs': NODE + "const dir = path.join(process.env.HOME, '.config', 'demo');\n" }, breaks: ['windows'], line: 4 },
      { name: 'USERPROFILE alone', files: { 'cfg.mjs': NODE + 'const home = process.env.USERPROFILE;\n' }, breaks: ['linux', 'macos'] },
      { name: 'destructured USER', files: { 'cfg.mjs': NODE + 'const { USER } = process.env;\n' } },
    ],
    good: [
      { name: 'with the other OS as fallback', files: { 'cfg.mjs': NODE + 'const home = process.env.HOME || process.env.USERPROFILE;\n' } },
      { name: 'os.homedir()', files: { 'cfg.mjs': NODE + "const dir = path.join(os.homedir(), '.config');\nconst p = process.env.PATH;\n" } },
      { name: 'nullish fallback', files: { 'cfg.mjs': NODE + 'const t = process.env.TMPDIR ?? os.tmpdir();\n' } },
      { name: 'setting it', files: { 'cfg.mjs': NODE + "process.env.HOME = '/tmp/home';\n" } },
      { name: 'testing whether it is set', files: { 'cfg.mjs': NODE + "if (process.env.USERPROFILE && process.env.USERPROFILE !== '') win();\nconst onWin = !!process.env.APPDATA;\n" } },
      { name: 'Windows system variables in Windows code', files: { 'vs.mjs': NODE + "const ps = path.join(process.env.SystemRoot, 'System32', 'reg.exe');\n" } },
    ],
  },
  {
    rule: 'js/hardcoded-path',
    bad: [
      { name: '/tmp', files: { 'w.mjs': NODE + "fs.writeFileSync('/tmp/report.json', '{}');\n" }, line: 4 },
      { name: '/dev/null', files: { 'w.mjs': NODE + "const out = fs.openSync('/dev/null', 'w');\n" } },
    ],
    good: [
      { name: 'a quote inside an error message', files: { 'a.mjs': NODE + "const known = [\"ENOENT: no such file or directory, open '/tmp/\"];\nfs.writeFileSync('x', known[0]);\n" } },
      { name: 'compared with, not opened', files: { 'a.mjs': NODE + "export const isNull = (p) => p === '/dev/null' || p.startsWith('/tmp/');\nfs.existsSync('.');\n" } },
      { name: 'os.tmpdir()', files: { 'w.mjs': NODE + "const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-'));\n" } },
      { name: 'behind a platform check', files: { 'w.mjs': NODE + "const nul = process.platform === 'win32' ? 'NUL' : '/dev/null';\n" } },
      { name: 'browser code', files: { 'ui.js': "const route = '/tmp/preview';\nfetch(route);\n" } },
      { name: 'dummy strings in tests', files: { 'test/paths.test.mjs': NODE + "assert.equal(norm('/tmp/x/../y'), '/tmp/y');\n" } },
    ],
  },
  {
    rule: 'js/path-separator',
    bad: [
      { name: '__dirname.split', files: { 'n.js': "const fs = require('fs');\nconst name = __dirname.split('/').pop();\n" }, line: 2 },
      { name: 'a joined path tested for /node_modules/', files: { 'n.mjs': NODE + "const file = path.resolve(root, id);\nif (file.includes('/node_modules/')) skip();\n" }, line: 5 },
    ],
    good: [
      { name: 'path.sep', files: { 'n.js': "const path = require('path');\nconst name = __dirname.split(path.sep).pop();\n" } },
      { name: 'URLs and plain strings', files: { 'n.mjs': NODE + "const parts = new URL(u).pathname.split('/');\nconst seg = 'a/b/c'.split('/');\n" } },
      { name: 'normalised first', files: { 'n.mjs': NODE + "const rel = path.relative(a, b).replace(/\\\\/g, '/');\nif (rel.includes('/node_modules/')) skip();\n" } },
      { name: 'normalised on a later line', files: { 'n.mjs': NODE + "let request = path.relative(context, child);\nrequest = request.replace(/\\\\/g, '/');\nif (!request.startsWith('../')) request = './' + request;\n" } },
      { name: 'a file that works in posix paths', files: { 'n.mjs': "import { posix } from 'node:path';\nconst { relative } = posix;\nlet p = relative(dir, file);\nif (!p.startsWith('./')) p = './' + p;\n" } },
    ],
  },
  {
    rule: 'js/backslash-path',
    bad: [
      { name: 'readFileSync', files: { 'r.js': "const fs = require('fs');\nconst cfg = fs.readFileSync('config\\\\settings.json', 'utf8');\n" }, line: 2 },
      { name: 'require', files: { 'r.js': "const fs = require('fs');\nconst u = require('.\\\\lib\\\\util');\n" } },
    ],
    good: [
      { name: 'forward slashes', files: { 'r.js': "const fs = require('fs');\nconst cfg = fs.readFileSync('config/settings.json', 'utf8');\n" } },
      { name: 'escapes that are not paths', files: { 'r.js': "const fs = require('fs');\nconst s = fs.readFileSync(f, 'utf8').split('\\n').join('\\t');\n" } },
    ],
  },
  {
    rule: 'js/posix-only-api',
    bad: [{ name: 'process.getuid()', files: { 'root.js': "if (process.getuid() === 0) throw new Error('do not run as root');\n" }, line: 1 }],
    good: [
      { name: 'optional call', files: { 'root.js': "if (process.getuid?.() === 0) throw new Error('no');\n" } },
      { name: 'checked first', files: { 'root.js': 'const uid = process.getuid && process.getuid();\n' } },
      { name: 'platform check', files: { 'root.js': "if (process.platform !== 'win32' && process.getuid() === 0) stop();\n" } },
      { name: 'inside try', files: { 'root.js': "let uid = -1;\ntry {\n  uid = process.getuid();\n} catch {}\n" } },
    ],
  },
  {
    rule: 'js/timestamp-filename',
    bad: [
      { name: 'template literal', files: { 'b.mjs': NODE + 'fs.writeFileSync(`backup-${new Date().toISOString()}.json`, data);\n' }, line: 4 },
      { name: 'concatenation', files: { 'b.mjs': NODE + "const logFile = 'run-' + new Date().toISOString() + '.log';\n" } },
    ],
    good: [
      { name: 'colons replaced', files: { 'b.mjs': NODE + "const stamp = new Date().toISOString().replace(/[:.]/g, '-');\nfs.writeFileSync(`backup-${stamp}.json`, data);\n" } },
      { name: 'date only', files: { 'b.mjs': NODE + 'fs.writeFileSync(`backup-${new Date().toISOString().slice(0, 10)}.json`, data);\n' } },
      { name: 'not a file name', files: { 'b.mjs': NODE + 'console.log(`done at ${new Date().toISOString()}`);\nconst body = { at: new Date().toISOString() };\n' } },
    ],
  },
  {
    rule: 'js/path-delimiter',
    bad: [
      { name: 'split', files: { 'p.mjs': NODE + "const dirs = process.env.PATH.split(':');\n" }, line: 4 },
      { name: 'prepend with a colon', files: { 'p.mjs': NODE + 'process.env.PATH = `${binDir}:${process.env.PATH}`;\n' } },
    ],
    good: [{ name: 'path.delimiter', files: { 'p.mjs': NODE + 'const dirs = process.env.PATH.split(path.delimiter);\nprocess.env.PATH = binDir + path.delimiter + process.env.PATH;\n' } }],
  },
  {
    rule: 'js/eol-split',
    bad: [
      { name: 'chained', files: { 'l.mjs': NODE + "const lines = fs.readFileSync(file, 'utf8').split('\\n');\n" }, line: 4 },
      { name: 'through a variable', files: { 'l.mjs': NODE + "const text = await fs.promises.readFile(file, 'utf-8');\nconst rows = text.split('\\n');\n" } },
      { name: 'os.EOL', files: { 'l.mjs': NODE + "const lines = fs.readFileSync(file, 'utf8').split(os.EOL);\n" }, match: /os\.EOL/ },
    ],
    good: [
      { name: 'both endings', files: { 'l.mjs': NODE + "const lines = fs.readFileSync(file, 'utf8').split(/\\r?\\n/);\n" } },
      { name: 'endings pinned by .gitattributes', files: { '.gitattributes': '* text=auto eol=lf\n', 'l.mjs': NODE + "const lines = fs.readFileSync(file, 'utf8').split('\\n');\n" } },
      { name: 'not file content', files: { 'l.mjs': NODE + "const parts = message.split('\\n');\n" } },
    ],
  },
];
