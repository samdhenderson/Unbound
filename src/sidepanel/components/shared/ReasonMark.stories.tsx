import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import Badge from './Badge';
import ReasonMark from './ReasonMark';

const REASON = 'The org’s default user type was not read, so this count is not stated.';

/** A short mark that carries its reason, reachable by pointer, keyboard and touch. */
const meta = {
  title: 'Components/Design system/ReasonMark',
  component: ReasonMark,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'A word or badge whose meaning needs its cause: a withheld value (`Not stated`), a ' +
          'failure, or a status with a reason. The trigger is a focusable button with a 24px ' +
          'hit area; the reason opens in a wrapping `Tooltip` on hover, focus and tap, and is ' +
          'the button’s accessible description once.',
      },
    },
  },
  argTypes: {
    children: { description: 'The word or badge on screen; the accessible name.' },
    reason: { description: 'One plain sentence: why.' },
    tone: { description: '`withheld` (muted italic), `danger`, or `plain` for a badge.' },
    size: { description: '`lg` stands in for a large number.' },
    glyph: { description: 'Show the info glyph.' },
  },
  args: { children: 'Not stated', reason: REASON },
} satisfies Meta<typeof ReasonMark>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A withheld value: Tab reaches it and the reason opens. */
export const Withheld: Story = {
  play: async ({ canvasElement }) => {
    const mark = within(canvasElement).getByRole('button', { name: 'Not stated' });
    await expect(mark).toHaveAccessibleDescription(REASON);
    await userEvent.tab();
    await expect(mark).toHaveFocus();
    await waitFor(() =>
      expect(within(document.body).getByRole('tooltip')).toHaveTextContent(REASON),
    );
  },
};

/** In place of a large number. */
export const Large: Story = { args: { size: 'lg' } };

/** A failure, in the danger tone. */
export const Danger: Story = {
  args: {
    children: 'Not read',
    tone: 'danger',
    reason: 'The preview stopped: a request to Okta failed.',
  },
};

/** A badge with its reason. */
export const OnBadge: Story = {
  args: {
    tone: 'plain',
    glyph: false,
    children: <Badge variant="warning">Cancelled</Badge>,
    reason: 'The read was cancelled, so no total is stated.',
  },
};

/** At 360px a long reason wraps inside the viewport. */
export const Narrow: Story = {
  parameters: { viewport: { value: 'sidepanelCompact' } },
  args: {
    reason:
      'A group name in this condition matches more than 50 groups, so their members were not read.',
  },
};
