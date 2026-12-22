import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent } from 'storybook/test';
import FlowsChapter from './flows';
import { CHAPTER_PARAMETERS, readerCanvas, withGuideShell } from './chapterStory';

/** The Flows chapter, in the shell, rail on Flows. */
const meta = {
  title: 'Components/User guide/Chapters/Flows',
  component: FlowsChapter,
  decorators: [withGuideShell('flows')],
  parameters: CHAPTER_PARAMETERS,
} satisfies Meta<typeof FlowsChapter>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = readerCanvas(canvasElement);
    await expect(await canvas.findByText('Showing 4 of 4')).toBeVisible();
  },
};

/** The first scene's field narrows its rows by folder. */
export const Search: Story = {
  play: async ({ canvasElement }) => {
    const canvas = readerCanvas(canvasElement);
    await userEvent.type(await canvas.findByRole('searchbox'), 'onboarding');
    await expect(canvas.getByText('Showing 2 of 4')).toBeVisible();
  },
};
