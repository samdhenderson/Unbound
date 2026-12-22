import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Fact, FactList } from './FactList';

/** Label and value facts, as a `dl`. */
const meta = {
  title: 'Components/Design system/FactList',
  component: FactList,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'A `dl` of label and value facts. `rows` (the default) sets each label beside its value, one fact a line, and a long value wraps in its column. `tiles` sets each label over its value, in tiles that wrap with the panel. Leave a fact out when Okta did not report it, rather than stating a stand-in.',
      },
    },
  },
  argTypes: {
    layout: { control: 'inline-radio', options: ['rows', 'tiles'] },
    children: { control: false, description: '`Fact` elements.' },
  },
  args: {
    children: (
      <>
        <Fact label="Source">Corp AD</Fact>
        <Fact label="Windows name">CORP\Engineering-EU</Fact>
        <Fact label="Type · scope">Security · Global</Fact>
      </>
    ),
  },
} satisfies Meta<typeof FactList>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Label beside value, one fact a line. */
export const Rows: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole('term')).toHaveLength(3);
    await expect(canvas.getByText('Corp AD').tagName).toBe('DD');
  },
};

/** One fact alone: the label and its value on one line. */
export const SingleRow: Story = {
  args: { children: <Fact label="Password checked by">Corp AD</Fact> },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('term')).toHaveTextContent('Password checked by');
    await expect(canvas.getByRole('definition')).toHaveTextContent('Corp AD');
  },
};

/** Label over value, in tiles that wrap. */
export const Tiles: Story = {
  args: { layout: 'tiles' },
};

/** At the narrowest panel a long value wraps in its column. */
export const NarrowRows: Story = {
  args: {
    children: (
      <>
        <Fact label="Source">Corp AD</Fact>
        <Fact label="Distinguished name">
          CN=Engineering-EU,OU=Groups,OU=Corporate,DC=corp,DC=example,DC=com
        </Fact>
      </>
    ),
  },
  parameters: { viewport: { value: 'sidepanelCompact' } },
};
