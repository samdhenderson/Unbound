import { useCallback, useMemo, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import RulesListRung from './RulesListRung';
import {
  ruleFilterCounts,
  ruleMatchesShow,
  ruleMatchesStatus,
  type RuleShowFilter,
  type RuleStatusFilter,
} from './ruleListFilters';
import type { RulesListState } from './useRulesListState';
import { filterRules } from '../../../shared/ruleUtils';
import { sortRules, type RuleSortMode } from '../../../shared/rules/similarity';
import type { FormattedRule, RuleConflict } from '../../../shared/types';

/** A rule row with fake identifiers. */
const rule = (
  over: Partial<FormattedRule> & Pick<FormattedRule, 'id' | 'name'>,
): FormattedRule => ({
  status: 'ACTIVE',
  condition: 'department == "Engineering"',
  conditionExpression: 'user.department == "Engineering"',
  groupIds: ['00gFAKE0000000000001'],
  userAttributes: ['department'],
  created: '2024-01-01T00:00:00.000Z',
  lastUpdated: '2025-01-01T00:00:00.000Z',
  conflicts: [],
  ...over,
});

const CONFLICT: RuleConflict = {
  rule1: { id: '0prFAKE0000000000002', name: 'Engineering Managers' },
  rule2: { id: '0prFAKE0000000000001', name: 'Engineering - All ICs' },
  reason: 'Both rules assign users to the same group on overlapping conditions.',
  severity: 'medium',
  affectedGroups: ['00gFAKE0000000000001'],
};

const RULES: FormattedRule[] = [
  rule({ id: '0prFAKE0000000000001', name: 'Engineering - All ICs', conflicts: [CONFLICT] }),
  rule({ id: '0prFAKE0000000000002', name: 'Engineering Managers', conflicts: [CONFLICT] }),
  rule({
    id: '0prFAKE0000000000003',
    name: 'Contractors - EMEA',
    status: 'INACTIVE',
    condition: 'userType == "Contractor"',
  }),
  rule({
    id: '0prFAKE0000000000004',
    name: 'Sales - AMER',
    status: 'INACTIVE',
    condition: 'department == "Sales"',
  }),
  rule({
    id: '0prFAKE0000000000005',
    name: 'Legacy - deleted group',
    status: 'INVALID',
    condition: 'isMemberOfAnyGroup("00gFAKE9z8y7x6w5v4")',
  }),
];

/** The same rules with no conflict check run on any of them. */
const UNCHECKED = RULES.map(({ conflicts: _conflicts, ...rest }) => rest as FormattedRule);

/** Story-only knobs: the list and the axes it starts on. */
interface HarnessProps {
  rules: FormattedRule[];
  initialSearch?: string;
  initialStatus?: RuleStatusFilter;
  initialShow?: RuleShowFilter;
}

/**
 * The rung over in-memory list state, computed with the same helpers
 * `useRulesListState` uses but without its TabState round trip, so no story
 * restores another story's filter.
 */
const Harness: React.FC<HarnessProps> = ({
  rules,
  initialSearch = '',
  initialStatus = 'all',
  initialShow = 'all',
}) => {
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState<RuleStatusFilter>(initialStatus);
  const [showFilter, setShowFilter] = useState<RuleShowFilter>(initialShow);
  const [sortMode, setSortMode] = useState<RuleSortMode>('default');
  const clearFilters = useCallback(() => {
    setStatusFilter('all');
    setShowFilter('all');
  }, []);
  const clearSearchAndFilters = useCallback(() => {
    setSearchQuery('');
    clearFilters();
  }, [clearFilters]);

  const listState = useMemo<RulesListState>(() => {
    const searched = filterRules(rules, searchQuery);
    return {
      searchQuery,
      setSearchQuery,
      statusFilter,
      setStatusFilter,
      showFilter,
      setShowFilter,
      sortMode,
      setSortMode,
      restoreAttempted: true,
      filteredRules: sortRules(
        searched.filter(
          (r) => ruleMatchesStatus(r, statusFilter) && ruleMatchesShow(r, showFilter),
        ),
        sortMode,
      ),
      filterCounts: rules.length > 0 ? ruleFilterCounts(searched, statusFilter, showFilter) : null,
      clearFilters,
      clearSearchAndFilters,
    };
  }, [rules, searchQuery, statusFilter, showFilter, sortMode, clearFilters, clearSearchAndFilters]);

  return (
    <RulesListRung
      hidden={false}
      transition={null}
      rules={rules}
      listState={listState}
      isLoading={false}
      onLoad={fn()}
      duplicateSetCount={1}
      onViewDuplicates={fn()}
      onNewRule={fn()}
      onExportRules={fn()}
      onOpenRule={fn()}
      activeRuleId={null}
      error={null}
      onDismissError={fn()}
      actorNotice={null}
      onDismissActorNotice={fn()}
    />
  );
};

/**
 * The Rules list rung as the tab renders it: one band holding search, the Filters
 * toggle and the verbs, the filter card beneath it, then the rows.
 */
const meta = {
  title: 'Components/App screens/Rules/RulesListRung',
  component: Harness,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    // The rows' headings render out of the tab's heading context.
    a11y: { config: { rules: [{ id: 'heading-order', enabled: false }] } },
    docs: {
      description: {
        component:
          'The Rules list rung. Search, the Filters toggle and the verbs share one band; ' +
          'Filters opens a card beneath it whose pills carry their counts. With the card ' +
          'closed, the toggle carries the number of filters applied.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="max-w-[440px] bg-canvas p-(--sp-gutter)">
        <Story />
      </div>
    ),
  ],
  args: { rules: RULES },
} satisfies Meta<typeof Harness>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Press the Filters toggle. */
const toggleFilters = async (canvas: ReturnType<typeof within>) =>
  userEvent.click(canvas.getByRole('button', { name: /^Filters/ }));

/** Filters closed: the band and the rows, nothing between them. */
export const FiltersClosed: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Filters' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await expect(canvas.queryByRole('group', { name: 'Status' })).not.toBeInTheDocument();
  },
};

/** Filters open: Status pills and the Conflicts toggle, each with its count. */
export const FiltersOpen: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await toggleFilters(canvas);
    const toggle = canvas.getByRole('button', { name: 'Filters' });
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const card = canvasElement.ownerDocument.getElementById(
      toggle.getAttribute('aria-controls') ?? '',
    );
    await expect(card).not.toBeNull();
    await expect(canvas.getByRole('button', { name: 'Active (2)' })).toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: 'Broken (1)' })).toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: 'Conflicts (2)' })).toBeEnabled();
    await expect(
      within(canvas.getByRole('group', { name: 'Show' })).getAllByRole('button'),
    ).toHaveLength(1);
    await expect(canvas.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
  },
};

/** Filters open at the narrow end of the panel. */
export const FiltersOpenAt360: Story = {
  ...FiltersOpen,
  parameters: { viewport: { value: 'sidepanelCompact' } },
};

/** A filter on: the card offers Clear, which resets the filters and leaves the sort. */
export const FilterOnShowsClear: Story = {
  args: { initialShow: 'conflicts' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.selectOptions(canvas.getByRole('combobox', { name: 'Sort rules' }), 'name');
    await toggleFilters(canvas);
    await expect(canvas.getByRole('button', { name: 'Conflicts (2)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.click(canvas.getByRole('button', { name: 'Clear' }));
    await expect(canvas.getByRole('button', { name: 'Conflicts (2)' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect(canvas.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
    await expect(canvas.getByRole('combobox', { name: 'Sort rules' })).toHaveValue('name');
  },
};

/** Inactive selected: Conflicts is unavailable and says why; only active rules are checked. */
export const ConflictsUncheckedUnderInactive: Story = {
  args: { initialStatus: 'inactive' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await toggleFilters(canvas);
    const conflicts = canvas.getByRole('button', { name: /^Conflicts/ });
    await expect(conflicts).toHaveAttribute('aria-disabled', 'true');
    await expect(conflicts).toHaveAccessibleDescription(
      /Only active rules are checked for conflicts\./,
    );
  },
};

/** A filter on with the card closed: the toggle's count says the list is narrowed. */
export const FilterActiveCardClosed: Story = {
  args: { initialStatus: 'inactive' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Filters, 1 applied' })).toBeInTheDocument();
    await expect(canvas.queryByText('Engineering - All ICs')).not.toBeInTheDocument();
    await expect(canvas.getByText('Contractors - EMEA')).toBeInTheDocument();
  },
};

/** A sort is not a filter: changing it leaves the toggle without a count. */
export const SortAloneCountsNoFilter: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.selectOptions(
      canvas.getByRole('combobox', { name: 'Sort rules' }),
      'similarity',
    );
    await expect(canvas.getByRole('button', { name: 'Filters' })).toBeInTheDocument();
  },
};

/** No conflict check on the rules: the Conflicts pill carries no number, never a 0. */
export const ConflictCountNotKnown: Story = {
  args: { rules: UNCHECKED },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await toggleFilters(canvas);
    await expect(canvas.getByRole('button', { name: 'Conflicts' })).toBeEnabled();
    await expect(canvas.getByRole('button', { name: 'Active (2)' })).toBeInTheDocument();
  },
};

/** Nothing loaded: no band controls to filter with, and the list offers the load. */
export const Empty: Story = {
  args: { rules: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('No Rules Loaded')).toBeInTheDocument();
    await expect(canvas.queryByRole('button', { name: /^Filters/ })).not.toBeInTheDocument();
  },
};

/** A search that matches nothing: the count stays, and one button clears the way back. */
export const FilteredEmpty: Story = {
  args: { initialSearch: 'Payroll', initialStatus: 'active' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('No matching rules')).toBeInTheDocument();
    await expect(canvas.getByTestId('rules-count-line')).toHaveTextContent(
      `Showing 0 of ${RULES.length}`,
    );
    await userEvent.click(canvas.getByRole('button', { name: 'Clear search and filters' }));
    await expect(canvas.getByRole('searchbox')).toHaveValue('');
    await expect(canvas.getByRole('button', { name: 'Filters' })).toBeInTheDocument();
    await expect(canvas.getByText('Sales - AMER')).toBeInTheDocument();
  },
};

/** The filtered-empty list at the narrow end of the panel. */
export const FilteredEmptyAt360: Story = {
  ...FilteredEmpty,
  parameters: { viewport: { value: 'sidepanelCompact' } },
};
