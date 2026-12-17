import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import { ONE_HOP_TEXT } from './previewCopy';
import PreviewImpact from './PreviewImpact';
import { NavigationProvider } from '../../../../contexts/NavigationContext';
import { FAKE_GROUP, FAKE_OTHER_GROUP, fakeGroupName, fakeImpact } from './previewFixtures';

const navigationHandlers = { rule: fn(), group: fn(), user: fn(), app: fn(), policy: fn() };

/** What rides on each target group, one hop out, from the org snapshot. */
const meta = {
  title: 'Components/App screens/Rules/PreviewImpact',
  component: PreviewImpact,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'The **On the target groups** card: per target group, its Group Push apps and the ' +
          'other rules feeding it, with the snapshot’s age on the header. A collection whose ' +
          'walk has not finished is withheld, never shown as empty. **Read all apps** carries ' +
          'its cost in the button.',
      },
    },
  },
  decorators: [
    (Story) => (
      <NavigationProvider handlers={navigationHandlers}>
        <div className="w-[360px] max-w-full">
          <Story />
        </div>
      </NavigationProvider>
    ),
  ],
  argTypes: {
    impact: { description: 'The one-hop facts per target group.' },
    resolveGroupName: { description: 'Names the group ids.' },
  },
  args: { impact: fakeImpact, resolveGroupName: fakeGroupName },
} satisfies Meta<typeof PreviewImpact>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * Apps and another rule on the target group. The other-rules label carries the one-hop limit,
 * and the snapshot's age says what it dates; both reachable by Tab.
 */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole('button', { name: /^Other feeding rules/ }),
    ).toHaveAccessibleDescription(ONE_HOP_TEXT);
    await expect(canvas.getByRole('button', { name: /^Snapshot/ })).toHaveAccessibleDescription(
      /^The org snapshot behind these rows was taken /,
    );
  },
};

/** The snapshot's walks have not finished: both lists withheld. */
export const SnapshotIncomplete: Story = {
  args: {
    impact: {
      groups: [
        {
          groupId: FAKE_GROUP,
          pushApps: { state: 'withheld', reason: 'apps-incomplete' },
          otherRules: { state: 'withheld', reason: 'rules-incomplete' },
        },
      ],
      snapshotAt: null,
    },
  },
};

/** Settled empty: no push app and no other rule. */
export const Empty: Story = {
  args: {
    impact: {
      groups: [
        {
          groupId: FAKE_GROUP,
          pushApps: { state: 'known', items: [] },
          otherRules: { state: 'known', items: [] },
        },
      ],
      snapshotAt: fakeImpact.snapshotAt,
    },
  },
};

/** Beyond the snapshot's Group Push apps, the reader can read every assigned app. */
export const OffersAllApps: Story = {
  args: {
    appsRead: {
      kind: 'offer',
      quote: { requests: 0, walks: [{ count: 1, kind: 'app-assignment' }], writes: 0 },
      retry: false,
    },
    onReadApps: fn(),
  },
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button', { name: 'Read all apps' });
    await expect(button).toHaveAccessibleDescription(/^Takes 1 /);
  },
};

/** The read is running. */
export const ReadingAllApps: Story = {
  args: { appsRead: { kind: 'running' }, onReadApps: fn() },
};

/** Every assigned app, once read: the Group Push list gives way to the whole list. */
export const AllAppsRead: Story = {
  args: {
    appsRead: { kind: 'done' },
    impact: {
      ...fakeImpact,
      groups: fakeImpact.groups.map((group) => ({
        ...group,
        assignedApps: [
          { id: '0oaFAKE0000000000001', name: 'Slack' },
          { id: '0oaFAKE0000000000002', name: 'GitHub Enterprise' },
          { id: '0oaFAKE0000000000003', name: 'Fake Wiki' },
        ],
      })),
    },
  },
};

/** A read left a target group's apps unread: the offer says it is a retry. */
export const OffersRetry: Story = {
  args: {
    appsRead: {
      kind: 'offer',
      quote: { requests: 0, walks: [{ count: 1, kind: 'app-assignment' }], writes: 0 },
      retry: true,
    },
    onReadApps: fn(),
  },
};

/**
 * One target group's apps were read and another's were not: the read group lists
 * "Assigned apps", and the unread one keeps its Group Push row.
 */
export const OneGroupReadOneUnread: Story = {
  args: {
    appsRead: {
      kind: 'offer',
      quote: { requests: 0, walks: [{ count: 1, kind: 'app-assignment' }], writes: 0 },
      retry: false,
    },
    onReadApps: fn(),
    impact: {
      ...fakeImpact,
      groups: [
        {
          ...fakeImpact.groups[0],
          assignedApps: [
            { id: '0oaFAKE0000000000001', name: 'Slack' },
            { id: '0oaFAKE0000000000003', name: 'Fake Wiki' },
          ],
        },
        {
          groupId: FAKE_OTHER_GROUP,
          pushApps: {
            state: 'known',
            items: [{ id: '0oaFAKE0000000000002', name: 'GitHub Enterprise' }],
          },
          otherRules: { state: 'known', items: [] },
        },
      ],
    },
  },
};
