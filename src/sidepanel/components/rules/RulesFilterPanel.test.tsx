/**
 * @module sidepanel/components/rules/RulesFilterPanel.test
 * @description Behavior of the Rules rung's filter chips and sort selector.
 *
 * Retargeted from `RulesToolbar.test.tsx` when that component split in two: the
 * search field moved into the strip's `subRow` (see `RulesSearchRow.test.tsx`)
 * and everything here moved behind the strip's filter disclosure. Every chip and
 * sort case below is the one the toolbar suite had, with the same queries and
 * expectations, against the component that now owns them.
 *
 * The panel is presentational — every interaction is reported upward — so these
 * assert the rendered controls and the callbacks they fire, not any filtering.
 *
 * Retargeted again: the one-chip filter split into a `Status` and a
 * `Show` axis, and the sort `Select` became a `SortPill` row. Each case keeps its
 * assertion against the control that now carries it.
 *
 * Retargeted a third time: every pill carries its count, so a pill's name is
 * `Active (2)`, and the Current group pill went with the current-group feature.
 *
 * Retargeted a fourth time: the sort moved to the list's count row (its cases now
 * live in `RulesTab.test.tsx` and the `RulesListPanel` stories), Show lost its All
 * pill and Conflicts became a toggle, the axis groups are named by their visible
 * labels, and conflicts sit on active rules only, so the combined-axes case pairs
 * Active with Conflicts.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RulesFilterPanel, { countActiveRuleFilters } from './RulesFilterPanel';
import type { RuleFilterCounts } from './ruleListFilters';

/** Counts for a loaded list: 5 rules, 2 active, 2 inactive, 1 broken. */
const counts = (conflicts: number | null = 0, broken = 1): RuleFilterCounts => ({
  status: { all: 4 + broken, active: 2, inactive: 2, broken },
  conflicts,
});

/** Default props; each test overrides only what it exercises. */
function renderPanel(over: Partial<React.ComponentProps<typeof RulesFilterPanel>> = {}) {
  const props: React.ComponentProps<typeof RulesFilterPanel> = {
    id: 'rules-filter-card',
    statusFilter: 'all',
    onStatusFilterChange: vi.fn(),
    showFilter: 'all',
    onShowFilterChange: vi.fn(),
    counts: counts(),
    onClear: vi.fn(),
    onClose: vi.fn(),
    ...over,
  };
  return { props, ...render(<RulesFilterPanel {...props} />) };
}

const statusAxis = () => within(screen.getByRole('group', { name: 'Status' }));
const showAxis = () => within(screen.getByRole('group', { name: 'Show' }));

describe('RulesFilterPanel filter axes', () => {
  it('renders the always-on pills and marks the active one pressed', () => {
    renderPanel({ statusFilter: 'active' });

    expect(statusAxis().getByRole('button', { name: 'All (5)' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(statusAxis().getByRole('button', { name: 'Active (2)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: /^Conflicts/ })).toBeInTheDocument();
  });

  it('names the statuses with the row badge words, never Paused', () => {
    renderPanel();

    for (const word of ['Active', 'Inactive', 'Broken']) {
      expect(
        statusAxis().getByRole('button', { name: new RegExp(`^${word} \\(`) }),
      ).toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: /^Paused/ })).not.toBeInTheDocument();
  });

  it('reports the chosen status', async () => {
    const uev = userEvent.setup();
    const { props } = renderPanel();

    await uev.click(statusAxis().getByRole('button', { name: 'Active (2)' }));
    expect(props.onStatusFilterChange).toHaveBeenCalledWith('active');

    await uev.click(statusAxis().getByRole('button', { name: 'Broken (1)' }));
    expect(props.onStatusFilterChange).toHaveBeenCalledWith('broken');

    await uev.click(statusAxis().getByRole('button', { name: 'All (5)' }));
    expect(props.onStatusFilterChange).toHaveBeenCalledWith('all');
  });

  it('keeps the two axes independent — a Show pill and a Status pill are pressed together', () => {
    renderPanel({ statusFilter: 'active', showFilter: 'conflicts', counts: counts(2) });

    expect(statusAxis().getByRole('button', { name: 'Active (2)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(showAxis().getByRole('button', { name: 'Conflicts (2)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('disables the Conflicts pill until conflicts exist, and shows the count', async () => {
    const uev = userEvent.setup();
    const { props, unmount } = renderPanel({ counts: counts(0) });

    const emptyChip = screen.getByRole('button', { name: 'Conflicts (0)' });
    expect(emptyChip).toBeDisabled();
    await uev.click(emptyChip);
    expect(props.onShowFilterChange).not.toHaveBeenCalled();

    unmount();
    const second = renderPanel({ counts: counts(3) });
    const chip = screen.getByRole('button', { name: 'Conflicts (3)' });
    expect(chip).toBeEnabled();
    await uev.click(chip);
    expect(second.props.onShowFilterChange).toHaveBeenCalledWith('conflicts');
  });

  it('keeps a pressed Conflicts pill enabled when its count falls to zero', () => {
    renderPanel({ showFilter: 'conflicts', counts: counts(0) });
    expect(screen.getByRole('button', { name: 'Conflicts (0)' })).toBeEnabled();
  });

  it('shows no number, never 0, while the counts are not known', () => {
    renderPanel({ counts: null });

    expect(statusAxis().getByRole('button', { name: 'Active' })).toBeInTheDocument();
    expect(statusAxis().getByRole('button', { name: 'Broken' })).toBeEnabled();
    // Unknown is not zero, so the pill stays live.
    expect(showAxis().getByRole('button', { name: 'Conflicts' })).toBeEnabled();
  });

  it('withholds only the conflicts count when that alone is unknown', () => {
    renderPanel({ counts: counts(null) });

    expect(statusAxis().getByRole('button', { name: 'Active (2)' })).toBeInTheDocument();
    expect(showAxis().getByRole('button', { name: 'Conflicts' })).toBeEnabled();
  });

  it('offers no Current group pill', () => {
    renderPanel();
    expect(screen.queryByRole('button', { name: /Current group/ })).not.toBeInTheDocument();
  });
});

describe('RulesFilterPanel zero rule and Show toggle', () => {
  it('offers Conflicts as a single toggle with no All pill', async () => {
    const uev = userEvent.setup();
    const { props, unmount } = renderPanel({ counts: counts(2) });
    expect(showAxis().getAllByRole('button')).toHaveLength(1);
    await uev.click(showAxis().getByRole('button', { name: 'Conflicts (2)' }));
    expect(props.onShowFilterChange).toHaveBeenCalledWith('conflicts');

    unmount();
    const on = renderPanel({ showFilter: 'conflicts', counts: counts(2) });
    await uev.click(showAxis().getByRole('button', { name: 'Conflicts (2)' }));
    expect(on.props.onShowFilterChange).toHaveBeenCalledWith('all');
  });

  it('describes the Conflicts count as rules with a conflict', () => {
    renderPanel({ counts: counts(2) });
    expect(showAxis().getByRole('button', { name: 'Conflicts (2)' })).toHaveAccessibleDescription(
      'Rules with a conflict',
    );
  });

  it('stands a status pill down at a stated zero, but never a pressed one', () => {
    const { unmount } = renderPanel({ counts: counts(0, 0) });
    expect(statusAxis().getByRole('button', { name: 'Broken (0)' })).toBeDisabled();
    unmount();
    renderPanel({ statusFilter: 'broken', counts: counts(0, 0) });
    expect(statusAxis().getByRole('button', { name: 'Broken (0)' })).toBeEnabled();
  });

  it.each(['inactive', 'broken'] as const)(
    'says why Conflicts cannot be pressed under %s, and stays focusable',
    async (statusFilter) => {
      const uev = userEvent.setup();
      const { props } = renderPanel({ statusFilter, counts: counts(0) });
      const chip = showAxis().getByRole('button', { name: 'Conflicts (0)' });
      expect(chip).toHaveAttribute('aria-disabled', 'true');
      expect(chip).not.toBeDisabled();
      expect(chip).toHaveAccessibleDescription(/Only active rules are checked for conflicts\./);
      await uev.click(chip);
      expect(props.onShowFilterChange).not.toHaveBeenCalled();
    },
  );
});

describe('RulesFilterPanel Clear and Escape', () => {
  it('shows Clear only while a filter is on, and reports it', async () => {
    const uev = userEvent.setup();
    const { unmount } = renderPanel();
    expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
    unmount();

    const { props } = renderPanel({ statusFilter: 'active' });
    await uev.click(screen.getByRole('button', { name: 'Clear' }));
    expect(props.onClear).toHaveBeenCalledTimes(1);
  });

  it('carries the id the toggle controls', () => {
    const { container } = renderPanel();
    expect(container.querySelector('#rules-filter-card')).not.toBeNull();
  });

  it('closes on Escape from inside the card', async () => {
    const uev = userEvent.setup();
    const { props } = renderPanel();
    statusAxis().getByRole('button', { name: 'Active (2)' }).focus();
    await uev.keyboard('{Escape}');
    expect(props.onClose).toHaveBeenCalledTimes(1);
  });
});

/**
 * Once this panel is closed, the badge on the strip's filter toggle is the *only*
 * statement that a filter is narrowing the list, so what it counts is
 * load-bearing.
 */
describe('countActiveRuleFilters', () => {
  it('counts nothing in the resting state', () => {
    expect(countActiveRuleFilters({ statusFilter: 'all', showFilter: 'all' })).toBe(0);
  });

  it('counts a filter axis', () => {
    expect(countActiveRuleFilters({ statusFilter: 'inactive', showFilter: 'all' })).toBe(1);
  });

  it('counts every axis together, one each', () => {
    expect(countActiveRuleFilters({ statusFilter: 'broken', showFilter: 'conflicts' })).toBe(2);
  });
});
