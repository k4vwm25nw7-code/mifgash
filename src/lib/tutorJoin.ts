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

// The photo shown in the join form: the saved one, else the photo chosen
// before the first save. The draft stays visible while the new profile is
// saved and the photo uploads, and after a failed upload until a retry.
export function photoPreviewUri(photoUrl: string | null, draftUri: string | null | undefined): string | null {
  return photoUrl ?? draftUri ?? null;
}

// The become-pro wizard keeps its steps on one screen, so on iOS/Android the
// back gesture or button goes to the previous step instead of dropping the draft.
export function backStaysInWizard(os: string, phase: string, step: number): boolean {
  return os !== 'web' && phase === 'ready' && step > 0;
}
