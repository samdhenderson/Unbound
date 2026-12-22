import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import MembershipProofAction from './GroupMembershipsListProof';
import type { GroupMembership } from '../../../shared/types';

/** A membership the classifier could only deduce — the row an admin wants proved. */
const deducedMembership: GroupMembership = {
  group: {
    id: '00gFAKE00000000000001',
    type: 'OKTA_GROUP',
    profile: { name: 'Engineering Staff', description: 'All engineering employees' },
  },
  membershipType: 'DIRECT',
  attribution: 'inferred',
  rules: [],
};

/** The per-row “Ask Okta” affordance inside a membership row's disclosure. */
const meta = {
  title: 'Components/App screens/Users/MembershipProofAction',
  component: MembershipProofAction,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'One explicit request that converts a deduced membership line into Okta’s own answer. The button asks about one membership, from inside a row a reader has already opened.\n\n' +
          'Once Okta answers, the row’s own badge and source line state it and the host stops rendering this. Okta saying nothing — a failed request, an absent embed — is no answer at all: the row keeps its deduced line and the button stays.',
      },
    },
  },
  argTypes: {
    membership: { description: 'The membership this row is about, as the classifier produced it.' },
    outcome: { description: 'Where this row has got to, or undefined before anyone asked.' },
    onProve: { description: 'Asks Okta about this membership.' },
  },
  args: {
    membership: deducedMembership,
    outcome: undefined,
    onProve: fn(),
  },
} satisfies Meta<typeof MembershipProofAction>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Nobody has asked yet: the action alone, with its cost stated in the tooltip. */
export const Unasked: Story = {};

/** The request is in flight — the button carries its own spinner. */
export const Pending: Story = {
  args: { outcome: { status: 'pending' } },
};

/** Okta said nothing: the action stays, and the deduced line above it still stands. */
export const Unanswered: Story = {
  args: { outcome: { status: 'unanswered' } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/The source above still stands/)).toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: 'Ask Okta' })).toBeInTheDocument();
  },
};

/** Pressing the button asks about this one membership. */
export const AskingOkta: Story = {
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Ask Okta' }));
    await expect(args.onProve).toHaveBeenCalledWith(deducedMembership);
  },
};
