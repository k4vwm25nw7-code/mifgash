// Pure rules of the pro profile form (become-tutor) and the join wizard. Import-free for node --test.

// An accordion header: "לימודים · 2 נבחרו", or just the title when nothing is chosen.
export function selectedCountLabel(title: string, count: number): string {
  if (count <= 0) return title;
  return `${title} · ${count === 1 ? 'נבחר 1' : `${count} נבחרו`}`;
}

// The become-pro wizard keeps its steps on one screen, so on iOS/Android the
// back gesture or button goes to the previous step instead of dropping the draft.
export function backStaysInWizard(os: string, phase: string, step: number): boolean {
  return os !== 'web' && phase === 'ready' && step > 0;
}
