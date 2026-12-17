import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

// textAlign 'left' is physical: in the RTL layout it pushes Hebrew lines to the
// left edge. It is only allowed on fields that hold Latin text, digits or URLs.
const LTR_FIELDS = new Set([
  'src/app/become-pro.tsx',
  'src/app/become-tutor.tsx',
  'src/app/family.tsx',
  'src/app/(tabs)/availability.tsx',
  'src/app/book.tsx',
  'src/components/CodeStep.tsx',
  'src/components/DateField.tsx',
  'src/components/DateField.native.tsx',
  'src/components/LoginForm.tsx',
  'src/app/(tabs)/profile.tsx',
  'src/components/PackageFields.tsx',
  'src/components/MoveOccurrenceSheet.tsx',
  'src/components/SeriesSheet.tsx',
  'src/components/ShareProfileCard.tsx',
]);

const root = join(import.meta.dirname, '..', '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(rel);
    return /\.tsx?$/.test(entry.name) ? [rel] : [];
  });
}

describe('RTL text alignment', () => {
  it('does not left-align Hebrew text', () => {
    const offenders = sourceFiles('src').filter(
      (file) => !LTR_FIELDS.has(file) && /textAlign: 'left'/.test(readFileSync(join(root, file), 'utf8')),
    );
    assert.deepEqual(offenders, []);
  });

  it('right-aligns the delete-account bullet lines', () => {
    const source = readFileSync(join(root, 'src/app/delete-account.tsx'), 'utf8');
    assert.match(source, /item: \{[^}]*textAlign: 'right'/);
  });
});
