import type { Meta, StoryObj } from '@storybook/react-vite';
import FolderPath from './FolderPath';

/** Where a flow lives. */
const meta = {
  title: 'Components/App screens/Flows/FolderPath',
  component: FolderPath,
  tags: ['autodocs'],
  argTypes: {
    path: { description: 'Folder names, root first; `null` when one did not load.' },
  },
  args: { path: ['People Ops', 'Onboarding', 'Sales'] },
} satisfies Meta<typeof FolderPath>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const NotLoaded: Story = { args: { path: null } };
