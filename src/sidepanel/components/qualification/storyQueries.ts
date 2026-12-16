/**
 * @module sidepanel/components/qualification/storyQueries
 * @description Queries the qualification stories share: the group verdict badge, told apart from
 * the same word on a rule card or a target row.
 *
 * @see docs/component-explorer.md
 */
import { within } from 'storybook/test';

/**
 * The group verdict's badge: the element reading `label` outside every rule card, since a
 * card's own headline and its target rows can carry the same word.
 */
export function groupVerdictBadge(root: HTMLElement, label: string): HTMLElement {
  const outside = within(root)
    .getAllByText(label)
    .filter((element) => element.closest('article') === null);
  if (outside.length !== 1) {
    throw new Error(`Expected one "${label}" outside the rule cards, found ${outside.length}`);
  }
  return outside[0];
}
