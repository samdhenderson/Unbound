import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import GroupFlowsSection from './GroupFlowsSection';
import { FlowsStoreContext, type FlowsStore } from '../../../flows/flowsStore';
import {
  ALL_READ,
  fakeFlowsStore,
  GROUP_ID,
  listed,
  NONE_HOLD,
  ONE_FAILED,
  ONE_READ,
} from './groupFlowsSection.fixtures';

const meta = {
  title: 'Components/App screens/Groups/GroupFlowsSection',
  component: GroupFlowsSection,
  args: { groupId: GROUP_ID },
  // The flow rows' h3 follow the page's h1, which a lone card does not have.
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
export const PartlyLoaded = withStore({ list: listed(), contents: ONE_FAILED });
export const NoMatch: Story = {
  ...withStore({ list: listed(), contents: NONE_HOLD }),
  play: async ({ canvasElement }) => {
    await expect(
      within(canvasElement).getByText('No flow step references this group by id.'),
    ).toBeVisible();
  },
};
