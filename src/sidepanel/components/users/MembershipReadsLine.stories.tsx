import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import MembershipReadsLine from './MembershipReadsLine';
import type { GroupMembership } from '../../../shared/types';

/** Obviously fake ids and names: no real org data ever ships in a story. */
const IMPORTED = '00gFAKE00000000000010';
const OKTA = '00gFAKE00000000000012';

const names: Record<string, string> = { [IMPORTED]: 'Engineering-EU', [OKTA]: 'Design-Guild' };
const sources: Record<string, string> = { [IMPORTED]: 'Corp AD' };

const membership = (expression: string, over: Partial<GroupMembership> = {}): GroupMembership => ({
  group: { id: '00gFAKE00000000000011', type: 'OKTA_GROUP', profile: { name: 'VPN-Users' } },
  membershipType: 'RULE_BASED',
  attribution: 'exact',
  rules: [
    {
      id: '0prFAKErule00011',
      name: 'VPN access',
      status: 'ACTIVE',
      conditionExpression: expression,
    },
  ],
  ...over,
});

const meta = {
  title: 'Components/App screens/Users/MembershipReadsLine',
  component: MembershipReadsLine,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'Under a Groups-pane row: `Reads <group>` with a source chip, when the rule credited ' +
          'with the membership reads an imported group by id. Nothing when the group is an Okta ' +
          'group, when no rule is credited, or before the lookups load.',
      },
    },
  },
  args: {
    membership: membership(`isMemberOfAnyGroup("${IMPORTED}")`),
    resolveGroupName: (id: string): string | undefined => names[id],
    resolveGroupSource: (id: string): string | undefined => sources[id],
  },
} satisfies Meta<typeof MembershipReadsLine>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The credited rule reads one imported group. */
export const ReadsImportedGroup: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Engineering-EU')).toBeInTheDocument();
    await expect(canvas.getByText('Corp AD')).toBeInTheDocument();
  },
};

/** An Okta group read by the rule earns no line. */
export const ReadsOktaGroupOnly: Story = {
  args: { membership: membership(`isMemberOfAnyGroup("${OKTA}")`) },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByText('Reads')).not.toBeInTheDocument();
  },
};

/** Candidates, not a credited rule: nothing is said. */
export const AmbiguousAttribution: Story = {
  args: {
    membership: membership(`isMemberOfAnyGroup("${IMPORTED}")`, { attribution: 'ambiguous' }),
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByText('Reads')).not.toBeInTheDocument();
  },
};

/** A deduced credit: nothing is said, so the line never outweighs its caption. */
export const InferredAttribution: Story = {
  args: {
    membership: membership(`isMemberOfAnyGroup("${IMPORTED}")`, { attribution: 'inferred' }),
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByText('Reads')).not.toBeInTheDocument();
  },
};

/** Before the snapshot lookup lands: nothing, never a placeholder source. */
export const LookupNotLoaded: Story = {
  args: { resolveGroupSource: () => undefined },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByText('Reads')).not.toBeInTheDocument();
  },
};
