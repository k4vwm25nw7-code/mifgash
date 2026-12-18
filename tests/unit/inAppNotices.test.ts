import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const root = join(import.meta.dirname, '..', '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('in-app notice fallback on the profile', () => {
  it('shows unread rows only at the top of the signed-in profile, with הבנתי', () => {
    const profile = read('src/app/(tabs)/profile.tsx');
    const signedOut = profile.slice(profile.indexOf('if (!session)'), profile.indexOf('const items = navItems'));
    assert.equal(signedOut.includes('InAppNotices'), false);
    const signedIn = profile.slice(profile.indexOf('const items = navItems'));
    assert.match(signedIn, /<ScreenShell title=\{displayName \?\? 'פרופיל'\} back=\{null\}>\s*<InAppNotices \/>/);

    assert.equal(read('src/components/ScreenShell.tsx').includes('InAppNotices'), false);
    assert.equal(read('src/app/become-pro.tsx').includes('InAppNotices'), false);
    assert.equal(read('src/app/join.tsx').includes('InAppNotices'), false);

    const component = read('src/components/InAppNotices.tsx');
    assert.equal(component.includes('הודעות'), false);
    assert.match(component, /compactNoticeLine\(row\.body, row\.title\)/);
    assert.match(component, /flexDirection: 'row'/);
    assert.match(component, /הבנתי/);
    assert.doesNotMatch(component, /\{row\.body\}/);
    assert.match(component, /listInAppNotices\(\)/);
    assert.match(component, /markInAppNoticeRead\(id\)/);

    const api = read('src/lib/api.ts');
    assert.match(api, /from\('in_app_notices'\)[\s\S]*\.is\('read_at', null\)/);
    assert.match(api, /from\('in_app_notices'\)[\s\S]*\.update\(\{ read_at: new Date\(\)\.toISOString\(\) \}\)/);
  });
});
