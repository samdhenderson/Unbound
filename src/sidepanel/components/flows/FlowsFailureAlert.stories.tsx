import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import FlowsFailureAlert from './FlowsFailureAlert';

const READY = { status: 'ready', tabId: 2, origin: 'https://example.workflows.okta.com' } as const;

/** Failed Workflows reads, in one alert. */
const meta = {
  title: 'Components/App screens/Flows/FlowsFailureAlert',
  component: FlowsFailureAlert,
  tags: ['autodocs'],
  argTypes: {
    subject: { description: 'What did not load, as a sentence.' },
    failures: { description: 'Why each read failed.' },
    tab: { description: 'The Workflows tab the reads go through.' },
    onRetry: { description: 'Read them again.' },
    onOpenWorkflows: { description: 'Bring the Workflows tab forward, or open one.' },
  },
  args: {
    subject: '3 of 61 folders did not load.',
    failures: [{ code: 'server', status: 503 }],
    tab: READY,
    onRetry: fn(),
    onOpenWorkflows: fn(),
  },
} satisfies Meta<typeof FlowsFailureAlert>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Different reasons: none is stated for all of them. */
export const MixedReasons: Story = {
  args: { failures: [{ code: 'server', status: 503 }, { code: 'rate-limited' }] },
};

export const SessionEnded: Story = {
  args: { failures: [{ code: 'session-expired' }], tab: { status: 'signed-out', tabId: 2 } },
};

/** A retry cannot change this one, so none is offered. */
export const Forbidden: Story = { args: { failures: [{ code: 'forbidden' }] } };
