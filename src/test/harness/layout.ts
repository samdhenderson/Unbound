/**
 * @module test/harness/layout
 * @description Geometry checks for story play functions: whether the stylesheet reached the
 * document, and whether two controls share one row's height and top.
 *
 * @remarks
 * - A play function measures only where the utilities apply. Where they do not, a size
 *   assertion would test the browser's defaults, so the caller skips it.
 *
 * @see docs/component-explorer.md
 */

/** Whether the Tailwind utilities apply in this document, probed with a throwaway `flex`. */
export function stylesLoaded(): boolean {
  const probe = document.createElement('div');
  probe.className = 'flex';
  document.body.appendChild(probe);
  const loaded = window.getComputedStyle(probe).display === 'flex';
  probe.remove();
  return loaded;
}

/** The heights and tops of two elements, rounded to the pixel, for the caller to compare. */
export function rowEdges(a: Element, b: Element): { heights: number[]; tops: number[] } {
  const ra = a.getBoundingClientRect();
  const rb = b.getBoundingClientRect();
  return {
    heights: [Math.round(ra.height), Math.round(rb.height)],
    tops: [Math.round(ra.top), Math.round(rb.top)],
  };
}
