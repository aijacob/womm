// Dependencies that only install on one operating system, and lockfiles that only describe one.

import { defineRule, WINDOWS, MACOS, LINUX, ALL_OS } from '../meta.js';
import { posix, lineIndex, plural, isVendorPath, isTestPath, isFixturePath, uniq } from '../util.js';
import { collectContexts, findJsonKeyLine } from '../contexts.js';
import { parseYaml, toJS } from '../yaml.js';

export const rules = [
  defineRule({
    id: 'deps/platform-package',
    title: 'A package for one operating system is a required dependency',
    breaks: ALL_OS,
    summary: 'Packages like @rollup/rollup-darwin-arm64 or fsevents declare the OS and CPU they run on. Listed under dependencies or devDependencies, npm refuses to install the project anywhere else.',
    symptoms: ['EBADPLATFORM', 'Unsupported platform for', 'notsup Unsupported platform', 'npm error code EBADPLATFORM', 'wanted {"os":"darwin"'],
    fix: 'Remove it. The parent package (rollup, esbuild, sharp...) installs the right build by itself. If you really need it, move it to optionalDependencies.',
    refs: ['https://docs.npmjs.com/cli/v11/configuring-npm/package-json#os', 'https://docs.npmjs.com/cli/v11/configuring-npm/package-json#optionaldependencies'],
  }),
  defineRule({
    id: 'deps/lockfile-one-platform',
    title: 'package-lock.json is missing the builds for other operating systems',
    breaks: ALL_OS,
    summary: 'A known npm bug writes only the current machine\'s optional native packages into package-lock.json when it is regenerated next to an existing node_modules. `npm ci` on any other OS then cannot find its binary.',
    patterns: [/Cannot find module '?@?[\w/.-]*[-.](?:darwin|linux|win32)[-.](?:x64|arm64|ia32|arm)[\w.-]*/],
    symptoms: ['Cannot find module @rollup/rollup-linux-x64-gnu', 'Cannot find module @rollup/rollup-win32-x64-msvc', 'npm has a bug related to optional dependencies', 'Cannot find module \'@esbuild/linux-x64\'', 'You installed esbuild for another platform', 'Cannot find native binding', "Cannot find module '../lightningcss.linux-x64-gnu.node'", 'Failed to load native binding', "Cannot find module '@tailwindcss/oxide-linux-x64-gnu'", 'Could not load the "sharp" module using the linux-x64 runtime'],
    fix: 'Delete node_modules and package-lock.json together, then run `npm install` once so npm records every platform.',
    refs: ['https://github.com/npm/cli/issues/4828', 'https://docs.npmjs.com/cli/v11/configuring-npm/package-lock-json'],
  }),
  defineRule({
    id: 'deps/pip-platform-package',
    title: 'Python requirement only exists for one operating system',
    breaks: ALL_OS,
    summary: 'A requirements file made with `pip freeze` on one OS lists packages that have no build for the others (pywin32, pyobjc, uvloop). `pip install -r` fails there.',
    symptoms: ['No matching distribution found for pywin32', 'Could not find a version that satisfies the requirement pywin32', 'No matching distribution found for pyobjc', 'uvloop does not support Windows at the moment', 'RuntimeError: uvloop does not support Windows', 'No matching distribution found for pywinpty'],
    fix: 'Add an environment marker: `pywin32>=306; sys_platform == "win32"`.',
    refs: ['https://packaging.python.org/en/latest/specifications/dependency-specifiers/#environment-markers', 'https://pip.pypa.io/en/stable/reference/requirement-specifiers/'],
  }),
  defineRule({
    id: 'deps/conda-export',
    title: 'conda environment file was exported from one machine',
    breaks: ALL_OS,
    summary: '`conda env export` writes exact build strings, OS-specific system packages and the local install prefix. The file only solves on the same operating system.',
    symptoms: ['ResolvePackageNotFound', 'PackagesNotFoundError', 'Solving environment: failed', 'LibMambaUnsatisfiableError'],
    fix: 'Export with `conda env export --from-history`, or at least `--no-builds`, and delete the prefix line.',
    refs: ['https://docs.conda.io/projects/conda/en/stable/user-guide/tasks/manage-environments.html#exporting-an-environment-file-across-platforms'],
  }),
];

const OS_TOKEN = '(darwin|linux|win32|windows|freebsd|openbsd|netbsd|android|sunos|aix|openharmony|linuxmusl)';
const ARCH_TOKEN = '(x64|arm64|arm|ia32|x86|x86_64|aarch64|ppc64|ppc64le|s390x|riscv64|loong64|mips64el|universal|armv7|armv7l|armv6|armhf)';
// name ends with -<os>-<arch>[-abi], or is in the @esbuild/<os>-<arch> style
const PLATFORM_PKG = new RegExp('(?:^|[-/.])' + OS_TOKEN + '[-_.]' + ARCH_TOKEN + '(?:[-_.](?:gnu|musl|msvc|gnueabihf|musleabihf|eabi|android|ohos))?$', 'i');
const OS_OF = Object.assign(Object.create(null), { darwin: MACOS, linux: LINUX, linuxmusl: LINUX, win32: WINDOWS, windows: WINDOWS });

function platformOf(name) {
  const m = PLATFORM_PKG.exec(name);
  if (!m) return null;
  return { os: m[1].toLowerCase(), arch: m[2].toLowerCase(), family: OS_OF[m[1].toLowerCase()] ?? null };
}

// Only packages whose installation fails elsewhere: no wheel for the OS and an sdist that cannot
// build there. Pure-Python packages that merely do nothing on another OS are left out on purpose.
const WIN_ONLY_PY = new Set(['pywin32', 'pypiwin32', 'pywinpty', 'windows-curses']);
const MAC_ONLY_PY = new Set(['pyobjc', 'pyobjc-core', 'rumps', 'macfsevents', 'py-applescript']);
const LINUX_ONLY_PY = new Set(['systemd-python', 'evdev', 'python-prctl']);
const NO_WINDOWS_PY = new Set(['uvloop', 'uwsgi', 'gnureadline']);
const PLATFORM_REQ_FILE = /(^|[/_.-])(win|win32|windows|nt|linux|darwin|macos|osx|mac|posix|unix)([/_.-]|$)/i;

function pyPlatform(name) {
  const n = name.toLowerCase().replace(/[_.]+/g, '-');
  if (WIN_ONLY_PY.has(n)) return { only: WINDOWS, breaks: [MACOS, LINUX] };
  if (MAC_ONLY_PY.has(n) || /^pyobjc-framework-/.test(n)) return { only: MACOS, breaks: [WINDOWS, LINUX] };
  if (LINUX_ONLY_PY.has(n)) return { only: LINUX, breaks: [WINDOWS, MACOS] };
  if (NO_WINDOWS_PY.has(n)) return { only: null, breaks: [WINDOWS] };
  return null;
}

const CONDA_OS_PACKAGES = {
  linux: /^(?:_libgcc_mutex|_openmp_mutex|ld_impl_linux-64|libgcc-ng|libgcc|libstdcxx-ng|libgomp|libgfortran-ng|libgfortran5|libuuid|libnsl|libxcrypt|sysroot_linux-64|kernel-headers_linux-64|binutils_impl_linux-64|gcc_impl_linux-64)$/,
  windows: /^(?:vc|vc14_runtime|vs2015_runtime|ucrt|vs2017_win-64|vs2019_win-64|vs2022_win-64|m2w64-.+|msys2-conda-epoch|pywin32|wincertstore|win_inet_pton|pywinpty|winpty|menuinst|powershell_shortcut|intel-openmp-win)$/,
  macos: /^(?:libcxx|appnope|libgfortran-osx|llvm-openmp-osx|python\.app|macholib|osx-arm64|clang_osx-64|clang_osx-arm64)$/,
};

export async function run(ctx) {
  const { repo } = ctx;
  const ctxs = await collectContexts(repo);

  // ---- npm: platform packages as hard dependencies
  // pnpm and Yarn can be told to install every platform's build (supportedArchitectures); then it is deliberate
  let allArchitectures = false;
  for (const f of repo.files) {
    if (!/(^|\/)(pnpm-workspace\.yaml|\.yarnrc\.yml|\.npmrc|package\.json)$/.test(f.path) || isVendorPath(f.path) || f.path.split('/').length > 3) continue;
    const t = await repo.text(f.path);
    if (t && /supportedArchitectures|supported-architectures/.test(t)) allArchitectures = true;
  }
  for (const { path, pkg } of ctxs.packages) {
    if (allArchitectures || isTestPath(path)) continue;
    const text = await repo.text(path);
    const idx = lineIndex(text);
    // a package that lists builds for several operating systems is packaging them, not depending on one
    const families = new Set();
    for (const section of ['dependencies', 'devDependencies']) {
      for (const name of Object.keys((pkg[section] && typeof pkg[section] === 'object' && pkg[section]) || {})) {
        const plat = platformOf(name);
        if (plat && plat.family) families.add(plat.family);
      }
    }
    if (families.size > 1) continue;
    for (const section of ['dependencies', 'devDependencies']) {
      const deps = pkg[section];
      if (!deps || typeof deps !== 'object') continue;
      for (const name of Object.keys(deps)) {
        const plat = name === 'fsevents' ? { os: 'darwin', family: MACOS } : platformOf(name);
        if (!plat || !plat.family) continue;
        // a package whose own "os" field allows only this platform is not our problem
        if (Array.isArray(pkg.os) && pkg.os.length === 1) continue;
        const others = ALL_OS.filter((o) => o !== plat.family);
        ctx.report({
          rule: 'deps/platform-package',
          file: path,
          line: findJsonKeyLine(text, idx, section, name),
          breaks: others,
          message: `"${name}" in ${section} only installs on ${plat.os}${plat.arch ? ' ' + plat.arch : ''}. On any other machine \`npm install\` stops with EBADPLATFORM.`,
          fix: name === 'fsevents' ? 'Remove it (chokidar and others pull it in as an optional dependency), or move it to optionalDependencies.' : 'Remove it. The parent package installs the matching build on each machine.',
        });
      }
    }
  }

  // ---- npm: lockfile with only one platform's optional binaries
  for (const f of repo.files.filter((x) => /(^|\/)(package-lock\.json|npm-shrinkwrap\.json)$/.test(x.path) && !isVendorPath(x.path) && !isFixturePath(x.path))) {
    const lock = await repo.json(f.path);
    if (!lock || typeof lock.packages !== 'object' || !lock.packages) continue;
    const pk = lock.packages;
    // Node's lookup: the package's own node_modules first, then each parent's, up to the root.
    const resolve = (fromPath, name) => {
      let base = fromPath;
      for (;;) {
        const cand = (base ? base + '/' : '') + 'node_modules/' + name;
        if (pk[cand]) return cand;
        if (base === '') return null;
        const i = base.lastIndexOf('/node_modules/');
        if (i !== -1) base = base.slice(0, i);
        else if (base.startsWith('node_modules/')) base = '';
        else {
          const j = base.lastIndexOf('/');
          base = j === -1 ? '' : base.slice(0, j);
        }
      }
    };
    const broken = [];
    for (const [path, entry] of Object.entries(pk)) {
      if (!entry || typeof entry.optionalDependencies !== 'object' || !entry.optionalDependencies) continue;
      const plats = Object.keys(entry.optionalDependencies).map((n) => ({ n, p: platformOf(n) })).filter((x) => x.p && x.p.family);
      if (plats.length < 3) continue;
      const present = plats.filter((x) => resolve(path, x.n));
      const missing = plats.filter((x) => !resolve(path, x.n));
      if (!missing.length || !present.length) continue;
      const name = path === '' ? lock.name || 'the root package' : path.slice(path.lastIndexOf('node_modules/') + 13);
      broken.push({ name, present, missing });
    }
    if (!broken.length) continue;
    const missingFamilies = uniq(broken.flatMap((b) => b.missing.map((m) => m.p.family)));
    const presentPlat = uniq(broken.flatMap((b) => b.present.map((m) => `${m.p.os}-${m.p.arch}`)));
    const first = broken[0];
    const text = await repo.text(f.path);
    const at = text.indexOf('"node_modules/' + first.name + '"');
    ctx.report({
      rule: 'deps/lockfile-one-platform',
      file: f.path,
      line: at === -1 ? 1 : lineIndex(text).pos(at).line,
      breaks: missingFamilies,
      message: `${posix.basename(f.path)} only records the ${presentPlat.slice(0, 3).join(', ')} build of ${plural(broken.length, 'package')} with native binaries (${broken.slice(0, 4).map((b) => b.name).join(', ')}${broken.length > 4 ? ', ...' : ''}). ${first.name} alone is missing ${plural(first.missing.length, 'other build')}, for example ${first.missing.slice(0, 2).map((m) => m.n).join(' and ')}. \`npm ci\` on those machines fails with "Cannot find module".`,
    });
  }

  // ---- Python requirements
  const reqFiles = repo.sources((p) => /(^|\/)(requirements[^/]*\.(txt|in)|constraints[^/]*\.txt)$/i.test(p) || /(^|\/)requirements\/[^/]+\.(txt|in)$/i.test(p));
  for (const f of reqFiles) {
    if (PLATFORM_REQ_FILE.test(f.path) || isFixturePath(f.path)) continue; // requirements-windows.txt says what it is
    const text = await repo.text(f.path);
    if (!text) continue;
    text.split(/\r?\n/).forEach((raw, i) => bareRequirement(ctx, f.path, i + 1, raw));
  }

  const PLATFORM_EXTRA = /win|mac|darwin|osx|linux|posix|unix|nt\b/i;
  for (const f of repo.sources((p) => /(^|\/)(pyproject\.toml|Pipfile|setup\.cfg|setup\.py)$/.test(p) && !isFixturePath(p))) {
    const text = await repo.text(f.path);
    if (!text) continue;
    const base = posix.basename(f.path);
    const lines = text.split(/\r?\n/);
    let section = '';
    let key = null; // the list we are inside, if any
    let depth = 0;
    lines.forEach((raw, i) => {
      const line = raw.replace(/\s+#.*$/, '');
      if (base !== 'setup.py') {
        const sm = /^\s*\[+([^[\]]+)\]+\s*$/.exec(line);
        if (sm) {
          section = sm[1].trim().replace(/["']/g, '');
          key = null;
          depth = 0;
          return;
        }
      }

      if (base === 'setup.cfg') {
        // ini: "install_requires =" followed by indented bare lines
        const km = /^([A-Za-z_][\w.-]*)\s*=\s*(.*)$/.exec(line);
        if (km) {
          key = km[1];
          if (km[2].trim() && wantsCfg(section, key)) bareRequirement(ctx, f.path, i + 1, km[2]);
          return;
        }
        if (/^\s+\S/.test(line) && key && wantsCfg(section, key)) bareRequirement(ctx, f.path, i + 1, line);
        return;
      }

      if (base === 'Pipfile' || /^tool\.poetry\.(?:dev-)?dependencies$|^tool\.poetry\.group\.[^.]+\.dependencies$/.test(section)) {
        const km = /^\s*["']?([A-Za-z0-9][A-Za-z0-9._-]*)["']?\s*=\s*(.+)$/.exec(line);
        if (km && (base !== 'Pipfile' || /^(packages|dev-packages)$/.test(section))) {
          const plat = pyPlatform(km[1]);
          if (plat && !/markers|platform|sys_platform|os_name/.test(km[2])) reportPy(ctx, f.path, i + 1, km[1], plat, line.trim());
        }
        return;
      }

      // pyproject.toml arrays and setup.py lists: quoted requirement strings
      const open = /(?:^|[\s,({])["']?([A-Za-z_][\w.-]*)["']?\s*[=:]\s*\[/.exec(line);
      if (depth === 0 && open) key = open[1];
      const inDeps =
        base === 'setup.py'
          ? key != null && /^(install_requires|setup_requires|tests_require|requires)$/.test(key)
          : (section === 'project' && key === 'dependencies') ||
            (section === 'build-system' && key === 'requires') ||
            (section === 'tool.uv' && key === 'dev-dependencies') ||
            (/^(project\.optional-dependencies|dependency-groups|tool\.pdm\.dev-dependencies)$/.test(section) && key != null && !PLATFORM_EXTRA.test(key));
      if (inDeps && (depth > 0 || open)) {
        for (const q of line.matchAll(/["']([A-Za-z0-9][A-Za-z0-9._-]*)\s*(?:\[[^\]]*\])?\s*((?:[<>=!~]=?|===)[^"';]*)?(;[^"']*)?["']/g)) {
          const plat = pyPlatform(q[1]);
          if (plat && !q[3]) reportPy(ctx, f.path, i + 1, q[1], plat, q[0]);
        }
      }
      for (const ch of line.replace(/["'][^"']*["']/g, '')) {
        if (ch === '[') depth++;
        else if (ch === ']') depth = Math.max(0, depth - 1);
      }
      if (depth === 0 && !open) key = null;
      if (depth === 0 && open && /\]/.test(line.slice(open.index))) key = null;
    });
  }

  // ---- conda environment files
  for (const f of repo.sources((p) => /(^|\/)(environment|env|conda)[^/]*\.ya?ml$/i.test(p) && !isFixturePath(p) && !PLATFORM_REQ_FILE.test(p))) {
    const text = await repo.text(f.path);
    if (!text || !/^[^\S\r\n]*dependencies\s*:/m.test(text)) continue;
    const doc = toJS(parseYaml(text));
    if (!doc || !Array.isArray(doc.dependencies)) continue;
    const deps = doc.dependencies.filter((d) => typeof d === 'string');
    if (!deps.length) continue;
    const withBuild = deps.filter((d) => /^[^=\s]+=[^=\s]+=[^=\s]+$/.test(d));
    const osHits = { linux: [], windows: [], macos: [] };
    for (const d of deps) {
      const name = d.split(/[=<>!\s]/)[0];
      for (const os of Object.keys(CONDA_OS_PACKAGES)) if (CONDA_OS_PACKAGES[os].test(name)) osHits[os].push(name);
    }
    const from = Object.entries(osHits).sort((a, b) => b[1].length - a[1].length)[0];
    const hasPrefix = typeof doc.prefix === 'string';
    if (withBuild.length / deps.length < 0.5 && from[1].length < 2) continue;
    const idx = lineIndex(text);
    const firstBuild = withBuild[0] ? text.indexOf(withBuild[0]) : -1;
    const madeOn = from[1].length ? from[0] : null;
    ctx.report({
      rule: 'deps/conda-export',
      file: f.path,
      line: firstBuild === -1 ? 1 : idx.pos(firstBuild).line,
      breaks: madeOn ? ALL_OS.filter((o) => o !== madeOn) : ALL_OS,
      message: `${posix.basename(f.path)} is a raw \`conda env export\`${madeOn ? ` from ${madeOn === 'macos' ? 'macOS' : madeOn === 'windows' ? 'Windows' : 'Linux'}` : ''}: ${plural(withBuild.length, 'dependency has', 'dependencies have')} an exact build string${from[1].length ? `, and it lists OS packages such as ${from[1].slice(0, 2).join(' and ')}` : ''}${hasPrefix ? ', plus the local prefix path' : ''}. It will not solve on another operating system.`,
    });
  }
}

function wantsCfg(section, key) {
  if (section === 'options') return /^(install_requires|setup_requires|tests_require)$/.test(key);
  if (section === 'options.extras_require') return !/win|mac|darwin|osx|linux|posix|unix/i.test(key);
  return false;
}

/** One line of a requirements file: `name==1.0 ; marker  # comment`. */
function bareRequirement(ctx, file, lineNo, raw) {
  const line = raw.replace(/\s+#.*$/, '').trim();
  if (!line || line.startsWith('#') || line.startsWith('-')) return;
  const m = /^([A-Za-z0-9][A-Za-z0-9._-]*)/.exec(line);
  if (!m) return;
  const plat = pyPlatform(m[1]);
  if (!plat || /;/.test(line)) return;
  reportPy(ctx, file, lineNo, m[1], plat, line);
}

function reportPy(ctx, file, line, name, plat, snippet) {
  const marker = plat.only === WINDOWS ? 'sys_platform == "win32"' : plat.only === MACOS ? 'sys_platform == "darwin"' : plat.only === LINUX ? 'sys_platform == "linux"' : 'sys_platform != "win32"';
  const label = plat.only === WINDOWS ? 'Windows' : plat.only === MACOS ? 'macOS' : plat.only === LINUX ? 'Linux' : null;
  ctx.report({
    rule: 'deps/pip-platform-package',
    file,
    line,
    breaks: plat.breaks,
    message: label ? `"${name}" only exists for ${label}, and this line has no environment marker. \`pip install\` fails on every other operating system.` : `"${name}" has no Windows build, and this line has no environment marker. \`pip install\` fails on Windows.`,
    fix: `${name}; ${marker}`,
    snippet,
  });
}
