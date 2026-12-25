import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, execSync } from 'node:child_process';

const here = path.dirname(new URL(import.meta.url).pathname);
const cacheDir = path.join(process.env.HOME, '.cache', 'broken-app');

spawnSync('npm', ['run', 'lint'], { stdio: 'inherit' });
execSync("git commit -m 'build output'");

const config = await import(path.resolve(here, 'config', 'build.config.js'));
fs.mkdirSync(cacheDir, { recursive: true });
fs.writeFileSync(`dist/build-${new Date().toISOString()}.json`, JSON.stringify(config));
