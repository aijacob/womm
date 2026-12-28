// Builds docs/index.html: the engine, the page script, the styles, the typefaces and the sample
// project in one file that needs nothing from any other site. The page's security policy is
// written here too, with the exact hashes of the one script and the one style sheet.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { MODULES, RULES } from '../src/core/rules/index.js';
import { VERSION } from '../src/core/engine.js';
import { refLabels } from '../src/core/format.js';
import { OS_LABEL } from '../src/core/meta.js';
import { plural } from '../src/core/util.js';

const FONTS = [
  { family: 'Big Shoulders', file: 'big-shoulders-latin-wght-normal.woff2', weight: '100 900' },
  { family: 'IBM Plex Sans', file: 'ibm-plex-sans-latin-400-normal.woff2', weight: '400' },
  { family: 'IBM Plex Sans', file: 'ibm-plex-sans-latin-600-normal.woff2', weight: '600' },
  { family: 'IBM Plex Mono', file: 'ibm-plex-mono-latin-400-normal.woff2', weight: '400' },
];

/** The demo project, as the page will see it. It is committed with mode 644 on purpose. */
export function readSample(root) {
  const base = path.join(root, 'examples', 'broken-app');
  const files = [];
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(base, rel), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const child = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(child);
      else {
        const buf = fs.readFileSync(path.join(base, child));
        const binary = buf.includes(0);
        files.push({ path: child, size: buf.length, mode: '100644', text: binary ? null : buf.toString('utf8') });
      }
    }
  };
  walk('');
  return { files };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rich = (s) => esc(s).replace(/`([^`\n]+)`/g, '<code>$1</code>');
const LEVEL = { error: 'reported as an error', warn: 'reported as a risk', info: 'reported as a note' };

/** Every check as plain HTML, so search engines and people without scripts can read it. */
export function catalogueHtml() {
  const fix = (text) => {
    const [first, ...rest] = String(text).split('\n');
    const line = /^[A-Z][a-z']+[ ,:]/.test(first) ? rich(first) : `<code>${esc(first)}</code>`;
    return `<p class="fix"><b>Fix</b>${line}</p>${rest.length ? `<div class="fix"><pre>${esc(rest.join('\n'))}</pre></div>` : ''}`;
  };
  return MODULES.map((m) => {
    const rules = RULES.filter((r) => r.group === m.name);
    const items = rules.map((r) => {
      const labels = refLabels(r.refs);
      return [
        `<details class="rule" id="rule/${r.id}"><summary><span class="t">${esc(r.title)}</span><span class="on">${r.breaks.length ? r.breaks.map((o) => OS_LABEL[o]).join(', ') : 'whole project'}</span></summary>`,
        `<div class="body"><p class="id">${r.id}, ${LEVEL[r.severity]}</p><p>${rich(r.summary)}</p>${fix(r.fix)}`,
        r.symptoms.length ? `<p class="small">What the other machine prints:</p><ul>${r.symptoms.slice(0, 5).map((s) => `<li>${esc(s)}</li>`).join('')}</ul>` : '',
        `<p class="small">Sources: ${r.refs.map((u, i) => `<a href="${esc(u)}" rel="noopener">${esc(labels[i])}</a>`).join(', ')}</p></div></details>`,
      ].join('');
    });
    return `<details class="group"><summary><span>${esc(m.title)}</span><small>${plural(rules.length, 'check')}</small></summary>\n${items.join('\n')}\n</details>`;
  }).join('\n');
}

const structuredData = () =>
  JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'womm',
    alternateName: 'works on my machine',
    description: 'A free, open source cross-platform checker. It reads a project and lists what will break on Windows, macOS or Linux, with the file, the line, the reason and the fix.',
    url: 'https://aijacob.github.io/womm/',
    image: 'https://aijacob.github.io/womm/assets/social.png',
    applicationCategory: 'DeveloperApplication',
    operatingSystem: 'Windows, macOS, Linux',
    softwareVersion: VERSION,
    softwareRequirements: 'Node.js 20 or newer for the command line. The web page needs only a browser.',
    license: 'https://www.apache.org/licenses/LICENSE-2.0',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    author: { '@type': 'Person', name: 'Athul Iyju Jacob', url: 'https://athuliyjujacob.com' },
    sameAs: ['https://github.com/aijacob/womm', 'https://www.npmjs.com/package/works-on-mine'],
  }).replace(/</g, '\\u003c');

const sha256 = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('base64');

export async function buildWebPage(root) {
  const esbuild = await import('esbuild');
  const src = (rel) => fs.readFileSync(path.join(root, 'src', 'web', rel), 'utf8');

  const bundle = await esbuild.build({
    absWorkingDir: root,
    entryPoints: ['src/web/app.js'],
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: ['es2020'],
    minify: true,
    legalComments: 'none',
    charset: 'utf8',
    define: { __WOMM_SAMPLE__: JSON.stringify(readSample(root)) },
    logLevel: 'silent',
  });
  // the script sits inside a <script> element: nothing in it may look like the end of one
  const js = bundle.outputFiles[0].text
    .trim()
    .replace(/<\/(script)/gi, '<\\/$1')
    .replace(/<!--/g, '<\\!--');

  const faces = FONTS.map((f) => {
    const data = fs.readFileSync(path.join(root, 'src', 'web', 'fonts', f.file)).toString('base64');
    return `@font-face{font-family:"${f.family}";font-style:normal;font-weight:${f.weight};font-display:swap;src:url(data:font/woff2;base64,${data}) format("woff2")}`;
  }).join('\n');
  const cssSource = src('style.css').replace('/*FONTS*/', () => faces);
  const css = (await esbuild.transform(cssSource, { loader: 'css', minify: true, legalComments: 'none' })).code.trim();

  const csp = [
    "default-src 'none'",
    `script-src 'sha256-${sha256(js)}'`,
    `style-src 'sha256-${sha256(css)}'`,
    'font-src data:',
    'img-src data:',
    'connect-src https://api.github.com https://raw.githubusercontent.com',
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');

  let html = src('index.html');
  html = html.replace('<!--CSP-->', () => `<meta http-equiv="Content-Security-Policy" content="${csp}">`);
  html = html.replace('<!--JSONLD-->', () => `<script type="application/ld+json">${structuredData()}</script>`);
  html = html.replace('<!--CHECKS-INTRO-->', () => `${RULES.length} checks. Each one names what breaks, on which system, how to fix it and where the claim comes from. Search for the message you were sent.`);
  html = html.replace('<!--CATALOGUE-->', () => `\n${catalogueHtml()}\n`);
  html = html.replace('<!--VERSION-->', () => VERSION);
  html = html.replace('/*CSS*/', () => css);
  html = html.replace('/*JS*/', () => js);
  if (/\/\*(?:CSS|JS|FONTS)\*\/|<!--[A-Z-]+-->/.test(html.replace(js, '').replace(css, ''))) throw new Error('build-web: a placeholder was not filled in');
  return html;
}
