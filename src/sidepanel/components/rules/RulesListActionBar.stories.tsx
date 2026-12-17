import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import RulesListActionBar from './RulesListActionBar';
import RulesSearchRow from './RulesSearchRow';

/** The rules-list rung's action-bar wrapper. */
const meta = {
  title: 'Components/App screens/Rules/RulesListActionBar',
  component: RulesListActionBar,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The verb strip for the rules-list rung, with the search row and filter toggle in the same band as its `subRow`. **View duplicates** pushes the Duplicates rung and **New rule** pushes the builder. **Export rules** holds `primary`; no verb here fetches, and a host that leaves the export unwired gets no `primary` at all.\n\n' +
          'No verb is ever shipped without an object: no duplicate sets means no *View duplicates*.',
      },
    },
  },
  args: {
    duplicateSetCount: 3,
    onViewDuplicates: fn(),
    onNewRule: fn(),
    onExportRules: fn(),
    search: (
      <RulesSearchRow
        searchQuery=""
        onSearchChange={fn()}
        filtersOpen={false}
        onToggleFilters={fn()}
        filtersId="rules-filter-card"
        activeFilterCount={0}
      />
    ),
  },
  argTypes: {
    duplicateSetCount: {
      description: 'Sets of rules sharing a condition, mergeable or not. 0 omits View duplicates.',
    },
    onViewDuplicates: { description: 'Pushes the Duplicates rung.' },
    onNewRule: {
      description: 'Pushes the condition builder on a new rule. Omitted, the verb is omitted.',
    },
    onExportRules: { description: "Opens the Export tab. This rung's `primary` when wired." },
    search: { description: "The rung's search row, rendered inside the band beneath the verbs." },
  },
} satisfies Meta<typeof RulesListActionBar>;

/**
 * Open the **More** tier before asserting anything about what is or is not in it:
 * a closed tier is `inert`, so an absence assertion against it proves nothing.
 */
const openTier = async (canvas: ReturnType<typeof within>): Promise<void> => {
  const more = canvas.queryByRole('button', { name: 'More' });
  if (more && more.getAttribute('aria-expanded') !== 'true') await userEvent.click(more);
};

/**
 * The tier region, resolved through the **More** control's own `aria-controls` — so
 * "row or tier?" is asked of the same wiring a screen reader follows.
 */
const tierRegion = (canvasElement: HTMLElement): HTMLElement | null => {
  const more = within(canvasElement).queryByRole('button', { name: 'More' });
  const id = more?.getAttribute('aria-controls');
  return id ? canvasElement.ownerDocument.getElementById(id) : null;
};

/** No verb on this rung fetches; re-fetching belongs to the app-level chrome control. */
const expectNoFetchVerb = async (canvas: ReturnType<typeof within>): Promise<void> => {
  await expect(canvas.queryByRole('button', { name: /refresh/i })).not.toBeInTheDocument();
  await expect(canvas.queryByRole('button', { name: /^load/i })).not.toBeInTheDocument();
};

export default meta;
type Story = StoryObj<typeof meta>;

/** The loaded rung: **Export rules** holds `primary`, the navigating verbs sit beside it while they fit. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Export rules' })).toBeInTheDocument();
    await expectNoFetchVerb(canvas);
    // The current-group and stats panels are gone from this strip.
    await openTier(canvas);
    await expect(canvas.queryByRole('button', { name: /This group/ })).not.toBeInTheDocument();
    await expect(canvas.queryByRole('button', { name: /Stats/ })).not.toBeInTheDocument();
  },
};

/** **View duplicates** navigates: it pushes the Duplicates rung rather than opening a panel. */
export const ViewDuplicatesPushesTheRung: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await openTier(canvas);
    const view = canvas.getByRole('button', { name: 'View duplicates' });
    // A navigation, not a toggle: it carries no pressed or expanded state.
    await expect(view).not.toHaveAttribute('aria-pressed');
    await expect(view).not.toHaveAttribute('aria-expanded');
    await userEvent.click(view);
    await expect(args.onViewDuplicates).toHaveBeenCalledTimes(1);
  },
};

/** The export is never behind **More**, and no verb on this rung fetches in any state. */
export const TheRungsPrimaryIsItsExport: Story = {
  parameters: { viewport: { value: 'sidepanelCompact' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await openTier(canvas);
    const exportVerb = canvas.getByRole('button', { name: 'Export rules' });
    await expect(tierRegion(canvasElement)?.contains(exportVerb) ?? false).toBe(false);
    await expectNoFetchVerb(canvas);
  },
};

/**
 * Nothing loaded: no duplicate sets and no search row, so the strip is the export and
 * the builder's way in. The initial load lives in `RulesListPanel`'s empty state.
 */
export const NothingLoaded: Story = {
  args: { duplicateSetCount: 0, search: undefined },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Export rules' })).toBeInTheDocument();
    await expectNoFetchVerb(canvas);
    await openTier(canvas);
    await expect(canvas.queryByRole('button', { name: 'View duplicates' })).not.toBeInTheDocument();
    await expect(canvas.queryByPlaceholderText('Search rules')).not.toBeInTheDocument();
  },
};

/** No duplicate sets found: *View duplicates* is omitted, not disabled. */
export const NoDuplicates: Story = {
  args: { duplicateSetCount: 0 },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await openTier(canvas);
    await expect(canvas.queryByRole('button', { name: 'View duplicates' })).not.toBeInTheDocument();
    // A sibling verb is still there, so the absence above is not a closed disclosure.
    await expect(canvas.getByRole('button', { name: 'New rule' })).toBeInTheDocument();
  },
};

/**
 * Export not wired by the host: the descriptor is omitted rather than shipped dead, and
 * the rung carries no `primary` at all rather than promoting something to fill the slot.
 */
export const WithoutExport: Story = {
  args: { onExportRules: undefined },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole('button', { name: 'Export rules' })).not.toBeInTheDocument();
    await openTier(canvas);
    await expectNoFetchVerb(canvas);
    await expect(canvas.getByRole('button', { name: 'View duplicates' })).toBeInTheDocument();
  },
};

/** At the narrow end of the panel's drag range, where the fit ladder actually runs. */
export const AtPanelWidth: Story = {
  parameters: { viewport: { value: 'sidepanelCompact' } },
};

/**
 * **New rule** pushes the condition builder. It writes nothing, so it never takes
 * `primary` from the export, and it navigates rather than toggling a panel.
 */
export const NewRuleNavigates: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await openTier(canvas);
    const draft = canvas.getByRole('button', { name: 'New rule' });
    await expect(draft).not.toHaveAttribute('aria-pressed');
    await expect(draft).not.toHaveAttribute('aria-expanded');
    await userEvent.click(draft);
    await expect(args.onNewRule).toHaveBeenCalledTimes(1);
  },
};
