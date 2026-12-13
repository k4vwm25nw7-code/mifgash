// Pure set updates for saved tutors. Import-free so `node --test` can load it.

// A new set with `id` saved (`on`) or not; the input set is never mutated, and
// rolling a failed toggle back is the same call with `!on`.
export function toggleFavorite(ids: ReadonlySet<string>, id: string, on: boolean): Set<string> {
  const next = new Set(ids);
  if (on) next.add(id);
  else next.delete(id);
  return next;
}
