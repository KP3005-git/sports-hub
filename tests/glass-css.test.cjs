const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');

const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
const styles = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(match => match[1]);

test('glass overrides and reduced transparency are present at the end of the main stylesheet', () => {
  const block = styles[0].match(/\/\* === Glass surfaces \(glassmorphism skill\) === \*\/([\s\S]*?)\/\* === end glass === \*\/\s*$/);
  assert.ok(block, 'Missing the final glass surfaces block');
  assert.match(block[1], /@media\s*\(prefers-reduced-transparency:\s*reduce\)\s*\{/);
});

test('effective backdrop-filter declarations pair with the Safari prefix', () => {
  for (const style of styles) {
    const css = style.replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
    for (const [index, [, selector, body]] of rules.entries()) {
      const declarations = [...body.matchAll(/(?:^|;)\s*backdrop-filter:\s*([^;]+)/gi)];
      const prefixes = [...body.matchAll(/(?:^|;)\s*-webkit-backdrop-filter:\s*([^;]+)/gi)];
      for (const [, value] of declarations) {
        // The original header rule is retained verbatim. Its blur is superseded
        // by the later, unconditional shell rule for the same selector.
        if (selector.trim() === 'header' && value.trim() === 'blur(6px)' &&
            body.startsWith('position:sticky;top:0;z-index:20;')) {
          const replacement = rules.slice(index + 1).find(([, laterSelector, laterBody]) =>
            laterSelector.trim() === 'header' && laterBody.startsWith('position:static;z-index:20;'));
          assert.ok(replacement && /(?:^|;)\s*backdrop-filter:/.test(replacement[2]),
            'The legacy header blur must be superseded by the paired shell rule');
          continue;
        }
        assert.ok(prefixes.some(([, prefixValue]) => prefixValue.trim() === value.trim()),
          `Missing matching -webkit-backdrop-filter in ${selector.trim()}`);
      }
    }
  }
});
