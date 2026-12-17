import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import PickerField from './PickerField';
import Button from './Button';
import { rowEdges, stylesLoaded } from '../../../test/harness/layout';

/** A field-shaped button that shows the current choice and opens a picker dialog. */
const meta = {
  title: 'Components/Design system/PickerField',
  component: PickerField,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'A field that shows the current choice and opens a picker dialog (`aria-haspopup="dialog"`). ' +
          'It is sized on `Button`’s height scale, so it lines up with a `Button` of the same size in one row.',
      },
    },
  },
  argTypes: {
    label: { description: 'What the field chooses; the accessible name, not rendered visibly.' },
    value: { description: 'The current choice. Absent shows the placeholder.' },
    placeholder: { description: 'Shown while nothing is chosen.' },
    onClick: { description: 'Opens the picker.' },
    size: { description: 'Height scale shared with `Button`: `sm` 36px, `md` 40px.' },
    title: { description: 'Native tooltip, for a value the field truncates.' },
  },
  args: { label: 'User', placeholder: 'Choose a user', onClick: fn() },
} satisfies Meta<typeof PickerField>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Nothing chosen yet. */
export const Empty: Story = {};

/** A choice made; the name is part of the accessible name. */
export const Chosen: Story = {
  args: { value: 'Ada Lovelace' },
  play: async ({ canvasElement }) => {
    const field = within(canvasElement).getByRole('button', { name: 'User Ada Lovelace' });
    await expect(field).toHaveAttribute('aria-haspopup', 'dialog');
  },
};

/** A long name truncates rather than wrapping. */
export const LongValue: Story = {
  args: { value: 'Maximiliana Wolfeschlegelsteinhausenbergerdorff-Fernández' },
  parameters: { viewport: { value: 'sidepanelCompact' } },
};

/**
 * Beside an `sm` secondary Button with a sublabel: one height, one top, one border colour. The
 * field keeps a floor width, so the button never crushes it.
 */
export const BesideAButton: Story = {
  args: { value: 'Ada Lovelace' },
  parameters: { viewport: { value: 'sidepanelCompact' } },
  render: (args) => (
    <div className="flex items-center gap-(--sp-field)">
      <div className="min-w-40 flex-1">
        <PickerField {...args} />
      </div>
      <Button size="sm" className="shrink-0" sublabel="1 request + 1 walk" onClick={fn()}>
        Check
      </Button>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const field = canvas.getByRole('button', { name: 'User Ada Lovelace' });
    const check = canvas.getByRole('button', { name: 'Check 1 request + 1 walk' });
    // Geometry is the browser's default where the utilities did not load; measure only real CSS.
    if (!stylesLoaded()) return;
    const { heights, tops } = rowEdges(field, check);
    await expect(heights[0]).toBe(heights[1]);
    await expect(tops[0]).toBe(tops[1]);
    await expect(window.getComputedStyle(field).borderTopColor).toBe(
      window.getComputedStyle(check).borderTopColor,
    );
  },
};
