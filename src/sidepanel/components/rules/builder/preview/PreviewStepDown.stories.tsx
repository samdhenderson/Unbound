import type { Meta, StoryObj } from '@storybook/react-vite';
import PreviewStepDown from './PreviewStepDown';
import {
  outcomeScopeCancelled,
  outcomeScoped,
  outcomeScopePending,
  outcomeUnevaluable,
  outcomeVerified,
} from './previewFixtures';

/** The folded breakdown: from users checked to would-be members. */
const meta = {
  title: 'Components/App screens/Rules/PreviewStepDown',
  component: PreviewStepDown,
  tags: ['autodocs'],
  parameters: {
    layout: 'centered',
    docs: {
      description: {
        component:
          'The answer’s breakdown, folded by default with the arithmetic on its line: users ' +
          'checked, matches, minus not in status scope, minus excluded, equals would be ' +
          'members. A row without an answer carries a withheld mark with its reason. The ' +
          'user-type row sits below the sum with no sign: information, never subtracted.',
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="w-[360px]">
        <Story />
      </div>
    ),
  ],
  argTypes: { outcome: { description: 'The finished preview.' } },
  args: { outcome: outcomeScopePending },
} satisfies Meta<typeof PreviewStepDown>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Status scope pending: matches stated, the rest withheld. */
export const ScopePending: Story = {};

/** Every fact verified: the full arithmetic. */
export const FactsVerified: Story = { args: { outcome: outcomeVerified } };

/** Users the evaluator could not decide, by reason. */
export const WithUnevaluable: Story = { args: { outcome: outcomeUnevaluable } };

/** Within a group: "Of the 1,240 members of Sales – EMEA, 312 match." */
export const GroupScoped: Story = { args: { outcome: outcomeScoped } };

/** A group walk that was cancelled: what was read, and no total. */
export const GroupScopeCancelled: Story = { args: { outcome: outcomeScopeCancelled } };
