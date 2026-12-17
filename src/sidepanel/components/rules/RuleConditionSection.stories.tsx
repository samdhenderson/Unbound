import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, within } from 'storybook/test';
import RuleConditionSection from './RuleConditionSection';
import type { FormattedRule } from '../../../shared/types';

const rule: FormattedRule = {
  id: '00rFAKE0000000000001',
  name: 'Engineering – Auto-assign by department',
  status: 'ACTIVE',
  condition: 'user.department == "Engineering"',
  conditionExpression: 'user.department == "Engineering"',
  groupIds: ['00gFAKE0000000000001'],
  groupNames: ['Engineering – All'],
  userAttributes: ['department'],
  created: '2024-01-15T09:00:00.000Z',
  lastUpdated: '2026-06-01T14:30:00.000Z',
};

/** The rule detail rung's *When* card. */
const meta = {
  title: 'Components/App screens/Rules/RuleConditionSection',
  component: RuleConditionSection,
  tags: ['autodocs'],
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'The *When* card on the rule detail rung: the condition, then the profile attributes ' +
          'it reads. The way into the builder is the strip’s primary verb, so the card holds ' +
          'no button until a draft is held; then it says so and offers **Discard**.',
      },
    },
  },
  args: { rule, onDiscardDraft: fn() },
  argTypes: {
    rule: { description: 'The rule being browsed.' },
    result: { description: 'The condition’s verdict for the subject in scope.' },
    resolveGroupName: { description: 'Names the group ids inside the condition.' },
    hasDraft: { description: 'Whether a draft of this condition is held.' },
    onDiscardDraft: { description: 'Drops the held draft, from the notice’s Discard.' },
  },
} satisfies Meta<typeof RuleConditionSection>;

export default meta;
type Story = StoryObj<typeof meta>;

/** No draft held: the condition and the attributes it reads, and no button. */
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText('Reads')).toBeInTheDocument();
    await expect(canvas.getByText('department')).toBeInTheDocument();
    await expect(canvas.queryByRole('button')).not.toBeInTheDocument();
    await expect(canvas.queryByText(/Unsaved draft/)).not.toBeInTheDocument();
  },
};

/** A draft is held: the card states it and offers Discard; the strip's verb resumes it. */
export const WithDraft: Story = {
  args: { hasDraft: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/Unsaved draft of this condition/)).toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: 'Discard' })).toBeInTheDocument();
  },
};
