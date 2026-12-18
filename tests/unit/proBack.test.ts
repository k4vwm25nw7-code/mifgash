import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { menuBackFallback } from '../../src/lib/nav.ts';

const root = join(import.meta.dirname, '..', '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('back from screens in the pro profile menu', () => {
  it('sends a pro to the profile tab when there is no history, others keep search', () => {
    assert.equal(menuBackFallback('tutor'), '/profile');
    assert.equal(menuBackFallback('student'), null);
    assert.equal(menuBackFallback('admin'), null);
    assert.equal(menuBackFallback(null), null);
  });

  it('returns from the pro profile to the previous screen, not to search', () => {
    const source = read('src/app/become-tutor.tsx');
    assert.match(source, /<ScreenShell title="הפרופיל המקצועי שלי" back=\{backTo\('\/profile'\)\}/);
  });

  it('uses the role-aware back on admin and account deletion', () => {
    for (const path of ['src/app/admin.tsx', 'src/app/delete-account.tsx']) {
      const source = read(path);
      const shells = source.match(/<ScreenShell[^>]*>/g) ?? [];
      assert.ok(shells.length > 0, path);
      for (const shell of shells) assert.match(shell, /back=\{menuBack\(role\)\}/, `${path}: ${shell}`);
    }
  });

  it('keeps the default back to search for other screens', () => {
    assert.match(read('src/components/ScreenShell.tsx'), /back = backToBrowse/);
  });
});
