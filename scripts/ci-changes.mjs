#!/usr/bin/env node
// Decides which CI tiers a pull request needs, from the files it changes.
// Used by the `changes` job in .github/workflows/ci.yml; prints one
// `name=true|false` line per area and appends them to $GITHUB_OUTPUT when set.
//
//   node scripts/ci-changes.mjs <base-ref> [head-ref]   diff base...head
//   node scripts/ci-changes.mjs --all                    every area true
//
// Areas:
//   code     anything lint, type-check, unit tests or the build can see
//   stories  anything the Storybook browser tests render
//   site     anything the docs site or the user guide is built from

import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

const AREAS = {
  code: [
    /^src\//,
    /^scripts\//,
    /^\.storybook\//,
    /^\.github\/workflows\//,
    /^package(-lock)?\.json$/,
    /^manifest\.json$/,
    /^[^/]*\.config\.(js|ts|mjs)$/,
    /^tsconfig[^/]*\.json$/,
    /^knip[^/]*\.json$/,
    /^vitest\.shims\.d\.ts$/,
  ],
  stories: [
    /^src\/.*\.(ts|tsx|css)$/,
    /^\.storybook\//,
    /^package(-lock)?\.json$/,
    /^vitest\.config\.ts$/,
  ],
  site: [
    /^docs\//,
    /^[^/]*\.md$/,
    /^\.storybook\//,
    /^src\/guide\//,
    /^typedoc\.json$/,
    /^vite\.guide\.config\.ts$/,
    /^package(-lock)?\.json$/,
  ],
};

export function classify(files) {
  return Object.fromEntries(
    Object.entries(AREAS).map(([area, patterns]) => [
      area,
      files.some((f) => patterns.some((p) => p.test(f))),
    ]),
  );
}

function changedFiles(base, head = 'HEAD') {
  const out = execFileSync('git', ['diff', '--name-only', `${base}...${head}`], {
    encoding: 'utf8',
  });
  return out.split('\n').filter(Boolean);
}

function main(argv) {
  const [first, second] = argv;
  let result;
  if (!first || first === '--all') {
    result = Object.fromEntries(Object.keys(AREAS).map((a) => [a, true]));
  } else {
    result = classify(changedFiles(first, second));
  }
  const lines = Object.entries(result).map(([k, v]) => `${k}=${v}`);
  console.log(lines.join('\n'));
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, lines.join('\n') + '\n');
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2));
}
