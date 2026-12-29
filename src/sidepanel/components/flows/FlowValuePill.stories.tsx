/**
 * @module sidepanel/components/flows/FlowValuePill.stories
 * @description Stories for {@link FlowValuePill}: where a value comes from, and its name.
 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { at360, inFlowSteps } from './flowStepsFixtures';
import FlowValuePill from './FlowValuePill';

const meta = {
  title: 'Components/App screens/Flows/FlowValuePill',
  component: FlowValuePill,
  tags: ['autodocs'],
  decorators: [inFlowSteps],
  args: { fromStep: 'read', output: 'Office', name: 'Office' },
} satisfies Meta<typeof FlowValuePill>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** From a step inside a branch. */
export const NestedSource: Story = { args: { fromStep: 'porto', output: 'ID', name: 'ID' } };

/** Part of a value. */
export const WithPath: Story = { args: { name: 'User', path: 'profile.email' } };

/** On the step that returns it. */
export const Returned: Story = { args: { returned: true } };

/** A long name and path in the narrowest panel. */
export const Narrow: Story = {
  args: { name: 'Regional onboarding coordinator for contractors', path: 'profile.manager.email' },
  decorators: [at360],
};
