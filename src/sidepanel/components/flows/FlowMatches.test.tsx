/** What a searched row marks, how many matches it shows, and what its own button does. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FlowMatchPlace } from '../../flows/flowModel';
import FlowRow from './FlowRow';
import SearchedGroup from './SearchedGroup';
import { CATALOG, rowFor } from './flowsListFixtures';
import { noMatchText } from './flowsListClaims';

const { lookup } = vi.hoisted(() => ({ lookup: vi.fn() }));
vi.mock('../../contexts/OrgEntityIndexContext', () => ({
  useOrgEntityIndexIfMounted: () => ({ lookup }),
}));

const GROUP_ID = '00gFAKE1aaaaaaaaaaaa';

const match = (place: string): FlowMatchPlace => ({
  place,
  step: 'Add User to Group',
  part: 'value',
  field: 'Group',
  text: { before: 'to ', hit: GROUP_ID, after: ' now' },
});

const show = (count: number) => {
  const onOpen = vi.fn();
  const places = Array.from({ length: count }, (_, at) => match(String(at + 1)));
  render(<FlowRow row={rowFor(101, { places })} onOpen={onOpen} />);
  return onOpen;
};

describe('a row with matches', () => {
  it('marks only the match, under its step', () => {
    show(1);
    expect(screen.getByText('Step 1, Add User to Group')).toBeVisible();
    expect(screen.getByText(GROUP_ID).tagName).toBe('MARK');
    expect(screen.queryByRole('button', { name: /more/ })).not.toBeInTheDocument();
  });

  it('shows three, then the rest on a press that does not open the flow', async () => {
    const onOpen = show(5);
    expect(screen.getAllByText(GROUP_ID)).toHaveLength(3);
    const more = screen.getByRole('button', {
      name: `+2 more matches in ${rowFor(101).flow.name}`,
    });
    expect(screen.getByRole('button', { name: 'Open flow' })).not.toContainElement(more);
    await userEvent.click(more);
    expect(screen.getAllByText(GROUP_ID)).toHaveLength(5);
    expect(onOpen).not.toHaveBeenCalled();
  });
});

it('shows a passed value beside a match as its pill, which does nothing', () => {
  const places: FlowMatchPlace[] = [
    {
      ...match('3'),
      within: {
        kind: 'condition',
        left: { kind: 'passed', place: '2', name: 'Home Group ID' },
        word: 'is equal to',
        right: { before: '', hit: GROUP_ID, after: '' },
      },
    },
  ];
  render(<FlowRow row={rowFor(101, { places })} onOpen={vi.fn()} />);
  expect(screen.getByText('Home Group ID').parentElement).toHaveTextContent('Step 2Home Group ID');
  expect(screen.getAllByRole('button')).toHaveLength(1);
});

describe('SearchedGroup', () => {
  beforeEach(() => lookup.mockReset());

  it('names the group a whole id belongs to', () => {
    lookup.mockReturnValue({ status: 'hit', entity: { name: 'Finance Team' } });
    render(<SearchedGroup query={GROUP_ID} />);
    expect(screen.getByText(/This ID is the group/)).toHaveTextContent('Finance Team');
    expect(lookup).toHaveBeenCalledWith('group', GROUP_ID);
  });

  it.each(['miss', 'unknown'])('says nothing when the index answers %s', (status) => {
    lookup.mockReturnValue({ status });
    const { container } = render(<SearchedGroup query={GROUP_ID} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('looks nothing up for a word or part of an id', () => {
    render(<SearchedGroup query="00gFAKE1" />);
    expect(lookup).not.toHaveBeenCalled();
  });
});

describe('noMatchText', () => {
  const missWith = (unread: number[]) =>
    noMatchText({
      catalog: CATALOG,
      coverage: { failed: 0, unread, offUnread: [] },
      unreadFields: 0,
      list: { status: 'ready', catalog: CATALOG, refreshing: false },
      query: 'payroll',
      reading: false,
    }).description;

  it('says once what is kept back, and only when steps were searched', () => {
    expect(missWith([])?.match(/Request contents and keys are not searched\./g)).toHaveLength(1);
    expect(missWith([101])).toBeUndefined();
  });
});
