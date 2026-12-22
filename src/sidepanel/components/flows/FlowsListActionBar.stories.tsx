import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { Input, Rung } from '../shared';
import FlowsListActionBar from './FlowsListActionBar';

/** The flows list's strip: a search and no verbs. */
const meta = {
  title: 'Components/App screens/Flows/FlowsListActionBar',
  component: FlowsListActionBar,
  tags: ['autodocs'],
  argTypes: { search: { description: 'The search row, and the filter card it opens.' } },
  args: {
    search: <Input type="search" value="" onChange={fn()} placeholder="Search flows" size="lg" />,
  },
  render: (args) => <Rung strip={<FlowsListActionBar {...args} />} />,
} satisfies Meta<typeof FlowsListActionBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
