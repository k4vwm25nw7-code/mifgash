// Pure rules of the tutor join form (become-tutor). Import-free for node --test.

// An accordion header: "לימודים · 2 נבחרו", or just the title when nothing is chosen.
export function selectedCountLabel(title: string, count: number): string {
  if (count <= 0) return title;
  return `${title} · ${count === 1 ? 'נבחר 1' : `${count} נבחרו`}`;
}

// Groups start collapsed, except on an existing profile where the group
// already holds chosen subjects.
export function groupStartsOpen(existingProfile: boolean, selectedCount: number): boolean {
  return existingProfile && selectedCount > 0;
}

export type NextStep = { key: 'photo' | 'lessonTypes' | 'hours'; label: string; done: boolean };

// The checklist after a first save. A new tutor has no lesson types or
// weekly hours yet, so only the photo can already be done.
export function nextSteps(hasPhoto: boolean): NextStep[] {
  return [
    { key: 'photo', label: 'תמונת פרופיל', done: hasPhoto },
    { key: 'lessonTypes', label: 'סוגי שיעורים ומחירים', done: false },
    { key: 'hours', label: 'שעות פעילות שבועיות', done: false },
  ];
}
