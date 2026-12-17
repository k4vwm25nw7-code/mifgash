/// <reference types="node" />
// Fails when UI source grows a raw hex colour, a second copy of the standard
// action button, a second section-heading element, a slash gender form, or
// a retired wording for an action that already has a label in src/lib/copy.ts.
// pr-checks runs this with `npm test`.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';

import { ACTION, RETIRED_ACTION_LABELS } from '../../src/lib/copy.ts';

const root = join(import.meta.dirname, '..', '..');
const src = join(root, 'src');

const HEX = /#(?:[0-9A-Fa-f]{8}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{3,4})\b/g;
// Email HTML is an exact copy of the edge function and cannot import the theme.
const HEX_ALLOW = new Set(['src/components/theme.ts', 'src/lib/contact.ts']);
const BUTTON_ALLOW = new Set(['src/components/Button.tsx']);
const HEADING_ALLOW = new Set(['src/components/Section.tsx']);

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...walk(path));
    else if (name.endsWith('.ts') || name.endsWith('.tsx')) out.push(path);
  }
  return out;
}

function rel(path: string): string {
  return relative(root, path).split('\\').join('/');
}

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

export function hexColours(source: string): string[] {
  return [...stripComments(source).matchAll(HEX)].map((match) => match[0]);
}

function sliceBalanced(source: string, open: number): string {
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(open, i + 1);
    }
  }
  return source.slice(open);
}

function leafObjects(body: string, out: string[]) {
  for (let i = 0; i < body.length; i++) {
    if (body[i] !== '{') continue;
    const block = sliceBalanced(body, i);
    const inner = block.slice(1, -1);
    if (inner.includes('{')) leafObjects(inner, out);
    else out.push(block);
    i += block.length - 1;
  }
}

export function buttonClones(source: string): string[] {
  const clones: string[] = [];
  let from = 0;
  while (from < source.length) {
    const at = source.indexOf('StyleSheet.create', from);
    if (at < 0) break;
    const open = source.indexOf('{', at);
    if (open < 0) break;
    const leaves: string[] = [];
    leafObjects(sliceBalanced(source, open), leaves);
    for (const leaf of leaves) {
      const radius = /borderRadius:\s*radius\.md\b/.test(leaf);
      const minHeight = /minHeight:\s*\d+/.test(leaf);
      const fill = /backgroundColor:\s*colors\.(primary|primaryTint)\b/.test(leaf);
      const centered = /alignItems:\s*'center'/.test(leaf) && /justifyContent:\s*'center'/.test(leaf);
      if (radius && minHeight && fill && centered) clones.push(leaf.replace(/\s+/g, ' ').trim());
    }
    from = open + 1;
  }
  return clones;
}

const sources = walk(src).map((path) => ({ path, rel: rel(path), text: readFileSync(path, 'utf8') }));

describe('UI consistency guardrail', () => {
  it('detects a raw hex and a copied action button', () => {
    assert.deepEqual(hexColours("const ink = '#111'; // #fff"), ['#111']);
    const sample = `
      const styles = StyleSheet.create({
        chip: { backgroundColor: colors.primary, borderRadius: radius.pill },
        bad: {
          minHeight: 48,
          borderRadius: radius.md,
          backgroundColor: colors.primaryTint,
          alignItems: 'center',
          justifyContent: 'center',
        },
      });
    `;
    assert.equal(buttonClones(sample).length, 1);
  });

  it('keeps hex colours in the theme (email HTML is the only other exception)', () => {
    const hits = sources.flatMap(({ rel: file, text }) =>
      HEX_ALLOW.has(file) ? [] : hexColours(text).map((hex) => `${file}: ${hex}`),
    );
    assert.deepEqual(hits, []);
  });

  it('keeps the standard action button in Button.tsx', () => {
    const hits = sources.flatMap(({ rel: file, text }) =>
      BUTTON_ALLOW.has(file) ? [] : buttonClones(text).map((block) => `${file}: ${block}`),
    );
    assert.deepEqual(hits, []);
  });

  it('uses one section heading component', () => {
    const hits = sources.flatMap(({ rel: file, text }) =>
      HEADING_ALLOW.has(file) || !/aria-level=\{2\}/.test(text) ? [] : [file],
    );
    assert.deepEqual(hits, []);
  });

  it('uses the copy dictionary and no retired action label', () => {
    for (const group of RETIRED_ACTION_LABELS) {
      assert.equal(group.use.length > 0, true);
      assert.ok(Object.values(ACTION).includes(group.use as (typeof ACTION)[keyof typeof ACTION]));
      for (const old of group.avoid) {
        const hits = sources.flatMap(({ rel: file, text }) => {
          if (file === 'src/lib/copy.ts') return [];
          const quoted = [`'${old}'`, `"${old}"`, `\`${old}\``];
          return quoted.some((token) => stripComments(text).includes(token)) ? [`${file}: ${old}`] : [];
        });
        assert.deepEqual(hits, []);
      }
    }
  });

  it('has no slash gender forms in screens or components', () => {
    const slash = /[\u0590-\u05FF]\/[\u0590-\u05FF]/;
    const hits = sources.flatMap(({ rel: file, text }) => {
      if (!file.startsWith('src/app/') && !file.startsWith('src/components/')) return [];
      return slash.test(stripComments(text)) ? [file] : [];
    });
    assert.deepEqual(hits, []);
  });
});
