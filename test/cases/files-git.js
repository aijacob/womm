import { pkg, workflow } from '../helpers.js';

const SH = '#!/bin/sh\necho hi\n';

export default [
  {
    rule: 'files/reserved-name',
    bad: [
      { name: 'file named aux.js', files: { 'src/aux.js': 'x' } },
      { name: 'folder named CON', files: { 'docs/CON/readme.md': 'x' } },
      { name: 'nul with two extensions', files: { 'NUL.tar.gz': 'x' } },
      { name: 'com1 and lpt9', files: { 'com1': 'x', 'drivers/LPT9.txt': 'x' }, n: 2 },
    ],
    good: [{ name: 'names that only start like one', files: { 'src/auxiliary.js': 'x', 'console.js': 'x', 'lpt10.txt': 'x', 'com.js': 'x', 'null.js': 'x', 'conf/prn-utils.js': 'x' } }],
  },
  {
    rule: 'files/illegal-chars',
    bad: [
      { name: 'colons from a timestamp', files: { 'logs/2026-01-01T12:00:00.log': '' } },
      { name: 'question mark', files: { 'what?.md': '' } },
      { name: 'backslash in a name', files: { 'a\\b.txt': '' } },
    ],
    good: [{ name: 'spaces, brackets and apostrophes are fine', files: { 'a b.txt': '', 'weird[1].txt': '', "it's.txt": '', 'ok-file_1.txt': '', '(copy).txt': '' } }],
  },
  {
    rule: 'files/trailing-dot-space',
    bad: [
      { name: 'folder ending with a dot', files: { 'notes./a.txt': '' } },
      { name: 'file ending with a space', files: { 'file.txt ': '' } },
    ],
    good: [{ name: 'dotfiles and inner dots', files: { '.gitignore': '', 'a.b.c': '', 'v1.0/readme': '' } }],
  },
  {
    rule: 'files/case-collision',
    bad: [
      { name: 'two files', files: { 'README.md': '', 'readme.md': '' } },
      { name: 'two folders', files: { 'src/Utils/a.js': '', 'src/utils/b.js': '' } },
    ],
    good: [{ name: 'same name in different folders', files: { 'a/README.md': '', 'b/readme.md': '' } }],
  },
  {
    rule: 'files/unicode-collision',
    bad: [{ name: 'composed and decomposed e-acute', files: { 'caf\u00e9.txt': '', 'cafe\u0301.txt': '' } }],
    good: [{ name: 'different names', files: { 'caf\u00e9.txt': '', 'cafe.txt': '' } }],
  },
  {
    rule: 'files/long-path',
    bad: [{ name: '210 characters', files: { ['a/'.repeat(100) + 'file-name.js']: '' } }],
    good: [{ name: '150 characters', files: { ['a/'.repeat(70) + 'file-name.js']: '' } }],
  },
  {
    rule: 'files/symlink',
    bad: [{ name: 'a link', files: { latest: { symlink: true, text: '' }, 'v1/readme.md': '' } }],
    good: [{ name: 'no links', files: { 'v1/readme.md': '' } }],
  },
  {
    rule: 'files/committed-binaries',
    bad: [
      { name: 'node_modules with a native build', files: { 'node_modules/@esbuild/linux-x64/bin/esbuild': 'x', 'index.js': '' } },
      { name: 'a .node file in node_modules', files: { 'node_modules/bcrypt/lib/binding/bcrypt_lib.node': 'x' } },
      { name: 'a virtualenv', files: { 'venv/pyvenv.cfg': 'home = /usr/bin\n', 'app.py': '' } },
    ],
    good: [{ name: 'plain project', files: { 'src/a.js': '', 'node_modules/.gitkeep': '' } }],
  },
  {
    rule: 'files/os-junk',
    bad: [{ name: 'Finder and Explorer leftovers', files: { '.DS_Store': 'x', 'img/Thumbs.db': 'x' } }],
    good: [{ name: 'none', files: { 'src/a.js': '' } }],
  },

  {
    rule: 'git/crlf-script',
    bad: [
      { name: 'shell script with CRLF', files: { 'run.sh': '#!/bin/bash\r\necho hi\r\n' }, line: 1 },
      { name: 'python script with a #! line and CRLF', files: { 'tool.py': '#!/usr/bin/env python3\r\nprint(1)\r\n' } },
      { name: 'CRLF in a .sh without a #! line', files: { 'env.sh': 'export A=1\r\nexport B=2\r\n' } },
    ],
    good: [
      { name: 'LF script', files: { 'run.sh': '#!/bin/bash\necho hi\n' } },
      { name: 'CRLF in files that are not scripts', files: { 'notes.txt': 'a\r\nb\r\n', 'lib.py': 'import os\r\n', 'build.bat': '@echo off\r\n' } },
    ],
  },
  {
    rule: 'git/eol-unpinned',
    bad: [
      { name: 'no .gitattributes', files: { 'run.sh': SH }, severity: 'info' },
      { name: 'a warning once Docker is involved', files: { 'docker/entrypoint.sh': SH, Dockerfile: 'FROM node:22\nCOPY docker/entrypoint.sh /e.sh\n' }, severity: 'warn' },
      { name: '.gitattributes that says nothing about text', files: { '.gitattributes': '*.png binary\n', 'run.sh': SH } },
      { name: 'text=auto alone still follows core.autocrlf', files: { '.gitattributes': '* text=auto\n', 'docker/entrypoint.sh': SH } },
    ],
    good: [
      { name: 'eol=lf for everything', files: { '.gitattributes': '* text=auto eol=lf\n', 'run.sh': SH } },
      { name: 'eol=lf for shell scripts', files: { '.gitattributes': '*.sh text eol=lf\n', 'run.sh': SH } },
      { name: 'no scripts at all', files: { 'src/a.js': 'x' } },
    ],
  },
  {
    rule: 'git/batch-lf',
    bad: [{ name: 'labels with LF endings', files: { 'build.bat': '@echo off\ngoto end\n:end\necho done\n' } }],
    good: [
      { name: 'CRLF endings', files: { 'build.bat': '@echo off\r\ngoto end\r\n:end\r\necho done\r\n' } },
      { name: 'LF but no labels', files: { 'simple.cmd': 'echo hi\nnode x.js\n' } },
    ],
  },
  {
    rule: 'git/exec-bit',
    bad: [
      { name: 'npm script runs ./script.sh stored as 644', files: { 'package.json': pkg({ scripts: { build: './scripts/build.sh' } }), 'scripts/build.sh': SH } },
      { name: 'workflow runs ./gradlew stored as 644', files: { '.github/workflows/ci.yml': workflow('runs-on: ubuntu-latest', '      - run: ./gradlew build'), gradlew: SH } },
      { name: 'Makefile runs ./configure.sh', files: { Makefile: 'all:\n\t./configure.sh --prefix=/usr\n', 'configure.sh': SH } },
      { name: 'husky 8 hook', files: { '.husky/pre-commit': '#!/usr/bin/env sh\n. "$(dirname -- "$0")/_/husky.sh"\nnpx lint-staged\n' } },
      { name: 'Dockerfile ENTRYPOINT', files: { Dockerfile: 'FROM node:22\nCOPY docker/entrypoint.sh /entrypoint.sh\nENTRYPOINT ["/entrypoint.sh"]\n', 'docker/entrypoint.sh': SH } },
    ],
    good: [
      { name: 'stored as 755', files: { 'package.json': pkg({ scripts: { build: './scripts/build.sh' } }), 'scripts/build.sh': { text: SH, mode: '100755' } } },
      { name: 'run through sh', files: { 'package.json': pkg({ scripts: { build: 'sh ./scripts/build.sh' } }), 'scripts/build.sh': SH } },
      { name: 'Dockerfile that runs chmod', files: { Dockerfile: 'FROM node:22\nCOPY entrypoint.sh /entrypoint.sh\nRUN chmod +x /entrypoint.sh\nENTRYPOINT ["/entrypoint.sh"]\n', 'entrypoint.sh': SH } },
      { name: 'husky 9 hook (sourced, needs no bit)', files: { '.husky/pre-commit': 'npx lint-staged\n' } },
      { name: 'the step sets the bit first', files: { '.github/workflows/ci.yml': workflow('runs-on: ubuntu-latest', '      - run: |\n          chmod +x ./tools/commit.sh\n          ./tools/commit.sh\n'), 'tools/commit.sh': SH } },
    ],
  },
];
