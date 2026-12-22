import type { Meta, StoryObj } from '@storybook/react-vite';
import React, { useState } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';
import Switch from './Switch';

/** A labelled on/off switch for a view setting. */
const meta = {
  title: 'Components/Design system/Switch',
  component: Switch,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'An on/off switch with its visible label, for a view setting that changes what is shown (the clause ledger’s **Raw expression**).\n\n' +
          '`role="switch"` with `aria-checked`; Space and Enter toggle it. A filter toggle is `FilterPill`, not this.',
      },
    },
  },
  argTypes: {
    checked: { description: 'Whether the switch is on.' },
    onChange: { description: 'Called with the next state.' },
    label: { description: 'The visible label, which is also the accessible name.' },
    className: { description: 'Layout classes.' },
  },
  args: { label: 'Raw expression', checked: false, onChange: fn() },
} satisfies Meta<typeof Switch>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Off. */
export const Off: Story = {};

/** On. */
export const On: Story = { args: { checked: true } };

/** A switch that holds its own state, for the keyboard story. */
const LiveSwitch: React.FC<{ label: string }> = ({ label }) => {
  const [checked, setChecked] = useState(false);
  return <Switch label={label} checked={checked} onChange={setChecked} />;
};

/** Toggled from the keyboard: Space flips `aria-checked`, and focus stays on the switch. */
export const KeyboardToggle: Story = {
  render: (args) => <LiveSwitch label={args.label} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const control = canvas.getByRole('switch', { name: 'Raw expression' });
    await expect(control).toHaveAttribute('aria-checked', 'false');
    control.focus();
    await userEvent.keyboard(' ');
    await expect(control).toHaveAttribute('aria-checked', 'true');
    await expect(control).toHaveFocus();
  },
};
