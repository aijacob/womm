// The literal "works on my machine" bug: a path to one person's home folder, external drive
// or D: drive, left in code or config.

import { defineRule, ALL_OS } from '../meta.js';
import { posix, isVendorPath, isTestPath, isFixturePath, truncate } from '../util.js';
import { JS_EXT, PY_EXT, SH_EXT } from '../model.js';

export const rules = [
  defineRule({
    id: 'machine/home-path',
    title: 'Path to one person\'s home folder',
    breaks: ALL_OS,
    severity: 'warn',
    // womm-ignore-next-line machine/home-path
    summary: 'A path like /Users/alex/project or C:\\Users\\alex\\data only exists on Alex\'s computer. Everyone else gets "file not found".',
    symptoms: [],
    fix: 'Use a path relative to the project, an environment variable, or the home directory API (os.homedir(), Path.home()).',
    refs: ['https://nodejs.org/api/os.html#oshomedir', 'https://docs.python.org/3/library/pathlib.html#pathlib.Path.home'],
  }),
  defineRule({
    id: 'machine/absolute-path',
    title: 'Absolute path to a drive or volume on one machine',
    breaks: ALL_OS,
    severity: 'warn',
    // womm-ignore-next-line machine/absolute-path
    summary: 'D:\\datasets\\train or /Volumes/Backup/assets points at a disk that other machines do not have.',
    symptoms: ['The device is not ready'],
    fix: 'Use a path relative to the project, or read the location from an environment variable or a config file that is not committed.',
    refs: ['https://12factor.net/config'],
  }),
];

const GENERIC = new Set(
  `user username usr you your yourname your-name your_name yourusername your-username your_username youruser name me my myuser myname
  example foo bar baz qux test tester testuser demo john johndoe john.doe john_doe jdoe jane janedoe alice bob carol dave admin administrator root shared public
  default guest runner runneradmin node ubuntu ec2-user vagrant pi app appuser vscode codespace gitpod circleci travis vsts site deploy
  deployer git linuxbrew dev developer docker jovyan coder build builder buildozer web www www-data project user1 user2
  someone somebody xxx xyz abc foobar hadoop spark debian centos fedora opc azureuser cloudshell-user containeruser containeradministrator
  jenkins gitlab-runner buildkite-agent bamboo teamcity ci worker nobody nonroot appveyor kali parallels ansible postgres mysql redis
  nginx apache steam oracle vcap lambda heroku dokku render work workspace homeassistant hass abuild mambauser micromamba conda python
  django flask rails ruby tomcat kafka airflow jupyter rstudio shiny nix nixbld brew chronos android pwuser seluser chrome wine deck
  local home users documents desktop downloads src opt bin lib var tmp temp path dir folder file directory some any x y z a b c
  user_name u uname login account profile owner author developer_name whoever nobody somebody_else person mac macuser macbook macos windows win
  linux unix all all-users allusers currentuser current-user current_user`.split(/\s+/),
);

const CONFIG_LIKE = /\.(json|jsonc|json5|ya?ml|toml|ini|cfg|conf|config|env|xml|plist|properties|gradle|kts|lock|cmake|mk|pbxproj|xcconfig|code-workspace|csproj|sln|props|targets|pth|ipynb|tf|tfvars|mod|rc)$|(^|\/)(\.env[^/]*|\.npmrc|\.yarnrc|\.pypirc|\.condarc|Makefile|makefile|GNUmakefile|[^/]*Dockerfile[^/]*|CMakeLists\.txt|Gemfile|Podfile|Pipfile|requirements[^/]*\.txt|go\.mod|go\.work|Cargo\.toml|pyvenv\.cfg|docker-compose[^/]*\.ya?ml|compose\.ya?ml)$/i;
const CODE_LIKE = /\.(rb|go|rs|java|kt|kts|swift|c|cc|cpp|cxx|h|hpp|cs|php|ps1|psm1|bat|cmd|lua|pl|r|R|jl|scala|dart|ex|exs|m|mm|sql|gd|vb)$/;
const C_LIKE = /\.(go|rs|java|kt|kts|swift|c|cc|cpp|cxx|h|hpp|cs|php|scala|dart|gradle|m|mm)$/;
const HASH_LIKE = /\.(rb|pl|r|R|jl|ex|exs|ps1|psm1|ya?ml|toml|ini|cfg|conf|properties|tf|tfvars|cmake|mk)$|(^|\/)(\.env[^/]*|Makefile|makefile|GNUmakefile|CMakeLists\.txt|Gemfile|Podfile|Pipfile)$/;
const DOC_LIKE = /\.(md|mdx|markdown|rst|txt|adoc|asciidoc|html?|tex|org)$|(^|\/)(CHANGELOG|CHANGES|HISTORY|NEWS|AUTHORS|LICENSE|NOTICE)[^/]*$/i;

const POSIX_HOME = /(?:^|[^A-Za-z0-9_.~/-])((?:\/mnt\/[a-z])?\/(?:Users|home)\/([A-Za-z0-9][A-Za-z0-9._-]*)(?=\/[A-Za-z0-9_.-]))/g;
const WIN_HOME = /(?:^|[^A-Za-z0-9])([A-Za-z]:(?:\\{1,2}|\/)(?:Users|Documents and Settings)(?:\\{1,2}|\/)([^\\/\s"'<>|:*?%${}]+)(?=\\|\/))/g;
const MAC_VOLUME = /(?:^|[^A-Za-z0-9_.~/-])(\/Volumes\/([^/\s"'<>|:*?$](?:[^/"'<>|:*?$\n]*[^/\s"'<>|:*?$])?)(?=\/[A-Za-z0-9_.-]))/g;
const WIN_DRIVE = /(["'`])([C-Zc-z]:(?:\\{1,2}|\/)(?!\/)[A-Za-z0-9_][^"'`\n<>|*?]*)\1/g;

function isGenericName(name) {
  const n = name.toLowerCase();
  if (GENERIC.has(n)) return true;
  if (/^(your|my|the|some|any)[-_.]?/.test(n) && n.length < 24) return true;
  if (/[<>{}$%*[\]]|\.\.\./.test(name)) return true;
  if (/^(x+|\?+|_+|-+|\d+)$/.test(n)) return true;
  if (/user(name)?\d*$|^user|example|sample|placeholder|dummy|fake|whoami/.test(n)) return true;
  return false;
}

export async function run(ctx) {
  const { repo } = ctx;
  const ids = new Set((repo.info.identities || []).map((s) => String(s).toLowerCase()).filter((s) => s.length > 1));
  const MAX_PER_FILE = 6;

  const candidates = repo.sources((p, f) => {
    if (f.size > 3_000_000 || isFixturePath(p)) return false;
    // CI definitions, Dockerfiles and dev containers describe machines of their own
    if (/^\.github\//.test(p) || /(^|\/)\.devcontainer\//.test(p) || /(^|\/)[^/]*Dockerfile[^/]*$|(^|\/)Containerfile$|\.(gitlab-ci|travis)\.ya?ml$|(^|\/)\.circleci\//.test(p)) return false;
    return JS_EXT.test(p) || PY_EXT.test(p) || SH_EXT.test(p) || CONFIG_LIKE.test(p) || CODE_LIKE.test(p);
  });

  for (const f of candidates) {
    const path = f.path;
    // strip comments with the scanner that fits the language: // and /* */, or #
    const kind = JS_EXT.test(path) || C_LIKE.test(path) ? 'js' : PY_EXT.test(path) || HASH_LIKE.test(path) ? 'py' : SH_EXT.test(path) ? 'sh' : 'plain';
    const src = await repo.source(path, kind);
    if (!src) continue;
    const code = src.code;
    if (!/Users|home\/|Volumes|:[\\/]/.test(code)) continue;
    const isConfig = CONFIG_LIKE.test(path);
    const isTest = isTestPath(path);
    const isLock = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|poetry\.lock|uv\.lock|Gemfile\.lock|composer\.lock)$/.test(path);
    let n = 0;
    const seen = new Set();

    const consider = (m, full, user, style) => {
      if (n >= MAX_PER_FILE) return;
      const mine = ids.has(user.toLowerCase());
      if (!mine && isGenericName(user)) return;
      if (!mine && (isTest || DOC_LIKE.test(path))) return;
      // skip URLs such as https://host/home/user/...
      const at = m.index + m[0].indexOf(full);
      const lineStart = code.lastIndexOf('\n', at) + 1;
      const before = code.slice(Math.max(lineStart, at - 160), at);
      const token = before.slice(Math.max(before.lastIndexOf(' '), before.lastIndexOf('"'), before.lastIndexOf("'"), before.lastIndexOf('('), before.lastIndexOf('=')) + 1);
      if (/[a-z][a-z0-9+.-]*:\/\/[^/]*$/i.test(token) && !/file:\/\/$/i.test(token)) return;
      if (/[a-z][a-z0-9+.-]*:\/\/[^\s"']*$/i.test(token) && !/^file:/i.test(token)) return;
      // regexes, globs and patterns that merely describe home folders
      const lineEnd = code.indexOf('\n', at);
      const lineText = code.slice(lineStart, lineEnd === -1 ? code.length : lineEnd);
      if (/\[\^?[^\]]*\]|\(\?[:=!]|\\[dws]\b|\.\*|\*\*/.test(lineText.slice(Math.max(0, at - lineStart - 20), at - lineStart + full.length + 30))) return;
      const key = full.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      n++;
      const tail = code.slice(at, at + 90).split(/["'`\s,)\]}<>]/)[0];
      ctx.report({
        rule: 'machine/home-path',
        file: path,
        line: src.idx.pos(at).line,
        severity: mine ? 'error' : isLock || isConfig ? 'warn' : 'warn',
        message: mine
          ? `"${truncate(tail, 70)}" is inside your own home folder ("${user}"). It exists on this machine only.`
          : `"${truncate(tail, 70)}" is inside the home folder of a user named "${user}". It exists on that ${style} machine only.`,
        confidence: mine ? 'high' : isConfig ? 'medium' : 'low',
      });
    };

    for (const m of code.matchAll(POSIX_HOME)) consider(m, m[1], m[2], m[1].startsWith('/mnt/') ? 'WSL' : m[1].startsWith('/Users') ? 'macOS' : 'Linux');
    for (const m of code.matchAll(WIN_HOME)) consider(m, m[1], m[2], 'Windows');

    if (isTest || DOC_LIKE.test(path)) continue;
    for (const m of code.matchAll(MAC_VOLUME)) {
      if (n >= MAX_PER_FILE) break;
      const vol = m[2];
      if (/^(Macintosh HD|Data|Preboot|Recovery|VM|Update|xarts|iSCPreboot|Hardware)$/i.test(vol) || isGenericName(vol) || /[<>{}$*]/.test(vol)) continue;
      const at = m.index + m[0].indexOf(m[1]);
      if (seen.has(m[1])) continue;
      seen.add(m[1]);
      n++;
      ctx.report({ rule: 'machine/absolute-path', file: path, line: src.idx.pos(at).line, message: `"${truncate(code.slice(at, at + 80).split(/["'`\s,)]/)[0], 70)}" is on a disk named "${vol}" that is plugged into one Mac.`, confidence: 'medium' });
    }
    if (isConfig || kind === 'py' || kind === 'js' || /\.(ipynb|r|R|jl|m)$/.test(path)) {
      for (const m of code.matchAll(WIN_DRIVE)) {
        if (n >= MAX_PER_FILE) break;
        const p = m[2];
        const first = p.replace(/^[A-Za-z]:[\\/]+/, '').split(/[\\/]/)[0];
        // placeholders in examples, and folders every Windows machine has
        if (!first || /^(?:path|to|dir|directory|folder|file|files|foo|bar|baz|xxx|example\w*|sample\w*|your[\w-]*|my[\w-]*|some[\w-]*|temp|tmp|windows|winnt|program files|programdata|program files \(x86\)|users|inetpub|xampp|wamp|wamp64|msys64|cygwin64|tools|hostedtoolcache|a|actions-runner|python\d*|nodejs|perl|ruby\d*|go|java|jdk[\w.-]*|mingw\w*|git|opt|bin|usr|var|etc|src|app|code|projects?)$/i.test(first) || /[<>{}$%*]|\.\.\./.test(first)) continue;
        if (!/[\\/]/.test(p.slice(3))) continue; // need at least two levels to look like a real location
        if (/%[A-Za-z_]+%|\$\{?\w|\{\w*\}|<\w+>|\\[dwsntr]\b(?![\\/])|\.\*/.test(p)) continue;
        const at = m.index + 1;
        const key = p.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        n++;
        ctx.report({ rule: 'machine/absolute-path', file: path, line: src.idx.pos(at).line, message: `"${truncate(p, 70)}" is an absolute path on the ${p[0].toUpperCase()}: drive of one Windows machine.`, confidence: 'low', severity: isConfig || /\.ipynb$/.test(path) ? 'warn' : 'info' });
      }
    }
  }
}

export { isVendorPath, posix };
