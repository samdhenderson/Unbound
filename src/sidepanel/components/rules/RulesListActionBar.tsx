/**
 * @module sidepanel/components/rules/RulesListActionBar
 * @description The rules-list rung's action strip.
 *
 * @remarks
 * - The search field and its `FilterToggle` are the strip's `subRow`, so search, filters and
 *   verbs share one band. The filter pills open beneath it, never in the tier.
 * - **View duplicates** pushes the Duplicates rung, where a set can be merged, so it navigates
 *   rather than toggles and sits in the row as a `secondary` verb. It is `flex` (in the row
 *   while it fits) and only offered when a duplicate set exists.
 * - `primary` is constant. This rung has no acting verb (the enumeration is spelled out above the
 *   descriptor array), so its one whole-rung export, *Export rules*, holds `primary` and stays in
 *   the row. A host that does not wire the export gets no `primary` at all.
 * - **New rule** pushes the condition builder on a new rule. It writes nothing itself, so it is a
 *   `secondary` verb, never `primary`. The builder sets a new rule's name and targets and offers
 *   **Create**, so the label promises a rule (`ruleBuilderSave.newRuleEntry`).
 * - A verb whose object would be empty is omitted, not disabled: **View duplicates** at zero
 *   sets. *Export rules* fetches its own rows, so it is live whether or not anything loaded here.
 *
 * The initial load lives in `RulesListPanel`'s empty state, which still offers **Load Rules** when
 * the on-open fetch failed or never ran.
 *
 * @see docs/action-bars.md
 */
import React from 'react';
import { ActionBar, type ActionDescriptor } from '../shared';
import { newRuleEntry } from './builder/ruleBuilderSave';
import { pluralNoun } from '../../../shared/utils/plural';

/** Props for {@link RulesListActionBar}. */
interface RulesListActionBarProps {
  /**
   * The rung's search field and filter toggle, rendered inside the band directly beneath
   * the verbs. It is here rather than above the strip so the two dock as one surface, and
   * so the **More** tier opens below the field rather than between the verbs and the
   * thing they filter.
   */
  search?: React.ReactNode;
  /**
   * Sets of rules sharing a condition (`findDuplicateSets`), mergeable or not.
   * Below 1 the *View duplicates* verb is omitted.
   */
  duplicateSetCount: number;
  /** Push the Duplicates rung. */
  onViewDuplicates: () => void;
  /** Push the condition builder on a new rule. Omitted, the verb is omitted. */
  onNewRule?: () => void;
  /**
   * Opens the Export tab on the Group Rules descriptor, and holds this rung's
   * `primary`. Omitted when not wired, in which case the rung has no `primary`.
   */
  onExportRules?: () => void;
}

/**
 * The rules-list action strip.
 *
 * @example
 * ```tsx
 * <RulesListActionBar
 *   search={<RulesSearchRow … />}
 *   duplicateSetCount={duplicateSets.length}
 *   onViewDuplicates={() => nav.push({ kind: 'duplicates' })}
 *   onExportRules={onExportRules}
 * />
 * ```
 */
const RulesListActionBar: React.FC<RulesListActionBarProps> = ({
  search,
  duplicateSetCount,
  onViewDuplicates,
  onNewRule,
  onExportRules,
}) => {
  /*
    `Export rules` holds `primary` because this rung offers no acting verb whose
    object is the whole page. The candidates and what each fails on:

    | Candidate                                     | Fails                                        |
    | --------------------------------------------- | -------------------------------------------- |
    | Search field, `Filters (N)`, the filter chips | object is the filter, not the rung           |
    | `View duplicates`                             | navigates to a rung; commits nothing         |
    | `Draft new rule` / `New rule`                 | navigates to the builder; commits nothing    |
    | `Review merge` (on the Duplicates rung)       | object is one duplicate set                  |
    | A rule card                                   | object is one rule, and it navigates         |
    | Activate / Deactivate / Preview impact        | declared on `RuleActionBar`, the detail rung |

    If the rung later grows one — a *Create rule*, say — that verb takes `primary`
    in the same change and `Export rules` moves to `priority: 'tier'`.
  */
  const actions: ActionDescriptor[] = [
    ...(onExportRules
      ? [
          {
            id: 'export-rules',
            label: 'Export rules',
            icon: 'download',
            variant: 'primary',
            onClick: onExportRules,
            title: 'Export every group rule as CSV',
          } satisfies ActionDescriptor,
        ]
      : []),

    ...(duplicateSetCount > 0
      ? [
          {
            id: 'view-duplicates',
            label: 'View duplicates',
            icon: 'link',
            variant: 'secondary',
            priority: 'flex',
            onClick: onViewDuplicates,
            title: `${duplicateSetCount} ${pluralNoun(duplicateSetCount, 'set')} of rules share a condition`,
          } satisfies ActionDescriptor,
        ]
      : []),

    ...(onNewRule
      ? [
          {
            id: 'new-rule',
            ...newRuleEntry(),
            icon: 'plus',
            variant: 'secondary',
            priority: 'flex',
            onClick: onNewRule,
          } satisfies ActionDescriptor,
        ]
      : []),
  ];

  return (
    <ActionBar
      ariaLabel="Actions for the rules list"
      actions={actions}
      subRow={search}
      testId="rules-list-action-bar"
    />
  );
};

export default RulesListActionBar;
