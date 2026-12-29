/**
 * @module sidepanel/components/flows/ReturnsRow.stories
 * @description Stories for {@link ReturnsRow}: used values first, the rest behind a count.
 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { ASSIGN_APP } from '../../flows/newStarterFixtures';
import { at360, inFlowSteps, newStarterStep } from './flowStepsFixtures';
import ReturnsRow from './ReturnsRow';

const meta = {
  title: 'Components/App screens/Flows/ReturnsRow',
  component: ReturnsRow,
  tags: ['autodocs'],
  decorators: [inFlowSteps],
  args: { step: newStarterStep('read').step },
} satisfies Meta<typeof ReturnsRow>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Four used, and three more on a press. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText('Manager')).not.toBeInTheDocument();
    const more = canvas.getByRole('button', { name: '+3 more values from step 2' });
    await userEvent.click(more);
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    await expect(canvas.getByText('Manager')).toBeInTheDocument();
  },
};

/** Every one is used. */
export const AllUsed: Story = { args: { step: newStarterStep('lookup').step } };

/** None is used. */
export const NoneUsed: Story = { args: { step: newStarterStep('assign').step } };

/** What a helper is given. */
export const Takes: Story = { args: { step: ASSIGN_APP.steps[0] } };

/** In the narrowest panel. */
export const Narrow: Story = { decorators: [at360] };
