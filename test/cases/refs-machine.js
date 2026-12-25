import { pkg, workflow } from '../helpers.js';

export default [
  {
    rule: 'refs/import-case',
    bad: [
      { name: 'ESM import of a component', files: { 'src/app.js': "import React from 'react';\nimport Button from './components/button';\n", 'src/components/Button.jsx': 'export default 1;\n' }, line: 2, match: /"button" vs "Button\.jsx"/ },
      { name: 'require with a wrong folder case', files: { 'index.js': "const u = require('./Lib/utils');\n", 'lib/utils.js': 'module.exports = {};\n' } },
      { name: 'TypeScript import written with .js', files: { 'src/main.ts': "import { helper } from './Helper.js';\n", 'src/helper.ts': 'export const helper = 1;\n' } },
      { name: 'dynamic import', files: { 'src/a.mjs': "const m = await import('./Pages/home.mjs');\n", 'src/pages/home.mjs': 'export default 1;\n' } },
      { name: 'package.json main', files: { 'package.json': pkg({ main: './Lib/index.js' }), 'lib/index.js': '' } },
      { name: 'PHP include', files: { 'index.php': "<?php\nrequire_once __DIR__ . '/includes/Header.php';\n", 'includes/header.php': '<?php\n' }, line: 2 },
      { name: 'local action', files: { '.github/workflows/ci.yml': workflow('runs-on: ubuntu-latest', '      - uses: ./.github/actions/Setup'), '.github/actions/setup/action.yml': 'name: setup\nruns:\n  using: composite\n  steps: []\n' } },
      { name: 'index file in a folder', files: { 'src/a.js': "import x from './Widgets';\n", 'src/widgets/index.js': 'export default 1;\n' } },
    ],
    good: [
      { name: 'exact case', files: { 'src/app.js': "import Button from './components/Button';\n", 'src/components/Button.jsx': 'export default 1;\n' } },
      { name: 'a file that does not exist at all', files: { 'src/app.js': "import gen from './generated/schema';\n" } },
      { name: 'packages and aliases', files: { 'src/app.js': "import a from 'React';\nimport b from '@/Components/x';\nimport c from '~/Thing';\n", 'src/components/x.js': '' } },
      { name: 'both spellings exist', files: { 'src/app.js': "import a from './button';\n", 'src/button.js': '', 'src/Button.jsx': '' } },
      { name: 'an import in a comment', files: { 'src/app.js': "// import a from './Button';\nexport {};\n", 'src/button.js': '' } },
      { name: 'TypeScript import of ./x.js that is x.ts', files: { 'src/main.ts': "import { h } from './helper.js';\n", 'src/helper.ts': 'export const h = 1;\n' } },
    ],
  },
  {
    rule: 'refs/asset-case',
    bad: [
      { name: 'README image', files: { 'README.md': '# Demo\n\n![logo](docs/Logo.png)\n', 'docs/logo.png': 'x' }, line: 3 },
      { name: 'HTML image', files: { 'index.html': '<html><body>\n<img src="img/Hero.JPG" alt="">\n</body></html>\n', 'img/hero.jpg': 'x' }, line: 2 },
      { name: 'CSS url()', files: { 'css/site.css': '.hero { background: url("../img/BG.png"); }\n', 'img/bg.png': 'x' } },
      { name: 'Sass partial', files: { 'scss/main.scss': "@use 'Variables';\n", 'scss/_variables.scss': '$a: 1;\n' } },
      { name: 'Dockerfile COPY', files: { Dockerfile: 'FROM node:22\nCOPY Package.json ./\n', 'package.json': pkg({}) }, line: 2 },
      { name: 'markdown link to a folder', files: { 'README.md': 'See the [docs](Docs/).\n', 'docs/index.md': '' } },
      { name: 'HTML img tag inside markdown', files: { 'README.md': '<img src="assets/Banner.svg" width="600">\n', 'assets/banner.svg': '<svg/>' } },
    ],
    good: [
      { name: 'exact case', files: { 'README.md': '![logo](docs/logo.png)\n[guide](docs/Guide.md#install)\n', 'docs/logo.png': 'x', 'docs/Guide.md': '' } },
      { name: 'web links, anchors and mail', files: { 'README.md': '[a](https://example.com/Docs/Logo.png) [b](#Install) [c](mailto:A@b.c)\n', 'docs/logo.png': 'x' } },
      { name: 'paths inside code blocks', files: { 'README.md': '```\n![x](docs/Logo.png)\n```\nand `![x](docs/Logo.png)`\n', 'docs/logo.png': 'x' } },
      { name: 'a file that is not in the repo', files: { 'index.html': '<script src="dist/App.js"></script>\n' } },
      { name: 'templated paths', files: { 'index.html': '<img src="{{ asset(\'Img/x.png\') }}">\n<img src="<%= path %>/Logo.png">\n', 'img/x.png': 'x' } },
    ],
  },

  {
    rule: 'machine/home-path',
    bad: [
      { name: 'macOS home in a config file', files: { 'config.json': '{\n  "dataDir": "/Users/priya/projects/shop/data"\n}\n' }, line: 2, match: /priya/ },
      { name: 'Linux home in Python', files: { 'train.py': 'DATA = "/home/sam/datasets/train.csv"\n' } },
      { name: 'Windows home in Python', files: { 'settings.py': 'LOG = r"C:\\Users\\Priya\\Desktop\\app.log"\n' }, match: /Priya/ },
      { name: 'WSL path', files: { 'run.sh': '#!/bin/bash\ncd /mnt/c/Users/priya/code/app\n' } },
      { name: 'your own user name, even in a test file', files: { 'test/fixture.test.js': "const f = '/Users/athul/work/app/fixtures/a.json';\n" }, info: { identities: ['athul'] }, severity: 'error' },
      { name: 'go.mod replace', files: { 'go.mod': 'module demo\n\nreplace example.com/lib => /Users/dana/go/src/lib\n' } },
    ],
    good: [
      { name: 'placeholders', files: { 'config.json': '{"a": "/Users/you/project/x", "b": "/home/user/app/y", "c": "/Users/username/z/q", "d": "C:\\\\Users\\\\<name>\\\\x"}\n' } },
      { name: 'CI and container users', files: { 'ci.sh': '#!/bin/sh\ncd /home/runner/work/app\nls /home/node/app/dist\nls /home/ubuntu/app/x\n' } },
      { name: 'web addresses', files: { 'links.js': "const u = 'https://example.com/home/priya/photos/1';\n" } },
      { name: 'tilde and variables', files: { 'run.sh': '#!/bin/sh\ncd ~/projects/app\ncd "$HOME/projects/app"\n' } },
      { name: 'someone else in a test fixture or the docs', files: { 'test/paths.test.js': "expect(norm('/Users/priya/a/b')).toBe('a/b');\n", 'README.md': 'Clone into /Users/priya/code/app\n' } },
      { name: 'comments', files: { 'a.js': '// e.g. /Users/priya/projects/app/x\nexport {};\n' } },
      { name: 'a pattern that describes home folders', files: { 'scrub.js': "const re = /\\/Users\\/[^/]+\\/.*/;\nconst s = '/home/*/projects/x';\n" } },
    ],
  },
  {
    rule: 'machine/absolute-path',
    bad: [
      { name: 'D: drive in a notebook-style script', files: { 'analysis.py': 'import pandas as pd\ndf = pd.read_csv("D:/work/sales/2024.csv")\n' }, line: 2 },
      { name: 'external disk on a Mac', files: { 'render.json': '{"assets": "/Volumes/Samsung T7/footage/day1"}\n' }, match: /Samsung T7/ },
      { name: 'C: drive data folder in config', files: { 'app.config.json': '{"db": "C:\\\\data\\\\shop\\\\main.sqlite"}\n' } },
    ],
    good: [
      { name: 'system locations and placeholders', files: { 'paths.py': 'A = "C:\\\\Windows\\\\System32\\\\cmd.exe"\nB = "C:/Program Files/Git/bin/git.exe"\nC = "D:\\\\path\\\\to\\\\file.txt"\n' } },
      { name: 'a drive root alone', files: { 'x.py': 'ROOT = "D:\\\\"\nE = "E:/"\n' } },
      { name: 'the startup disk', files: { 'x.json': '{"a": "/Volumes/Macintosh HD/Applications/x"}\n' } },
      { name: 'URLs and times', files: { 'x.js': "const a = 'http://x.test/a/b'; const t = 'T:12/30'; const k = 'key: value/x';\n" } },
    ],
  },
];
