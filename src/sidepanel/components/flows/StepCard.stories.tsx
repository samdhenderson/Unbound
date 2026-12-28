/**
 * @module sidepanel/components/flows/StepCard.stories
 * @description Stories for {@link StepCard}: one card of each layout.
 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { at360, inFlowSteps, newStarterStep } from './flowStepsFixtures';
import StepCard from './StepCard';

const meta = {
  title: 'Components/App screens/Flows/StepCard',
  component: StepCard,
  tags: ['autodocs'],
  decorators: [inFlowSteps],
  args: { numbered: newStarterStep('read') },
} satisfies Meta<typeof StepCard>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A value from another step, and the returns later steps use. */
export const Default: Story = {};

/** A Lookup's rows, one group named and one not in the org index. */
export const Lookup: Story = { args: { numbered: newStarterStep('lookup') } };

/** The same, in the narrowest panel. */
export const LookupNarrow: Story = { ...Lookup, decorators: [at360] };

/** Fields someone named, one left blank, and returns nothing uses. */
export const NamedFields: Story = { args: { numbered: newStarterStep('assign') } };

/** A condition across the whole card. */
export const Condition: Story = { args: { numbered: newStarterStep('type') } };

/** A table filter of two tests. */
export const Filter: Story = { args: { numbered: newStarterStep('search') } };

/** A flow the card runs. */
export const RunsAFlow: Story = { args: { numbered: newStarterStep('each') } };

/** Names and values, dotted names nested. */
export const BuildsAnObject: Story = { args: { numbered: newStarterStep('construct') } };

/** Text with a value set into it. */
export const TextWithValues: Story = { args: { numbered: newStarterStep('compose') } };

/** A request, with one line for all that is not shown. */
export const Request: Story = { args: { numbered: newStarterStep('request') } };
