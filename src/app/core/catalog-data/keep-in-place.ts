/**
 * A list on screen updated with new data without moving what the customer is looking at
 * (spec 09, 9.85):
 * - What was shown keeps its order (a new price does not make it jump).
 * - Something that sold out stays where it was, marked "Agotado por ahora", until the
 *   customer changes the page or a filter (the caller starts a new list then).
 * - Something new appears in its place: right after what comes before it in the new order.
 * - Something that is gone (no longer active, another category) leaves.
 *
 * @param previous what is on screen
 * @param fresh the new list, as it would be shown from scratch
 * @param soldOut the new data of items shown that are now sold out (kept), by key
 */
export function keepInPlace<T>(
  previous: readonly T[],
  fresh: readonly T[],
  soldOut: ReadonlyMap<string, T>,
  keyOf: (item: T) => string,
): T[] {
  const freshByKey = new Map(fresh.map(item => [keyOf(item), item]));
  const result: T[] = [];
  const placed = new Set<string>();
  for (const item of previous) {
    const key = keyOf(item);
    const now = freshByKey.get(key) ?? soldOut.get(key);
    if (now !== undefined && !placed.has(key)) {
      result.push(now);
      placed.add(key);
    }
  }
  // New ones, after the one that precedes them in the new order (or first).
  fresh.forEach((item, index) => {
    const key = keyOf(item);
    if (placed.has(key)) return;
    let at = 0;
    for (let i = index - 1; i >= 0; i--) {
      const before = result.findIndex(x => keyOf(x) === keyOf(fresh[i]));
      if (before >= 0) {
        at = before + 1;
        break;
      }
    }
    result.splice(at, 0, item);
    placed.add(key);
  });
  return result;
}
