/**
 * @module sidepanel/components/flows/FlowSteps.stories
 * @description Stories for {@link FlowSteps}: a flow's cards filtered by one of its values.
 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { NavigationProvider } from '../../contexts/NavigationContext';
import { at360, NEW_STARTER_CATALOG, NEW_STARTER_STEPS } from './flowStepsFixtures';
import FlowSteps from './FlowSteps';

const meta = {
  title: 'Components/App screens/Flows/FlowSteps',
  component: FlowSteps,
  tags: ['autodocs'],
  decorators: [
    (Story) => (
      <NavigationProvider handlers={{ group: fn() }}>
        <div className="bg-white p-3">
          <Story />
        </div>
      </NavigationProvider>
    ),
  ],
  args: {
    steps: NEW_STARTER_STEPS,
    ordered: true,
    catalog: NEW_STARTER_CATALOG,
    onOpenFlow: fn(),
  },
} satisfies Meta<typeof FlowSteps>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Presses the first value with this name, and leaves the filter on. */
const pressing =
  (name: string, says: string): Story['play'] =>
  async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const value = canvas.getAllByRole('button', { name })[0];
    await userEvent.click(value);
    await expect(value).toHaveAttribute('aria-pressed', 'true');
    await expect(canvas.getByRole('button', { name: 'Show all steps' })).toBeVisible();
    await expect(canvas.getByRole('status')).toHaveTextContent(says);
  };

/** A value from step 1: cards that only hold a match are headings. */
export const ByPassedValue: Story = { play: pressing('ID', 'Only steps with ID from step 1') };

/** The same, in the narrowest panel. */
export const Narrow: Story = { decorators: [at360], play: ByPassedValue.play };

/** Typed text, kept on a branch for its condition alone. */
export const ByTypedValue: Story = { play: pressing('Lisbon', 'Only steps with Lisbon') };

/** A value the keyboard is on lights with its copies. */
export const PointedAt: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.tab();
    await expect(within(canvasElement).getAllByRole('button', { name: 'ID' })[0]).toHaveFocus();
  },
};
