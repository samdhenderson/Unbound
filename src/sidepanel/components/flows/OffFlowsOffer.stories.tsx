import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { FlowsStoreContext, type FlowsStore } from '../../flows/flowsStore';
import { makeFlowsStore } from './flowsListFixtures';
import OffFlowsOffer from './OffFlowsOffer';

const readAll = fn(async () => {});

const over = (store: Partial<FlowsStore> = {}) => {
  const value = makeFlowsStore({ readAll, ...store });
  return function InStore(Story: React.ComponentType) {
    return (
      <FlowsStoreContext.Provider value={value}>
        <Story />
      </FlowsStoreContext.Provider>
    );
  };
};

/** What a read left out because it is off, and the press that reads it. */
const meta = {
  title: 'Components/App screens/Flows/OffFlowsOffer',
  component: OffFlowsOffer,
  tags: ['autodocs'],
  argTypes: { count: { description: 'Flows that are off and not read.' } },
  args: { count: 12 },
} satisfies Meta<typeof OffFlowsOffer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  decorators: [over()],
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: /Read off flows/ }));
    await expect(readAll).toHaveBeenCalledWith({ includeOff: true });
  },
};

export const One: Story = { args: { count: 1 }, decorators: [over()] };

/** Nothing can be read without a tab, so only the count is said. */
export const NoTab: Story = { decorators: [over({ tab: { status: 'none' } })] };
