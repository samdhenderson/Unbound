// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { classify } from './ci-changes.mjs';

describe('classify', () => {
  it('a docs-only change needs only the site', () => {
    expect(classify(['docs/testing.md', 'README.md'])).toEqual({
      code: false,
      stories: false,
      site: true,
    });
  });

  it('a component change needs code and stories', () => {
    expect(classify(['src/sidepanel/components/Button.tsx'])).toEqual({
      code: true,
      stories: true,
      site: false,
    });
  });

  it('a script change needs code only', () => {
    expect(classify(['scripts/check-rules.mjs'])).toEqual({
      code: true,
      stories: false,
      site: false,
    });
  });

  it('a guide change needs all three', () => {
    expect(classify(['src/guide/App.tsx'])).toEqual({ code: true, stories: true, site: true });
  });

  it('a dependency change needs all three', () => {
    expect(classify(['package-lock.json'])).toEqual({ code: true, stories: true, site: true });
  });

  it('root config files count as code', () => {
    expect(classify(['vite.config.ts']).code).toBe(true);
    expect(classify(['eslint.config.js']).code).toBe(true);
    expect(classify(['tsconfig.node.json']).code).toBe(true);
  });

  it('nothing changed needs nothing', () => {
    expect(classify([])).toEqual({ code: false, stories: false, site: false });
  });
});
