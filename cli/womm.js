#!/usr/bin/env node
import { main } from '../src/node/cli.js';

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (err) => {
    process.stderr.write(`womm hit a problem it did not expect:\n${err && err.stack ? err.stack : err}\n`);
    process.stderr.write('Please report it: https://github.com/aijacob/womm/issues\n');
    process.exitCode = 2;
  },
);
