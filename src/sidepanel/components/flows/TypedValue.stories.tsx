/**
 * @module sidepanel/components/flows/TypedValue.stories
 * @description Stories for {@link TypedValue}: typed text, menu choices and group ids.
 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { NEW_STARTER_GROUPS } from '../../flows/newStarterFixtures';
import { at360, inFlowSteps } from './flowStepsFixtures';
import TypedValue from './TypedValue';

const meta = {
  title: 'Components/App screens/Flows/TypedValue',
  component: TypedValue,
  tags: ['autodocs'],
  decorators: [inFlowSteps],
  args: { text: 'contractor' },
} satisfies Meta<typeof TypedValue>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Picked from a menu. */
export const Choice: Story = { args: { text: 'post', choice: 'POST' } };

/** A group the org index knows. */
export const KnownGroup: Story = { args: { text: NEW_STARTER_GROUPS.finance } };

/** A group it does not. */
export const UnknownGroup: Story = { args: { text: NEW_STARTER_GROUPS.unknown } };

/** Several lines in the narrowest panel. */
export const Narrow: Story = {
  args: { text: 'Hello and welcome to your first week with us.\nYour apps are ready.' },
  decorators: [at360],
};
