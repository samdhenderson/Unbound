import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import GroupFlowsSection from './GroupFlowsSection';
import { FlowsStoreContext, type FlowsStore } from '../../../flows/flowsStore';
import {
  ALL_READ,
  fakeFlowsStore,
  GROUP,
  listed,
  NONE_HOLD,
  ONE_FAILED,
  ONE_READ,
  saved,
} from './groupFlowsSection.fixtures';

const meta = {
  title: 'Components/App screens/Groups/GroupFlowsSection',
  component: GroupFlowsSection,
  args: { group: GROUP },
  // The card's h2 follows the page's h1, which a lone card does not have.
  parameters: { a11y: { config: { rules: [{ id: 'heading-order', enabled: false }] } } },
} satisfies Meta<typeof GroupFlowsSection>;

export default meta;
type Story = StoryObj<typeof meta>;

const withStore = (over: Partial<FlowsStore>): Story => ({
  decorators: [
    (Story) => (
      <FlowsStoreContext.Provider value={fakeFlowsStore(over)}>
        <Story />
      </FlowsStoreContext.Provider>
    ),
  ],
});

export const NoTab = withStore({ tab: { status: 'none' }, groupLookup: true });
export const SignedOut = withStore({ tab: { status: 'signed-out', tabId: 1 } });
export const Unlisted = withStore({});
export const Unread = withStore({ list: listed() });
export const Reading = withStore({
  list: listed(),
  contents: ONE_READ,
  readingAll: { done: 1, total: 3 },
});
export const Results = withStore({ list: listed(), contents: ALL_READ });
export const Restoring = withStore({ list: { status: 'idle', restoring: true } });
/** Chrome was restarted: only what was saved is known, and no miss is stated. */
export const SavedOnly = withStore({
  tab: { status: 'none' },
  list: listed(),
  savedMentions: saved(),
});
/** One flow read again, one still as it was saved. */
export const ReadAndSaved = withStore({
  list: listed(),
  contents: ONE_READ,
  savedMentions: saved(),
});
export const PartlyLoaded = withStore({ list: listed(), contents: ONE_FAILED });
/** Nothing matched, and some flows are still to be read. */
export const NoMatchYet = withStore({
  list: listed(),
  contents: new Map([...NONE_HOLD].slice(0, 1)),
});
export const NoMatch: Story = {
  ...withStore({ list: listed(), contents: NONE_HOLD }),
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText(/^No flow step mentions this group by id or name\./),
    ).toBeVisible();
  },
};
