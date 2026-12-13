// Loads every row of a paged list. The first request asks for the exact count, so a
// list that fits in one page costs one request; an empty page also ends the loop,
// so a server row cap below the page size cannot truncate the list.
export async function fetchAll<T>(
  fetchPage: (offset: number, wantCount: boolean) => Promise<{ rows: T[]; total: number | null }>,
): Promise<T[]> {
  const all: T[] = [];
  let total: number | null = null;
  for (;;) {
    const { rows, total: pageTotal } = await fetchPage(all.length, total === null);
    if (total === null && pageTotal !== null) total = pageTotal;
    if (rows.length === 0) break;
    all.push(...rows);
    if (total !== null && all.length >= total) break;
  }
  return all;
}
