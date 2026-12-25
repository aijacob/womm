// Every place a shell command hides in a repo: npm scripts, Makefile recipes, CI `run:` steps,
// Dockerfile RUN lines and plain script files. Each becomes one "context" with the code, where
// it sits, which shell runs it and on which operating systems. Several rule modules share this.

import { posix, lineIndex, isVendorPath, isTestPath, isFixturePath } from './util.js';
import { maskSh } from './lex-sh.js';
import { parseYaml, toJS, yget, yentries, yitems } from './yaml.js';
import { SH_EXT, shellKind } from './model.js';
import { WINDOWS, MACOS, LINUX } from './meta.js';
import { expandMatrix, runnerOs, evalCondition } from './gha.js';

const MAKEFILE = /(^|\/)(GNUmakefile|[Mm]akefile|[^/]+\.mk)$/;
const DOCKERFILE = /(^|\/)((?:[\w.-]+\.)?[Dd]ockerfile(?:\.[\w.-]+)?|Containerfile)$/;
const WORKFLOW = /^\.github\/workflows\/[^/]+\.ya?ml$/;
/** Folders whose scripts only ever run on the CI machines. */
export const CI_DIR = /^(?:\.github|\.circleci|\.gitlab|\.buildkite|\.ci|ci|\.azure-pipelines|\.devcontainer)\//;

/**
 * @typedef {{kind:'npm'|'make'|'workflow'|'docker'|'script', file:string, line:number, code:string,
 *   lineOf:(offset:number)=>number, dialect:'sh'|'bash'|'zsh'|'pwsh'|'cmd'|'unknown', runsOn:string[],
 *   cwd:string, name?:string, meta?:object, guardText?:string}} ShellContext
 */

export async function collectContexts(repo) {
  if (repo._contexts) return repo._contexts;
  const out = { npm: [], make: [], workflow: [], docker: [], script: [], makefiles: [], dockerfiles: [], workflows: [], packages: [] };

  // ---- package.json scripts
  for (const path of repo.packageJsonPaths()) {
    if (isFixturePath(path)) continue; // a package.json that is test data, not a project
    const pkg = await repo.json(path);
    if (!pkg || typeof pkg !== 'object') continue;
    const text = await repo.text(path);
    const idx = lineIndex(text);
    const dir = posix.dirname(path);
    const pm = await packageManager(repo, dir, pkg);
    out.packages.push({ path, dir, pkg, pm });
    const scripts = pkg.scripts && typeof pkg.scripts === 'object' ? pkg.scripts : {};
    for (const [name, value] of Object.entries(scripts)) {
      if (typeof value !== 'string' || !value.trim()) continue;
      const line = findJsonKeyLine(text, idx, 'scripts', name);
      out.npm.push({ kind: 'npm', file: path, line, code: value, lineOf: () => line, dialect: 'sh', runsOn: [WINDOWS, MACOS, LINUX], cwd: dir, name, meta: { pkg, pm } });
    }
  }

  // ---- Makefiles
  for (const f of repo.sources((p) => MAKEFILE.test(p))) {
    const text = await repo.text(f.path);
    if (text == null) continue;
    const mk = parseMakefile(text);
    out.makefiles.push({ file: f.path, text, ...mk });
    for (const r of mk.recipes) {
      out.make.push({ kind: 'make', file: f.path, line: r.line, code: r.code, lineOf: (o) => r.line + countNewlines(r.code, o), dialect: mk.shell, runsOn: [MACOS, LINUX], cwd: posix.dirname(f.path), name: r.target });
    }
  }

  // ---- GitHub workflows
  for (const f of repo.files.filter((x) => WORKFLOW.test(x.path))) {
    const text = await repo.text(f.path);
    if (text == null) continue;
    const wf = parseWorkflow(text);
    if (!wf) continue;
    out.workflows.push({ file: f.path, text, ...wf });
    for (const step of wf.steps) {
      if (step.run == null) continue;
      out.workflow.push({
        kind: 'workflow',
        file: f.path,
        line: step.runLine,
        code: step.run,
        lineOf: (o) => step.runLine + (step.literal ? countNewlines(step.run, o) : 0),
        dialect: step.shellName,
        runsOn: step.os,
        cwd: step.workdir && !step.workdir.includes('${{') ? posix.normalize(step.workdir) : '',
        name: step.name || step.jobId,
        meta: step,
      });
    }
  }

  // ---- Dockerfiles
  for (const f of repo.sources((p) => DOCKERFILE.test(p))) {
    const text = await repo.text(f.path);
    if (text == null) continue;
    const df = parseDockerfile(text);
    out.dockerfiles.push({ file: f.path, text, ...df });
    for (const stage of df.stages) {
      for (const ins of stage.instructions) {
        if (ins.op === 'RUN' && !ins.exec) {
          out.docker.push({ kind: 'docker', file: f.path, line: ins.line, code: ins.shellCode, lineOf: (o) => ins.line + countNewlines(ins.shellCode, o), dialect: stage.shell, runsOn: [LINUX], cwd: '', meta: { stage } });
        }
      }
    }
  }

  // ---- script files
  const tested = new Set();
  for (const wf of out.workflows) for (const job of wf.jobs) for (const os of job.os) tested.add(os);
  const callers = [...out.npm, ...out.make, ...out.workflow];
  const scriptFiles = repo.sources((p, f) => !isFixturePath(p) && (SH_EXT.test(p) || (!posix.basename(p).includes('.') && f.size > 2 && f.size < 400_000) || /^\.husky\/[^/._][^/]*$/.test(p)));
  for (const f of scriptFiles) {
    const kind = await shellKind(repo, f);
    if (!kind) continue;
    const src = await repo.source(f.path, 'sh');
    if (!src) continue;
    const dialect = kind === 'bash' ? 'bash' : kind === 'zsh' ? 'zsh' : kind === 'sh-unknown' ? 'unknown' : 'sh';
    const she = await repo.shebang(f.path);

    // Where does this script really run? Wherever something we can see calls it.
    const base = posix.basename(f.path);
    const refRe = new RegExp('(?:^|[\\s/"\'=(])' + base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:$|[\\s"\'),;&|])');
    const definiteOn = new Set();
    for (const c of callers) {
      if (!c.code.includes(base) || !refRe.test(c.code)) continue;
      for (const os of c.runsOn) definiteOn.add(os);
    }
    let runsOn = [MACOS, LINUX];
    if (CI_DIR.test(f.path)) {
      // a CI helper only has to work where CI runs it
      const ci = [...(definiteOn.size ? definiteOn : tested.size ? tested : new Set([LINUX]))].filter((os) => os !== WINDOWS);
      runsOn = ci;
    }
    out.script.push({ kind: 'script', file: f.path, line: 1, code: src.code, lineOf: (o) => src.idx.pos(o).line, dialect, runsOn, cwd: posix.dirname(f.path), meta: { shebang: she, text: src.text, definiteOn, test: isTestPath(f.path) } });
  }

  repo._contexts = out;
  return out;
}

export function allShellContexts(ctxs) {
  return [...ctxs.npm, ...ctxs.make, ...ctxs.workflow, ...ctxs.docker, ...ctxs.script];
}

function countNewlines(s, upTo) {
  let n = 0;
  const end = Math.min(upTo, s.length);
  for (let i = 0; i < end; i++) if (s.charCodeAt(i) === 10) n++;
  return n;
}

/** Line of `"key":` inside the object stored under `"section"` in a JSON file. */
export function findJsonKeyLine(text, idx, section, key) {
  const sec = new RegExp('"' + escapeForRe(section) + '"\\s*:\\s*\\{').exec(text);
  const from = sec ? sec.index : 0;
  const re = new RegExp('"' + escapeForRe(key) + '"\\s*:', 'g');
  re.lastIndex = from;
  const m = re.exec(text);
  return m ? idx.pos(m.index).line : sec ? idx.pos(sec.index).line : 1;
}

function escapeForRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ---------------------------------------------------------------- package manager

/**
 * Which shell runs this package's scripts on Windows.
 *  - 'cmd'   npm, pnpm and Yarn 1 hand the script to cmd.exe
 *  - 'yarn'  Yarn 2+ and pnpm with shell-emulator use a small portable shell
 *  - 'bun'   bun run uses the Bun shell on Windows
 *  - 'custom' the project sets script-shell itself
 */
export async function packageManager(repo, dir, pkg) {
  const up = [];
  let d = dir;
  while (true) {
    up.push(d);
    if (!d) break;
    d = posix.dirname(d);
  }
  const at = (name) => up.map((x) => (x ? x + '/' + name : name)).find((p) => repo.has(p));
  const field = typeof pkg.packageManager === 'string' ? pkg.packageManager : '';
  let rootField = field;
  if (!rootField && repo.has('package.json') && dir) {
    const rootPkg = await repo.json('package.json');
    if (rootPkg && typeof rootPkg.packageManager === 'string') rootField = rootPkg.packageManager;
  }

  const npmrc = at('.npmrc');
  const npmrcText = npmrc ? (await repo.text(npmrc)) || '' : '';
  const scriptShell = /^[^\S\r\n]*script-shell\s*=\s*(.+)$/m.exec(npmrcText);
  if (scriptShell) return { name: 'npm', shell: 'custom', detail: scriptShell[1].trim().replace(/^["']|["']$/g, '') };

  if (/^bun@/.test(rootField) || (!rootField && (at('bun.lock') || at('bun.lockb')) && !at('package-lock.json') && !at('pnpm-lock.yaml') && !at('yarn.lock'))) {
    return { name: 'bun', shell: 'bun' };
  }
  if (/^pnpm@/.test(rootField) || (!rootField && at('pnpm-lock.yaml'))) {
    let emu = /^[^\S\r\n]*shell-emulator\s*=\s*true\s*$/m.test(npmrcText);
    const ws = at('pnpm-workspace.yaml');
    if (!emu && ws) emu = /^[^\S\r\n]*shellEmulator\s*:\s*true\s*$/m.test((await repo.text(ws)) || '');
    return { name: 'pnpm', shell: emu ? 'yarn' : 'cmd' };
  }
  const yarnMajor = /^yarn@(\d+)/.exec(rootField);
  if (yarnMajor) return { name: 'yarn', shell: Number(yarnMajor[1]) >= 2 ? 'yarn' : 'cmd' };
  if (!rootField && at('yarn.lock')) {
    if (at('.yarnrc.yml')) return { name: 'yarn', shell: 'yarn' };
    const lock = (await repo.text(at('yarn.lock'))) || '';
    return { name: 'yarn', shell: /^__metadata:/m.test(lock.slice(0, 400)) ? 'yarn' : 'cmd' };
  }
  return { name: 'npm', shell: 'cmd' };
}

// ---------------------------------------------------------------- Makefile

export function parseMakefile(text) {
  const lines = text.split(/\r?\n/);
  const recipes = [];
  let shell = 'sh';
  let inRule = false;
  let target = '';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const sm = /^\s*(?:override\s+)?SHELL\s*[:?]?=\s*(\S+)/.exec(line);
    if (sm) shell = /bash/.test(sm[1]) ? 'bash' : /zsh/.test(sm[1]) ? 'zsh' : 'sh';
    if (line.startsWith('\t') && inRule) {
      const startLine = i + 1;
      let code = line.slice(1);
      while (/\\$/.test(lines[i]) && i + 1 < lines.length) {
        i++;
        code += '\n' + lines[i].replace(/^\t/, '');
      }
      code = code.replace(/^[@+-]+/, '');
      // make expands $(VAR), ${VAR} and automatic variables before the shell sees the line
      code = code
        .replace(/\$\$/g, '\u0001')
        .replace(/\$\((?:[^()]|\([^()]*\))*\)/g, (m) => ' '.repeat(0) + 'MKVAR' + '_'.repeat(Math.max(0, m.length - 5)))
        .replace(/\$\{[^}]*\}/g, (m) => 'MKVAR' + '_'.repeat(Math.max(0, m.length - 5)))
        .replace(/\$[@<^*?+|%]/g, 'MK')
        .replace(/\$[A-Za-z_]/g, 'MK')
        .replace(/\u0001/g, '$');
      if (code.trim() && !code.trim().startsWith('#')) recipes.push({ line: startLine, code, target });
      continue;
    }
    if (/^[^\s#][^=]*:(?!=)/.test(line) && !/^\s*(?:ifeq|ifneq|ifdef|ifndef|else|endif|include|-include|define|endef|export|unexport|vpath)\b/.test(line)) {
      inRule = true;
      target = line.slice(0, line.indexOf(':')).trim();
      // `target: ; recipe` on one line
      const semi = /:[^;=]*;(.*)$/.exec(line);
      if (semi && semi[1].trim()) recipes.push({ line: i + 1, code: semi[1].replace(/\$\$/g, '$'), target });
      continue;
    }
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    if (!line.startsWith('\t')) inRule = false;
  }
  return { recipes, shell, lines };
}

// ---------------------------------------------------------------- Dockerfile

export function parseDockerfile(text) {
  const raw = text.split(/\r?\n/);
  const stages = [];
  let stage = null;
  let escape = '\\';
  const em = /^#\s*escape\s*=\s*(\S)/im.exec(raw.slice(0, 5).join('\n'));
  if (em) escape = em[1];
  for (let i = 0; i < raw.length; i++) {
    let line = raw[i];
    if (/^\s*(#|$)/.test(line)) continue;
    const startLine = i + 1;
    // heredoc: RUN <<EOF ... EOF
    const hd = /^\s*(RUN|COPY)\b[^\n]*<<-?\s*["']?(\w+)["']?/i.exec(line);
    let body = null;
    if (hd && /^\s*RUN/i.test(line)) {
      const tag = hd[2];
      const lines = [];
      i++;
      while (i < raw.length && raw[i].trim() !== tag) lines.push(raw[i++]);
      body = lines.join('\n');
    } else {
      while (line.trimEnd().endsWith(escape) && i + 1 < raw.length) {
        line = line.trimEnd().slice(0, -1);
        i++;
        while (i < raw.length && /^\s*#/.test(raw[i])) i++; // comments inside a continued instruction
        if (i < raw.length) line += '\n' + raw[i];
      }
    }
    const m = /^\s*(\w+)\s*([\s\S]*)$/.exec(line);
    if (!m) continue;
    const op = m[1].toUpperCase();
    let args = m[2];
    if (op === 'FROM') {
      const fm = /^(?:--\S+\s+)*(\S+)(?:\s+[Aa][Ss]\s+(\S+))?/.exec(args.trim());
      const image = fm ? fm[1] : '';
      const baseStage = stages.find((s) => s.name && s.name === image);
      stage = { from: image, line: startLine, name: fm && fm[2] ? fm[2] : null, instructions: [], shell: baseStage ? baseStage.shell : 'sh', base: baseStage ? baseStage.base : image, parent: baseStage || null };
      stages.push(stage);
      continue;
    }
    if (!stage) {
      stage = { from: '', line: startLine, name: null, instructions: [], shell: 'sh', base: '', parent: null };
      stages.push(stage);
    }
    const ins = { op, args, line: startLine, exec: false, shellCode: null, list: null };
    if (op === 'RUN' || op === 'CMD' || op === 'ENTRYPOINT' || op === 'SHELL') {
      const stripped = args.replace(/^(?:--\w+(?:=\S+)?\s+)+/, '');
      if (/^\s*\[/.test(stripped)) {
        try {
          ins.list = JSON.parse(stripped.trim());
          ins.exec = true;
        } catch {
          ins.list = null;
        }
      }
      if (!ins.exec) ins.shellCode = body != null ? body : stripped;
      if (op === 'SHELL' && ins.list && ins.list.length) stage.shell = /bash/.test(ins.list[0]) ? 'bash' : /pwsh|powershell/.test(ins.list[0]) ? 'pwsh' : 'sh';
    }
    stage.instructions.push(ins);
  }
  return { stages };
}

// ---------------------------------------------------------------- GitHub workflow

export function parseWorkflow(text) {
  const root = parseYaml(text);
  if (!root || root.t !== 'map') return null;
  const wfShell = scalarOf(yget(root, 'defaults', 'run', 'shell'));
  const steps = [];
  const jobs = [];
  for (const j of yentries(yget(root, 'jobs'))) {
    const job = j.value;
    if (!job || job.t !== 'map') continue;
    const combos = expandMatrix(toJS(yget(job, 'strategy', 'matrix')));
    const runsOn = toJS(yget(job, 'runs-on'));
    const jobShell = scalarOf(yget(job, 'defaults', 'run', 'shell'));
    const jobIf = scalarOf(yget(job, 'if'));
    const container = !!yget(job, 'container');

    // one slot per matrix combination: its values and the OS it runs on (null when unknown)
    let slots = (combos || [undefined]).map((combo) => ({ combo, os: runnerOs(runsOn, combo) }));
    slots = slots.filter((s) => evalCondition(jobIf, { matrix: s.combo, runnerOs: s.os }) !== false);
    const jobOs = uniq(slots.map((s) => s.os).filter(Boolean));
    jobs.push({ id: j.key, line: j.line, os: jobOs, unknown: slots.some((s) => !s.os) && !jobOs.length, uses: scalarOf(yget(job, 'uses')), container });

    yitems(yget(job, 'steps')).forEach((step, index) => {
      if (!step || step.t !== 'map') return;
      const runNode = yget(step, 'run');
      const ifText = scalarOf(yget(step, 'if'));
      const explicit = scalarOf(yget(step, 'shell')) || jobShell || wfShell || null;
      const live = slots.filter((s) => evalCondition(ifText, { matrix: s.combo, runnerOs: s.os }) !== false);
      let os = uniq(live.map((s) => s.os).filter(Boolean));
      if (container) os = live.length ? [LINUX] : [];
      const shellName = explicit ? (/^bash\b/.test(explicit) ? 'bash' : /^sh\b/.test(explicit) ? 'sh' : /pwsh|powershell/.test(explicit) ? 'pwsh' : /^cmd/.test(explicit) ? 'cmd' : 'unknown') : 'bash';
      steps.push({
        jobId: j.key,
        index,
        name: scalarOf(yget(step, 'name')),
        uses: scalarOf(yget(step, 'uses')),
        run: runNode && runNode.t === 'scalar' && typeof runNode.v === 'string' ? runNode.v : null,
        runLine: runNode ? (runNode.block ? runNode.bodyLine : runNode.line) : step.line,
        literal: !!(runNode && runNode.block && runNode.literal),
        explicitShell: explicit,
        shellName,
        if: ifText,
        workdir: scalarOf(yget(step, 'working-directory')) || '',
        os,
        osUnknown: !os.length && live.some((s) => !s.os),
        line: step.line,
      });
    });
  }
  return { root, jobs, steps, wfShell };
}

function uniq(a) {
  return [...new Set(a)];
}

function scalarOf(node) {
  return node && node.t === 'scalar' && node.v != null ? String(node.v) : null;
}

export { MAKEFILE, DOCKERFILE, WORKFLOW, maskSh };
