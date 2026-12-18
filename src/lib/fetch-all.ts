/**
 * Supabase (PostgREST) returns at most 1,000 rows per request by default.
 * Totals computed from a truncated list are silently wrong, so any query that
 * feeds a sum goes through fetchAll, which pages until every row is read.
 *
 * Pass a function that builds the query fresh for each page, with a stable
 * order (e.g. .order("id")) so pages never overlap or skip rows.
 */
const PAGE = 1000;

export async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  max = 50_000,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; from < max; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

/** Split a list into chunks (for `.in()` filters that would make URLs too long). */
export function chunk<T>(list: T[], size = 150): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
