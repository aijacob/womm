// GitHub Actions. A matrix over three operating systems does not mean the steps are written
// for three operating systems: on Windows runners the default shell is PowerShell, not bash.

import { defineRule, WINDOWS, MACOS, LINUX, OS_LABEL, SH_PLATFORM_GUARD } from '../meta.js';
import { truncate } from '../util.js';
import { collectContexts } from '../contexts.js';
import { allCommands, maskSh } from '../lex-sh.js';

const WF_DOCS = 'https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idstepsshell';

export const rules = [
  defineRule({
    id: 'ci/windows-default-shell',
    title: 'Workflow step uses bash syntax on a Windows runner',
    breaks: [WINDOWS],
    summary: 'A `run:` step without `shell:` runs in bash on Linux and macOS runners and in PowerShell on Windows runners. export, VAR=value, [ ... ], a trailing backslash, `rm -rf` and $GITHUB_OUTPUT all fail or misbehave in PowerShell.',
    symptoms: [
      "The term 'export' is not recognized as a name of a cmdlet",
      'is not recognized as a name of a cmdlet, function, script file, or executable program',
      "A parameter cannot be found that matches parameter name 'rf'",
      "A parameter cannot be found that matches parameter name 'la'",
      "Missing '(' after 'if' in if statement",
      "The '<' operator is reserved for future use",
      "Cannot bind argument to parameter 'FilePath' because it is null",
      'ParserError:',
      "Missing expression after unary operator '-'",
      "Could not find a part of the path 'D:\\dev\\null'", // womm-ignore machine/absolute-path
    ],
    fix: 'Add `shell: bash` to the step, or set it once for the whole workflow:\ndefaults:\n  run:\n    shell: bash',
    refs: [WF_DOCS, 'https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#defaultsrunshell'],
  }),
  defineRule({
    id: 'ci/os-specific-step',
    title: 'Workflow step runs a package manager from another OS',
    breaks: [WINDOWS, MACOS, LINUX],
    summary: 'apt-get only exists on Debian and Ubuntu runners, brew on macOS runners, choco and winget on Windows runners. In a matrix job the step fails on the others unless it has an `if:`.',
    symptoms: ['sudo: apt-get: command not found', 'apt-get: command not found', "The term 'sudo' is not recognized", "The term 'apt-get' is not recognized", 'brew: command not found', "The term 'brew' is not recognized", 'choco: command not found', 'xcodebuild: command not found'],
    fix: "Guard the step: `if: runner.os == 'Linux'` (or 'macOS', 'Windows').",
    refs: ['https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#runner-context'],
  }),
  defineRule({
    id: 'ci/untested-os',
    title: 'CI never runs on an operating system this project breaks on',
    breaks: [],
    severity: 'info',
    summary: 'The findings above break an operating system that no workflow runs on, so nothing catches them before a user does.',
    fix: 'Add the OS to the test matrix:\nstrategy:\n  matrix:\n    os: [ubuntu-latest, windows-latest, macos-latest]\nruns-on: ${{ matrix.os }}',
    refs: ['https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/run-job-variations'],
  }),
];

const PM = {
  'apt-get': { only: LINUX, name: 'apt-get' },
  apt: { only: LINUX, name: 'apt' },
  dpkg: { only: LINUX, name: 'dpkg' },
  yum: { only: LINUX, name: 'yum' },
  dnf: { only: LINUX, name: 'dnf' },
  apk: { only: LINUX, name: 'apk' },
  snap: { only: LINUX, name: 'snap' },
  choco: { only: WINDOWS, name: 'choco' },
  winget: { only: WINDOWS, name: 'winget' },
  scoop: { only: WINDOWS, name: 'scoop' },
  xcodebuild: { only: MACOS, name: 'xcodebuild' },
  xcrun: { only: MACOS, name: 'xcrun' },
  codesign: { only: MACOS, name: 'codesign' },
  hdiutil: { only: MACOS, name: 'hdiutil' },
};

export async function run(ctx) {
  const { repo } = ctx;
  const ctxs = await collectContexts(repo);

  for (const c of ctxs.workflow) {
    const step = c.meta;
    if (c.dialect === 'unknown') continue;
    const label = step.name ? `Step "${truncate(step.name, 50)}"` : `A step in job "${step.jobId}"`;

    // ---- bash syntax in a step that PowerShell will run
    if (!step.explicitShell && c.runsOn.includes(WINDOWS) && !step.osUnknown) {
      const code = maskSh(c.code).code;
      const reasons = [];
      let firstOffset = null;
      let fails = false; // false while the only problem is a variable that prints as empty
      const add = (offset, text, soft = false) => {
        if (reasons.includes(text)) return;
        reasons.push(text);
        if (!soft) fails = true;
        if (firstOffset == null || offset < firstOffset) firstOffset = offset;
      };
      // a step written in PowerShell on purpose is fine
      const looksPwsh = /\$env:|\bWrite-(?:Host|Output)\b|\bGet-(?:ChildItem|Content|Item)\b|\bSet-(?:Location|Content)\b|\bNew-Item\b|\bRemove-Item\b|\bInvoke-(?:WebRequest|Expression)\b|\| *Out-File\b|\$LASTEXITCODE\b|\bJoin-Path\b|-ErrorAction\b/i.test(code);
      if (!looksPwsh) {
        let commands = [];
        try {
          commands = allCommands(code);
        } catch {
          commands = [];
        }
        for (const { name, args, cmd, assigns, word } of commands) {
          const at = cmd.start;
          if (name === 'export' && !word.sq && !word.dq) add(at, '`export` is not a PowerShell command');
          else if (assigns.length && name) add(at, `\`${truncate(assigns[0].text, 24)} command\` is bash syntax; PowerShell looks for a program with that name`);
          else if ((name === '[' || name === '[[' || name === 'test') && !word.sq && !word.dq) add(at, '`[ ... ]` tests are bash syntax');
          else if (name === 'set' && args.some((a) => /^[-+][a-zA-Z]+$/.test(a.text))) add(at, '`set -e` is bash; in PowerShell `set` is Set-Variable and rejects the option');
          else if (name === 'source' && !word.sq && !word.dq) add(at, '`source` is not a PowerShell command');
          else if ((name === 'rm' || name === 'cp' || name === 'mv' || name === 'ls') && word.text === name) {
            const cluster = args.find((a) => !a.sq && !a.dq && /^-[a-zA-Z]{2,}$/.test(a.text));
            if (cluster) add(at, `\`${name} ${cluster.text}\` fails: in PowerShell \`${name}\` is an alias for ${{ rm: 'Remove-Item', cp: 'Copy-Item', mv: 'Move-Item', ls: 'Get-ChildItem' }[name]}, which has no "${cluster.text}" parameter`);
          }
        }
        let m;
        if ((m = /\\[ \t]*\r?\n[ \t]*\S/.exec(code))) add(m.index, 'a trailing `\\` does not continue a line in PowerShell (it uses a backtick)');
        if ((m = />>?\s*"?\$\{?((?:GITHUB|RUNNER)_[A-Z_]+)\}?/.exec(code))) add(m.index, `\`>> $${m[1]}\` fails: the variable is empty in PowerShell, where it is written \`$env:${m[1]}\``);
        else if ((m = /(?:^|[^\w$`])\$\{?((?:GITHUB|RUNNER)_[A-Z_]+)\}?/.exec(code))) add(m.index, `\`$${m[1]}\` is empty in PowerShell, where environment variables are written \`$env:${m[1]}\``, true);
        if ((m = /(?:^|\n)[ \t]*(?:if|elif|while|until)\s+[^\n]*;\s*(?:then|do)\b|(?:^|\n)[ \t]*(?:then|fi|done|esac)[ \t]*(?:\n|$)|(?:^|\n)[ \t]*for\s+\w+\s+in\s[^\n]*;\s*do\b/.exec(code))) add(m.index, '`if ...; then` and `for ...; do` are bash syntax');
        if ((m = /<<-?\s*['"]?\w+/.exec(code))) add(m.index, 'a here-document (`<<EOF`) is not PowerShell syntax');
        if ((m = /\/dev\/null/.exec(code))) add(m.index, '`/dev/null` does not exist on Windows');
      }
      if (reasons.length) {
        ctx.report({
          rule: 'ci/windows-default-shell',
          file: c.file,
          line: c.lineOf(firstOffset ?? 0),
          severity: fails ? 'error' : 'warn',
          message: `${label} runs on a Windows runner without \`shell:\`, so PowerShell runs it: ${reasons.slice(0, 3).join('; ')}${reasons.length > 3 ? `; and ${reasons.length - 3} more` : ''}.`,
          snippet: truncate(lineAt(code, firstOffset ?? 0), 140),
          fix: 'shell: bash',
        });
      }
    }

    // ---- package managers of another OS
    if (c.dialect !== 'pwsh' && c.dialect !== 'cmd' && !step.osUnknown && c.runsOn.length) {
      const code = maskSh(c.code).code;
      if (SH_PLATFORM_GUARD.test(code.replace(/\bbrew\b|--version/g, ''))) continue;
      let commands = [];
      try {
        commands = allCommands(code);
      } catch {
        commands = [];
      }
      const reported = new Set();
      for (const { name, cmd, word } of commands) {
        const pm = name === 'brew' ? { only: MACOS, name: 'brew', lenient: true } : Object.hasOwn(PM, name) ? PM[name] : null;
        if (!pm || word.sq || word.dq || reported.has(pm.name)) continue;
        // brew is also installable on Linux, so only call it out on Windows
        const wrong = c.runsOn.filter((os) => os !== pm.only && !(pm.lenient && os === LINUX));
        if (!wrong.length) continue;
        reported.add(pm.name);
        ctx.report({
          rule: 'ci/os-specific-step',
          file: c.file,
          line: c.lineOf(cmd.start),
          breaks: wrong,
          message: `${label} runs \`${pm.name}\`, which only exists on ${OS_LABEL[pm.only]} runners, but the job also runs on ${wrong.map((o) => OS_LABEL[o]).join(' and ')}.`,
          snippet: truncate(lineAt(code, cmd.start), 140),
          fix: `if: runner.os == '${OS_LABEL[pm.only]}'`,
        });
      }
    }
  }
}

/**
 * Operating systems that at least one workflow job runs on. Used by the engine to add the
 * ci/untested-os note. Returns null when there are no workflows, or when a job's runner
 * could not be worked out (then we cannot say what is untested).
 */
export async function testedOperatingSystems(repo) {
  const ctxs = await collectContexts(repo);
  if (!ctxs.workflows.length) return null;
  const tested = new Set();
  let anyRun = false;
  for (const wf of ctxs.workflows) {
    for (const job of wf.jobs) {
      if (job.uses) return null; // reusable workflow: the runner is decided elsewhere
      if (job.unknown && !job.os.length) return null;
      for (const os of job.os) tested.add(os);
    }
    if (wf.steps.some((s) => s.run != null)) anyRun = true;
  }
  if (!anyRun || !tested.size) return null;
  return [...tested];
}

function lineAt(code, offset) {
  const s = code.lastIndexOf('\n', offset - 1) + 1;
  let e = code.indexOf('\n', offset);
  if (e === -1) e = code.length;
  return code.slice(s, e).trim();
}
