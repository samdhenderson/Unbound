import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import RulesFilterPanel from './RulesFilterPanel';
import {
  ruleFilterCounts,
  ruleMatchesStatus,
  type RuleFilterCounts,
  type RuleShowFilter,
  type RuleStatusFilter,
} from './ruleListFilters';
import type { FormattedRule } from '../../../shared/types';

/** Fake rules for the live harness. Only active rules are checked for conflicts. */
const sampleRules = [
  { name: 'Engineering — all ICs', status: 'ACTIVE' as const, conflicted: true },
  { name: 'Engineering Managers', status: 'ACTIVE' as const, conflicted: true },
  { name: 'Support — Tier 1', status: 'ACTIVE' as const, conflicted: false },
  { name: 'Contractors — EMEA', status: 'INACTIVE' as const, conflicted: false },
  { name: 'Legacy — deleted group', status: 'INVALID' as const, conflicted: false },
];

/** The harness rules in the shape the pill counter reads. */
const asRules = sampleRules.map(
  (rule) => ({ status: rule.status, conflicts: rule.conflicted ? [{}] : [] }) as FormattedRule,
);

/** Counts for a loaded list: 12 rules, 8 active, 3 inactive, 1 broken. */
const loaded = (conflicts: number | null): RuleFilterCounts => ({
  status: { all: 12, active: 8, inactive: 3, broken: 1 },
  conflicts,
});

/** Keeps only the rules both axes admit — they combine. */
const applyFilter = (status: RuleStatusFilter, show: RuleShowFilter) =>
  sampleRules.filter(
    (rule) => ruleMatchesStatus(rule, status) && (show !== 'conflicts' || rule.conflicted),
  );

/** The Rules rung's filter card: the Status pills and the Conflicts toggle. */
const meta = {
  title: 'Components/App screens/Rules/RulesFilterPanel',
  component: RulesFilterPanel,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          "The Rules rung's filter card, opened inside the strip's band by its `FilterToggle`. " +
          'Status uses the row badge words; Conflicts is one toggle. Every pill carries the ' +
          'rows pressing it would show, or no number while that is unknown. A pill at a stated ' +
          'zero stands down unless pressed. Clear appears while a filter is on.',
      },
    },
  },
  argTypes: {
    id: { description: "DOM id of the card: the toggle's aria-controls." },
    statusFilter: { description: 'The Status axis.' },
    onStatusFilterChange: { description: 'Called with the newly chosen status bucket.' },
    showFilter: { description: 'The Conflicts toggle, persisted as the Show axis.' },
    onShowFilterChange: { description: 'Called with the newly chosen Show bucket.' },
    counts: { description: 'The count on each pill, or null when none can be stated yet.' },
    onClear: { description: 'Reset both axes.' },
    onClose: { description: 'Close the card (Escape).' },
  },
  args: {
    id: 'rules-filter-card',
    statusFilter: 'all',
    onStatusFilterChange: fn(),
    showFilter: 'all',
    onShowFilterChange: fn(),
    counts: loaded(0),
    onClear: fn(),
    onClose: fn(),
  },
} satisfies Meta<typeof RulesFilterPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** No filter applied and no conflicts found. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Active (8)' })).toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: 'Conflicts (0)' })).toBeDisabled();
    await expect(canvas.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
  },
};

/** Conflicts on: the pill is pressed and the card offers Clear. */
export const WithClear: Story = {
  args: { counts: loaded(3), showFilter: 'conflicts' },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Clear' }));
    await expect(args.onClear).toHaveBeenCalledTimes(1);
  },
};

/** Nothing counted yet: the pills carry no number rather than a 0. */
export const CountsNotLoaded: Story = {
  args: { counts: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Active' })).toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: 'Conflicts' })).toBeEnabled();
  },
};

/** Both axes applied at once: the active rules that conflict. */
export const CombinedAxes: Story = {
  args: { statusFilter: 'active', showFilter: 'conflicts', counts: loaded(2) },
};

/** Inactive selected: Conflicts is unavailable and its description says why. */
export const ConflictsUncheckedUnderInactive: Story = {
  args: { statusFilter: 'inactive', counts: loaded(0) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const chip = canvas.getByRole('button', { name: 'Conflicts (0)' });
    await expect(chip).toHaveAttribute('aria-disabled', 'true');
    await expect(chip).toHaveAccessibleDescription(/Only active rules are checked for conflicts\./);
  },
};

/** The narrow end of the panel: each row wraps on its own. */
export const AtPanelWidth: Story = {
  parameters: { viewport: { value: 'sidepanelCompact' } },
  args: { counts: loaded(2) },
};

/** The card wired to real state over a five-rule list, so each pill narrows the list beneath it. */
export const Interactive: Story = {
  render: (args) => {
    const Harness = () => {
      const [statusFilter, setStatusFilter] = useState<RuleStatusFilter>('all');
      const [showFilter, setShowFilter] = useState<RuleShowFilter>('all');
      const visible = applyFilter(statusFilter, showFilter);

      return (
        <div className="space-y-(--sp-field)">
          <RulesFilterPanel
            {...args}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            showFilter={showFilter}
            onShowFilterChange={setShowFilter}
            counts={ruleFilterCounts(asRules, statusFilter, showFilter)}
            onClear={() => {
              setStatusFilter('all');
              setShowFilter('all');
            }}
          />
          <ul aria-label="Rules" className="space-y-1 text-sm text-neutral-700">
            {visible.map((rule) => (
              <li key={rule.name}>{rule.name}</li>
            ))}
          </ul>
        </div>
      );
    };
    return <Harness />;
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = canvas.getByRole('list', { name: 'Rules' });
    await expect(within(list).getAllByRole('listitem')).toHaveLength(5);

    await userEvent.click(canvas.getByRole('button', { name: 'Active (3)' }));
    await expect(within(list).getAllByRole('listitem')).toHaveLength(3);

    // The axes combine, and each pill counts within the other.
    await userEvent.click(canvas.getByRole('button', { name: 'Conflicts (2)' }));
    await expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    await expect(canvas.getByRole('button', { name: 'Inactive (0)' })).toBeDisabled();

    await userEvent.click(canvas.getByRole('button', { name: 'Clear' }));
    await expect(within(list).getAllByRole('listitem')).toHaveLength(5);
    await expect(canvas.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
  },
};
