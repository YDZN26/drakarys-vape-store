// The phone category strip shows the active category whole (spec 09, 9.82): only the strip
// scrolls sideways, never the page, and without animation when reduced motion is asked.

/** Space left beside the active category, as the strip's own padding. */
export const STRIP_MARGIN = 16;

/**
 * Where the strip should scroll so the item is fully visible; null when it already is.
 * `itemStart` and `itemEnd` are in the strip's scroll coordinates.
 */
export function stripScrollTarget(scrollLeft: number, visibleWidth: number, itemStart: number, itemEnd: number, margin = STRIP_MARGIN): number | null {
  if (itemStart - margin < scrollLeft) return Math.max(0, itemStart - margin);
  if (itemEnd + margin > scrollLeft + visibleWidth) return Math.max(0, Math.min(itemStart - margin, itemEnd + margin - visibleWidth));
  return null;
}

/** Scrolls the strip to its `[aria-current="page"]` link, if it is not fully visible. */
export function revealActive(strip: HTMLElement, view: Window | null): void {
  const active = strip.querySelector<HTMLElement>('[aria-current="page"]');
  if (!active || strip.clientWidth === 0) return;
  const stripBox = strip.getBoundingClientRect();
  const box = active.getBoundingClientRect();
  const start = box.left - stripBox.left + strip.scrollLeft;
  const target = stripScrollTarget(strip.scrollLeft, strip.clientWidth, start, start + box.width);
  if (target === null) return;
  const reduce = view?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  strip.scrollTo({ left: target, behavior: reduce ? 'auto' : 'smooth' });
}
