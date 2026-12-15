import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import GroupSourceBlock from './GroupSourceBlock';

const DN = 'CN=Engineering-EU,OU=Groups,DC=corp,DC=example,DC=com';

const meta = {
  title: 'Components/App screens/Groups/GroupSourceBlock',
  component: GroupSourceBlock,
  tags: ['autodocs'],
  parameters: {
    docs: {
      description: {
        component:
          'Where an app group comes from, in "About this group": the source app, then each ' +
          'directory field Okta returned, as label and value rows. A missing field is left ' +
          'out, never blank. With a distinguished name, one box marks the edge Okta cannot ' +
          'see past (nested directory groups) and offers the name to copy.',
      },
    },
  },
  argTypes: {
    sourceApp: { description: "The app group's source and directory read." },
  },
  args: {
    sourceApp: {
      appId: '0oaFAKEad0000000001',
      appName: 'Corp AD',
      directory: {
        state: 'read',
        fields: {
          dn: DN,
          windowsDomainQualifiedName: 'CORP\\Engineering-EU',
          samAccountName: 'Engineering-EU',
          externalId: 'FAKEguid0a1b2c3d4e5f==',
          groupType: 'Security',
          groupScope: 'Global',
          objectSid: 'S-1-5-21-FAKE-1104',
        },
      },
    },
  },
} satisfies Meta<typeof GroupSourceBlock>;

export default meta;
type Story = StoryObj<typeof meta>;

/** An Active Directory group: every directory row, and the nested-groups box. */
export const ActiveDirectoryGroup: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Corp AD')).toBeInTheDocument();
    await expect(canvas.getByText('Distinguished name')).toBeInTheDocument();
    await expect(canvas.getByText('External ID')).toBeInTheDocument();
    await expect(canvas.getByText('Security · Global')).toBeInTheDocument();
    await expect(canvas.getByText('Nested groups: not visible from Okta')).toBeInTheDocument();
    await expect(
      canvas.getByRole('button', { name: 'Copy distinguished name' }),
    ).toBeInTheDocument();
  },
};

/** An AD group without the optional kind and SID: those rows are left out. */
export const DirectoryGroupWithoutKind: Story = {
  args: {
    sourceApp: {
      appId: '0oaFAKEad0000000001',
      appName: 'Corp AD',
      directory: {
        state: 'read',
        fields: { dn: DN, windowsDomainQualifiedName: 'CORP\\Engineering-EU' },
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText('Type · scope')).not.toBeInTheDocument();
    await expect(canvas.queryByText('SID')).not.toBeInTheDocument();
  },
};

/** An app group from an app that is not a directory: the source alone, no nested-groups box. */
export const AppGroupWithoutDirectory: Story = {
  args: {
    sourceApp: {
      appId: '0oaFAKEgw0000000001',
      appName: 'Google Workspace',
      directory: { state: 'read' },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Google Workspace')).toBeInTheDocument();
    await expect(canvas.queryByText('Distinguished name')).not.toBeInTheDocument();
    await expect(
      canvas.queryByText('Nested groups: not visible from Okta'),
    ).not.toBeInTheDocument();
  },
};

/** Opened from live search: the group is being read by id, so the fields show a placeholder. */
export const FieldsLoading: Story = {
  args: { sourceApp: { directory: { state: 'loading' } } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('status')).toBeInTheDocument();
    await expect(canvas.queryByText('Distinguished name')).not.toBeInTheDocument();
    await expect(canvas.queryByText('Not reported by Okta')).not.toBeInTheDocument();
  },
};

/** The by-id read failed: the rows say the fields were not read, rather than implying none. */
export const FieldsNotRead: Story = {
  args: { sourceApp: { appId: '0oaFAKEad0000000001', directory: { state: 'unread' } } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Not read')).toBeInTheDocument();
    await expect(canvas.getByText('0oaFAKEad0000000001')).toBeInTheDocument();
  },
};
