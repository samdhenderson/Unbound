/**
 * @module sidepanel/components/flows/StepList.stories
 * @description Stories for {@link StepList}: a whole flow, its branches on shared bars.
 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { at360, inFlowSteps, NEW_STARTER_STEPS } from './flowStepsFixtures';
import StepList from './StepList';

const meta = {
  title: 'Components/App screens/Flows/StepList',
  component: StepList,
  tags: ['autodocs'],
  decorators: [inFlowSteps],
  args: { steps: NEW_STARTER_STEPS },
} satisfies Meta<typeof StepList>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Every kind of card, three levels deep. */
export const Default: Story = {};

/** The same, in the narrowest panel. */
export const Narrow: Story = { decorators: [at360] };
