// Docker behaves the same inside the container. The differences are at the edge: Docker
// Desktop on macOS and Windows runs containers in a VM, Docker Engine on Linux does not.

import { defineRule, WINDOWS, MACOS, LINUX } from '../meta.js';
import { lineIndex, isTestPath } from '../util.js';
import { JS_EXT, PY_EXT } from '../model.js';

export const rules = [
  defineRule({
    id: 'docker/host-docker-internal',
    title: 'host.docker.internal is used without a Linux fallback',
    breaks: [LINUX],
    severity: 'warn',
    summary: 'Docker Desktop (macOS, Windows) creates the name host.docker.internal for you. Docker Engine on Linux, which is what servers and CI use, does not: the name fails to resolve unless the container is started with an extra host entry.',
    symptoms: ['getaddrinfo ENOTFOUND host.docker.internal', 'Could not resolve host: host.docker.internal', 'Temporary failure in name resolution', 'Name or service not known', 'could not translate host name "host.docker.internal" to address'],
    fix: 'Add this to the service in your compose file. It works on every OS:\nextra_hosts:\n  - "host.docker.internal:host-gateway"',
    refs: ['https://docs.docker.com/reference/cli/docker/container/run/#add-host', 'https://docs.docker.com/desktop/features/networking/#i-want-to-connect-from-a-container-to-a-service-on-the-host'],
  }),
  defineRule({
    id: 'docker/host-network',
    title: 'Container uses host networking',
    breaks: [MACOS, WINDOWS],
    severity: 'warn',
    summary: 'network_mode: host shares the network of the Linux host. On Docker Desktop the "host" is a hidden VM, so the ports are not on your Mac or PC unless host networking is switched on in the settings (Docker Desktop 4.34 or later, off by default).',
    symptoms: ['localhost refused to connect', 'ERR_CONNECTION_REFUSED', 'Failed to connect to localhost port', 'connect ECONNREFUSED 127.0.0.1'],
    fix: 'Publish the ports instead (`ports: ["3000:3000"]`), or document that Docker Desktop users must enable host networking.',
    refs: ['https://docs.docker.com/engine/network/drivers/host/#docker-desktop'],
  }),
];

const COMPOSE = /(^|\/)(?:docker-)?compose[^/]*\.ya?ml$/i;
const HOSTY = /\.(ya?ml|json|jsonc|toml|ini|cfg|conf|env|properties|sh|bash)$|(^|\/)(\.env[^/]*|[^/]*Dockerfile[^/]*|Makefile|devcontainer\.json)$/i;

export async function run(ctx) {
  const { repo } = ctx;
  const composeFiles = repo.sources((p) => COMPOSE.test(p));

  // ---- host.docker.internal
  let hasGateway = false;
  const gatewayFiles = repo.sources((p) => COMPOSE.test(p) || /(^|\/)devcontainer\.json$/.test(p) || /\.(sh|bash)$/.test(p) || /(^|\/)Makefile$/.test(p));
  for (const f of gatewayFiles) {
    const t = await repo.text(f.path);
    if (t && /host-gateway/.test(t)) {
      hasGateway = true;
      break;
    }
  }
  if (!hasGateway) {
    const uses = [];
    for (const f of repo.sources((p, x) => x.size < 400_000 && !isTestPath(p) && (HOSTY.test(p) || JS_EXT.test(p) || PY_EXT.test(p)))) {
      const t = await repo.text(f.path);
      if (!t) continue;
      const at = t.indexOf('host.docker.internal');
      if (at === -1) continue;
      // a line that is only a comment does not count
      const idx = lineIndex(t);
      const line = idx.pos(at).line;
      if (/^\s*(#|\/\/|\*|;)/.test(idx.lineText(line))) continue;
      uses.push({ file: f.path, line });
      if (uses.length >= 6) break;
    }
    if (uses.length) {
      // only meaningful when the project is actually run in containers
      const dockerised = composeFiles.length > 0 || repo.files.some((f) => /(^|\/)([^/]*Dockerfile[^/]*|devcontainer\.json)$/.test(f.path));
      if (dockerised) {
        ctx.report({
          rule: 'docker/host-docker-internal',
          file: uses[0].file,
          line: uses[0].line,
          message: `host.docker.internal is used${uses.length > 1 ? ` in ${uses.length} files` : ''}, and nothing adds it as an extra host. It resolves on Docker Desktop but not on Docker Engine for Linux.`,
          related: uses.slice(1).map((u) => `${u.file}:${u.line}`),
        });
      }
    }
  }

  // ---- host networking
  for (const f of composeFiles) {
    const t = await repo.text(f.path);
    if (!t) continue;
    const m = /^[^\S\r\n]*network_mode\s*:\s*["']?host["']?\s*(?:#.*)?$/m.exec(t);
    if (!m) continue;
    const line = lineIndex(t).pos(m.index + m[0].indexOf('network_mode')).line;
    ctx.report({
      rule: 'docker/host-network',
      file: f.path,
      line,
      message: '`network_mode: host` only puts the ports on your machine when Docker runs natively on Linux. On Docker Desktop for macOS and Windows it needs a setting that is off by default.',
      snippet: m[0].trim(),
    });
  }
}
