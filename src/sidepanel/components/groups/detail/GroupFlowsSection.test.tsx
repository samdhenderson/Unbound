/**
 * When the Flows card shows, what it may claim from partial reads, and what its presses ask for.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import GroupFlowsSection from './GroupFlowsSection';
import { FlowsStoreContext, type FlowsStore } from '../../../flows/flowsStore';
import {
  ALL_READ,
  fakeFlowsStore,
  GROUP_ID,
  listed,
  NONE_HOLD,
  ONE_FAILED,
  ONE_READ,
} from './groupFlowsSection.fixtures';

const show = (over: Partial<FlowsStore> = {}) =>
  render(
    <FlowsStoreContext.Provider value={fakeFlowsStore(over)}>
      <GroupFlowsSection groupId={GROUP_ID} />
    </FlowsStoreContext.Provider>,
  );

/** Every flow read and none holding the id, but one field of one flow could not be read. */
const UNREAD_FIELD = new Map(NONE_HOLD).set(13, {
  status: 'read',
  content: {
    flowId: 13,
    order: null,
    steps: [
      {
        key: 's1',
        name: 'Raw Request',
        app: 'Okta',
        connectionId: null,
        fields: [{ key: 'body', label: 'Body', value: { kind: 'unrecognised' } }],
      },
    ],
  },
});

const reloading = (
  over: Partial<Extract<FlowsStore['list'], { status: 'ready' }>>,
): FlowsStore['list'] => ({ ...listed(), ...over }) as FlowsStore['list'];

const NONE_LINE = 'No flow step references this group by id.';
const LIMIT_LINE = /a flow that looks a group up is not listed/;

describe('GroupFlowsSection', () => {
  it('is absent without a provider', () => {
    const { container } = render(<GroupFlowsSection groupId={GROUP_ID} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('is absent with no Workflows tab, unless the reader came looking', () => {
    const { container } = show({ tab: { status: 'none' } });
    expect(container).toBeEmptyDOMElement();
  });

  it('is absent on an org with no known Workflows address, even from Home', () => {
    const { container } = show({ tab: { status: 'unsupported' }, groupLookup: true });
    expect(container).toBeEmptyDOMElement();
  });

  it('offers to open Workflows when the reader came looking and there is no tab', async () => {
    const openWorkflows = vi.fn();
    show({ tab: { status: 'none' }, groupLookup: true, openWorkflows });
    expect(screen.getByText('No Workflows tab')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open Workflows' }));
    expect(openWorkflows).toHaveBeenCalledOnce();
  });

  it('offers sign-in when the Workflows session ended', async () => {
    const openWorkflows = vi.fn();
    show({ tab: { status: 'signed-out', tabId: 1 }, openWorkflows });
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(openWorkflows).toHaveBeenCalledOnce();
  });

  it.each([
    ['unlisted', {}],
    ['listed and unread', { list: listed() }],
  ])('reads only on a press when %s', async (_name, over: Partial<FlowsStore>) => {
    const readAll = vi.fn(async () => {});
    show({ ...over, readAll });
    expect(readAll).not.toHaveBeenCalled();
    expect(screen.getByText('Not read')).toBeInTheDocument();
    expect(screen.queryByText(NONE_LINE)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Read flows/ }));
    expect(readAll).toHaveBeenCalledOnce();
  });

  it('counts the matches once every flow is read, and opens one', async () => {
    const openFlow = vi.fn();
    show({ list: listed(), contents: ALL_READ, openFlow });
    expect(screen.getByRole('heading', { name: /in a step \(2\)/ })).toBeInTheDocument();
    expect(screen.getByText(LIMIT_LINE)).toBeInTheDocument();
    expect(screen.queryByText('Unrelated report')).not.toBeInTheDocument();
    // Either match: the row's own order and accessible name belong to the list.
    const [first] = screen.getAllByRole('button', { name: /Sales starter|Nightly|Open flow/ });
    await userEvent.click(first);
    expect(openFlow).toHaveBeenCalledOnce();
  });

  it('says none only when every flow is read', () => {
    show({ list: listed(), contents: NONE_HOLD });
    expect(screen.getByText(NONE_LINE)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /in a step \(0\)/ })).toBeInTheDocument();
    expect(screen.getByText(LIMIT_LINE)).toBeInTheDocument();
  });

  it('limits the count and "none" to flows that are on until the off ones are read', async () => {
    const readAll = vi.fn(async () => {});
    const on = (contents: typeof ALL_READ) => new Map([...contents].filter(([id]) => id !== 12));
    const { unmount } = show({ list: listed(), contents: on(ALL_READ), readAll });
    expect(screen.getByRole('heading', { name: /in a step \(1 on\)/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Read off flows/ }));
    expect(readAll).toHaveBeenCalledWith({ includeOff: true });
    unmount();

    show({ list: listed(), contents: on(NONE_HOLD) });
    expect(screen.queryByText(NONE_LINE)).not.toBeInTheDocument();
    expect(screen.getByText(/No step in a flow that is on/)).toBeInTheDocument();
  });

  it.each([
    ['a flow failed', { list: listed(), contents: ONE_FAILED }],
    ['flows are unread', { list: listed(), contents: ONE_READ }],
    [
      'the read is still going',
      { list: listed(), contents: NONE_HOLD, readingAll: { done: 3, total: 3 } },
    ],
    [
      'a folder failed',
      {
        list: listed({ complete: false, failedFolders: new Map([[2, { code: 'forbidden' }]]) }),
        contents: NONE_HOLD,
      },
    ],
    [
      'the org-wide list did not load',
      { list: listed({ complete: false, unlistedFlowIds: null }), contents: NONE_HOLD },
    ],
    [
      'a flow is in no folder',
      { list: listed({ complete: false, unlistedFlowIds: [99] }), contents: NONE_HOLD },
    ],
    [
      'a folder listed a flow Workflows does not count',
      { list: listed({ complete: false, unlistedFlowIds: [] }), contents: NONE_HOLD },
    ],
    [
      'a read flow holds a field the panel does not read',
      { list: listed(), contents: UNREAD_FIELD },
    ],
    ['the list is reloading', { list: reloading({ refreshing: true }), contents: NONE_HOLD }],
    [
      'the last reload failed',
      {
        list: reloading({ refreshFailure: { code: 'server', status: 503 } }),
        contents: NONE_HOLD,
      },
    ],
  ])('states no count and no "none" while %s', (_name, over: Partial<FlowsStore>) => {
    show(over);
    expect(
      screen.getByRole('heading', { name: 'References this group in a step' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(NONE_LINE)).not.toBeInTheDocument();
    expect(screen.getByText(LIMIT_LINE)).toBeInTheDocument();
  });

  it('says why there is no count: fields not read, or flows not read', () => {
    const { unmount } = show({ list: listed(), contents: UNREAD_FIELD });
    expect(screen.getByText('1 flow holds a field the panel does not read.')).toBeInTheDocument();
    unmount();
    show({ list: listed(), contents: ONE_READ });
    expect(screen.getByText('Read 1 of 2 flows.')).toBeInTheDocument();
  });

  it('names what a lookup by id cannot find', () => {
    show({ list: listed(), contents: NONE_HOLD });
    expect(
      screen.getByText(/keeps the id in a table or chooses the group while it runs/),
    ).toBeInTheDocument();
  });

  it('retries the flows that did not load', async () => {
    const readAll = vi.fn(async () => {});
    show({ list: listed(), contents: ONE_FAILED, readAll });
    expect(screen.getByText('1 of 3 flows did not load.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(readAll).toHaveBeenCalledOnce();
  });

  it('offers a retry after the Workflows session came back', async () => {
    const readAll = vi.fn(async () => {});
    show({ list: { status: 'failed', failure: { code: 'session-expired' } }, readAll });
    expect(screen.getByRole('alert')).toHaveTextContent('Your Workflows session ended.');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(readAll).toHaveBeenCalledOnce();
  });
});
