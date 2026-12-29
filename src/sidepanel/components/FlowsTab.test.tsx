/**
 * The Flows section over a stubbed store: opening a flow and coming back, a flow asked for from
 * another section, and what each state may claim about the list and about a search.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { withAddressBar } from '../../test/harness/addressBar';
import { useAppRefresh } from '../hooks/useRefreshSubject';
import { FlowsStoreContext, type FlowsCatalog, type FlowsStore } from '../flows/flowsStore';
import {
  CATALOG,
  CONTENTS,
  SALES_GROUP_ID,
  longCatalog,
  makeFlowsStore,
} from './flows/flowsListFixtures';

vi.mock('./flows/FlowDetailView', () => ({
  default: ({ flowId, onOpenFlow }: { flowId: number; onOpenFlow: (id: number) => void }) => (
    <div>
      <p>Page of flow {flowId}</p>
      <a
        href="#104"
        onClick={(event) => {
          event.preventDefault();
          onOpenFlow(104);
        }}
      >
        Called flow
      </a>
    </div>
  ),
}));

import FlowsTab from './FlowsTab';

const ORIGIN = 'https://example.okta.com';

const tree = (over: Partial<FlowsStore> = {}, oktaOrigin: string | null = ORIGIN) =>
  withAddressBar(
    'flows',
    <FlowsStoreContext.Provider value={makeFlowsStore(over)}>
      <FlowsTab isActive oktaOrigin={oktaOrigin} />
    </FlowsStoreContext.Provider>,
  );

const listed = (catalog: Partial<FlowsCatalog>): FlowsStore['list'] => ({
  status: 'ready',
  catalog: { ...CATALOG, ...catalog },
  refreshing: false,
});

const count = () => screen.getByTestId('flows-count-line');
const search = (text: string) => userEvent.type(screen.getByRole('searchbox'), text);
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
/** Open folders from the top down to the one that holds a flow. */
const openFolders = async (...names: string[]) => {
  for (const name of names) await press(name);
};
const openNamed = (name: string) => screen.getByRole('button', { description: name });

describe('moving between the list and a flow', () => {
  it('opens a row, then returns to the same search with focus on the row', async () => {
    render(tree());
    await search('welcome');
    await waitFor(() => expect(count()).toHaveTextContent('Showing 2 of 4'));
    await userEvent.click(openNamed('Post welcome message'));

    expect(screen.getByText('Page of flow 104')).toBeVisible();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Post welcome message');
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Flows' }));
    expect(screen.queryByText('Page of flow 104')).not.toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toHaveValue('welcome');
    expect(openNamed('Post welcome message')).toHaveFocus();
  });

  it('opens a flow from another flow’s page', async () => {
    render(tree());
    await openFolders('People Ops', 'Onboarding', 'Sales');
    await userEvent.click(openNamed('Sales starter access'));
    await userEvent.click(screen.getByRole('link', { name: 'Called flow' }));
    expect(screen.getByText('Page of flow 104')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Sales starter access' })).toBeInTheDocument();
  });

  it('holds a flow asked for elsewhere until the list has loaded', () => {
    const clearRequestedFlow = vi.fn();
    const asked = { requestedFlowId: 101, clearRequestedFlow };
    const { rerender } = render(
      tree({ ...asked, list: { status: 'loading', foldersRead: 1, foldersKnown: 5 } }),
    );
    expect(clearRequestedFlow).not.toHaveBeenCalled();

    rerender(tree(asked));
    expect(screen.getByText('Page of flow 101')).toBeVisible();
    expect(clearRequestedFlow).toHaveBeenCalled();
  });

  it('starts over in another org, and keeps the open flow when the connection drops', async () => {
    const { rerender } = render(tree());
    await openFolders('People Ops', 'Onboarding', 'Sales');
    await userEvent.click(openNamed('Sales starter access'));

    rerender(tree({}, null));
    expect(screen.getByText('Page of flow 101')).toBeVisible();

    rerender(tree({}, 'https://other.okta.com'));
    expect(screen.queryByText('Page of flow 101')).not.toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toBeVisible();
  });

  it('answers the panel’s refresh by listing again', async () => {
    const loadList = vi.fn(async () => {});
    const Refresh = () => {
      const { subjectName, refresh } = useAppRefresh(() => {});
      return (
        <a
          href="#refresh"
          onClick={(event) => {
            event.preventDefault();
            refresh();
          }}
        >
          Refresh {subjectName}
        </a>
      );
    };
    render(
      <>
        <Refresh />
        {tree({ loadList })}
      </>,
    );
    await userEvent.click(screen.getByRole('link', { name: 'Refresh the flows list' }));
    expect(loadList).toHaveBeenCalledOnce();
  });
});

describe('before there is a list', () => {
  const idle: FlowsStore['list'] = { status: 'idle' };

  it('reads nothing until asked', async () => {
    const loadList = vi.fn(async () => {});
    render(tree({ list: idle, loadList }));
    expect(loadList).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Load Flows' }));
    expect(loadList).toHaveBeenCalledOnce();
  });

  it.each([
    [{ status: 'none' }, 'No Workflows tab in this window', 'Open Workflows'],
    [{ status: 'signed-out', tabId: 2 }, 'Your Workflows session ended', 'Sign in'],
  ] as const)('offers the one step for a tab that is %o', async (tab, title, action) => {
    const openWorkflows = vi.fn();
    render(tree({ list: idle, tab, openWorkflows }));
    expect(screen.getByRole('heading', { name: title })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Load Flows' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: action }));
    expect(openWorkflows).toHaveBeenCalledOnce();
  });

  it('says an unsupported org is not read, and claims nothing about an org it cannot see', () => {
    const { rerender } = render(tree({ list: idle, tab: { status: 'unsupported' } }));
    expect(screen.getByRole('heading', { name: 'Flows are not read for this org' })).toBeVisible();

    rerender(tree({ list: idle, tab: { status: 'unsupported' } }, null));
    expect(screen.queryByText('Flows are not read for this org')).not.toBeInTheDocument();
  });

  it('offers a retry only for a failure a retry can change', () => {
    const { rerender } = render(
      tree({ list: { status: 'failed', failure: { code: 'server', status: 503 } } }),
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Okta returned a server error (503).');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeVisible();

    rerender(tree({ list: { status: 'failed', failure: { code: 'unreadable' } } }));
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  });
});

it('keeps the list a failed reload could not replace, and says so', async () => {
  const loadList = vi.fn(async () => {});
  const failed = { ...listed({}), refreshFailure: { code: 'server', status: 503 } } as const;
  render(tree({ list: failed, loadList }));
  expect(screen.getByRole('alert')).toHaveTextContent('The flows did not reload.');
  expect(count()).toHaveTextContent('Showing 4 of 4');
  await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(loadList).toHaveBeenCalledOnce();
});

describe('an incomplete list', () => {
  it('counts the missing flows, and never states a plain miss', async () => {
    render(
      tree({
        contents: CONTENTS,
        list: listed({
          complete: false,
          unlistedFlowIds: [201],
          failedFolders: new Map([[2, { code: 'server', status: 503 }]]),
        }),
      }),
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      '1 of 5 folders did not load: People Ops › Onboarding.',
    );
    expect(count()).toHaveTextContent('Showing 4 of 5');
    await search('payroll');
    expect(
      await screen.findByRole('heading', { name: 'No match in the flows that loaded' }),
    ).toBeVisible();
  });

  it('says so when every folder answered and flows are still missing', () => {
    render(tree({ list: listed({ complete: false, unlistedFlowIds: [201, 202] }) }));
    expect(screen.getByText(/^2 flows are missing from this list\./)).toBeVisible();
  });

  it('withholds the total when Workflows gave no count to check by', () => {
    render(tree({ list: listed({ complete: false, unlistedFlowIds: null }) }));
    expect(count()).toHaveTextContent(/^Showing 4$/);
    expect(screen.getByText(/did not return the count/)).toBeVisible();
  });
});

describe('searching inside steps', () => {
  it('asks to read only while there is a search, at its real cost', async () => {
    const readAll = vi.fn(async () => {});
    render(tree({ readAll, contents: new Map([...CONTENTS].slice(0, 1)) }));
    expect(screen.queryByText('Inside steps')).not.toBeInTheDocument();

    await search('payroll');
    expect(await screen.findByRole('heading', { name: 'No match in the flow list' })).toBeVisible();
    const read = screen.getByRole('button', { name: /Read flows/ });
    expect(read).toHaveTextContent('2 requests');
    await userEvent.click(read);
    expect(readAll).toHaveBeenCalledOnce();
  });

  it('says off flows were not read, claims no plain miss, and reads them on a press', async () => {
    const readAll = vi.fn(async () => {});
    const contents = new Map([...CONTENTS].filter(([id]) => id !== 102));
    render(tree({ readAll, contents }));
    await search('payroll');
    expect(await screen.findByRole('heading', { name: 'No match in what was read' })).toBeVisible();
    expect(screen.getByText('1 flow that is off was not read.')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: /Read off flows/ }));
    expect(readAll).toHaveBeenCalledWith({ includeOff: true });
  });

  it('withholds the total while the flows are being read', async () => {
    render(tree({ readingAll: { done: 1, total: 4 } }));
    await search('payroll');
    expect(await screen.findByRole('heading', { name: 'No match so far' })).toBeVisible();
    expect(count()).toHaveTextContent(/^Showing 0$/);
    expect(screen.queryByRole('button', { name: /Read flows/ })).not.toBeInTheDocument();
  });

  it('names the step of a match and marks the text it matched', async () => {
    render(tree({ contents: CONTENTS }));
    await search(SALES_GROUP_ID);
    await waitFor(() => expect(count()).toHaveTextContent('Showing 2 of 4'));
    expect(screen.getAllByText('In Add User to Group')).toHaveLength(2);
    const marked = screen.getAllByText(SALES_GROUP_ID);
    expect(marked.map(({ tagName }) => tagName)).toEqual(['MARK', 'MARK']);
  });

  it('says what a search left out when it did match', async () => {
    render(tree({ contents: CONTENTS, list: listed({ connectionsFailed: true }) }));
    expect(screen.queryByText(/are not searched/)).not.toBeInTheDocument();
    await search('sales');
    expect(await screen.findByText(/Connection names did not load/)).toBeVisible();
    expect(screen.getAllByRole('button', { name: 'Open flow' }).length).toBeGreaterThan(0);
  });

  it('states no plain miss from a list that is reloading or did not reload', async () => {
    const { rerender } = render(
      tree({ contents: CONTENTS, list: { ...listed({}), refreshing: true } as FlowsStore['list'] }),
    );
    await search('payroll');
    expect(await screen.findByRole('heading', { name: 'No match so far' })).toBeVisible();

    const failure = { refreshFailure: { code: 'server', status: 503 } };
    rerender(
      tree({ contents: CONTENTS, list: { ...listed({}), ...failure } as FlowsStore['list'] }),
    );
    expect(
      screen.getByRole('heading', { name: 'No match in the flows that loaded' }),
    ).toBeVisible();
  });

  it('says which flows were not searched when some did not load', async () => {
    const readAll = vi.fn(async () => {});
    const contents = new Map(CONTENTS).set(103, {
      status: 'failed',
      failure: { code: 'server', status: 503 },
    });
    render(tree({ contents, readAll }));
    await search('payroll');
    expect(await screen.findByRole('alert')).toHaveTextContent('1 of 4 flows did not load.');
    expect(
      screen.getByRole('heading', { name: 'No match in the flows that loaded' }),
    ).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(readAll).toHaveBeenCalledOnce();
  });

  it('states a miss once everything is read, with what a search leaves out', async () => {
    render(tree({ contents: CONTENTS, list: listed({ connectionsFailed: true }) }));
    await search('payroll');
    expect(await screen.findByRole('heading', { name: 'No matching flows' })).toBeVisible();
    expect(
      screen.getByText(
        'Request contents and keys are not searched. Table names and values chosen while a flow runs are not searched. Connection names did not load, so they are not searched.',
      ),
    ).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Clear search and filters' }));
    await waitFor(() => expect(count()).toHaveTextContent('Showing 4 of 4'));
  });
});

it('mounts a long list a page at a time', async () => {
  render(tree({ list: listed(longCatalog(120)) }));
  await press('All flows');
  expect(count()).toHaveTextContent('Showing 120 of 120');
  expect(screen.getAllByRole('button', { name: 'Open flow' })).toHaveLength(50);
  await userEvent.click(screen.getByRole('button', { name: 'Load more (+50)' }));
  expect(screen.getAllByRole('button', { name: 'Open flow' })).toHaveLength(100);
});

describe('folders', () => {
  it('opens a folder in place, and keeps it open behind a flow’s page', async () => {
    render(tree());
    expect(screen.queryByRole('button', { name: 'Open flow' })).not.toBeInTheDocument();
    await openFolders('People Ops', 'Onboarding', 'Sales');
    await userEvent.click(openNamed('Sales starter access'));
    await press('Flows');
    expect(openNamed('Sales starter access')).toHaveFocus();
  });

  it('opening a folder does not send a long list back to its first rows', async () => {
    render(tree({ list: listed(longCatalog(120)) }));
    await openFolders('People Ops', 'Onboarding', 'Sales');
    await press('Load more (+50)');
    await press(/^Load more/);
    const mounted = screen.getAllByRole('button', { name: 'Open flow' }).length;
    await press('Shared');
    expect(mounted).toBe(120);
    expect(screen.getAllByRole('button', { name: 'Open flow' })).toHaveLength(mounted);
  });

  it('narrows to one folder from its row, and back from the chip', async () => {
    render(tree());
    await openFolders('People Ops', 'Onboarding');
    await press('Only this folder, Onboarding');
    // The button is gone: focus is on the folder it narrowed to.
    expect(screen.getByRole('button', { name: 'Onboarding' })).toHaveFocus();
    expect(count()).toHaveTextContent('Showing 2 of 4');
    expect(screen.queryByRole('button', { name: 'Shared' })).not.toBeInTheDocument();
    await press('Remove Folder: People Ops › Onboarding');
    expect(screen.getByRole('button', { name: 'Filters' })).toHaveFocus();
    expect(count()).toHaveTextContent('Showing 4 of 4');
    expect(screen.getByRole('button', { name: 'Shared' })).toBeVisible();
  });

  it('puts search matches under their folder’s full path', async () => {
    render(tree());
    await search('starter');
    expect(
      await screen.findByRole('heading', { name: 'People Ops › Onboarding › Sales' }),
    ).toBeVisible();
    expect(openNamed('Sales starter access')).toBeVisible();
  });

  it('states no count for a folder with something missing under it', () => {
    const failedFolders = new Map([[3, { code: 'server', status: 503 } as const]]);
    render(tree({ list: listed({ complete: false, failedFolders }) }));
    const row = screen.getByRole('button', { name: 'People Ops' }).closest('li');
    expect(row).toHaveTextContent('Not all loaded');
    expect(screen.getByRole('button', { name: 'Shared' }).closest('li')).toHaveTextContent('1');
  });
});

describe('the view', () => {
  it('stores the choice, and starts from a stored one', async () => {
    const { unmount } = render(tree());
    await press('All flows');
    expect(chrome.storage.local.set).toHaveBeenCalledWith({ okta_unbound_flows_layout: 'all' });
    unmount();

    vi.mocked(chrome.storage.local.get).mockImplementationOnce(((
      _keys: string[],
      done: (stored: Record<string, unknown>) => void,
    ) => done({ okta_unbound_flows_layout: 'all' })) as typeof chrome.storage.local.get);
    render(tree());
    expect(screen.getByRole('button', { name: 'All flows' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getAllByRole('button', { name: 'Open flow' })).toHaveLength(4);
  });
});

describe('filters', () => {
  it('applies several apps at once, only when asked, and says so on a chip', async () => {
    render(tree());
    await press('Filters');
    await press(/^Apps/);
    const dialog = screen.getByRole('dialog', { name: 'Apps' });
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Slack' }));
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'Jira' }));
    expect(count()).toHaveTextContent('Showing 4 of 4');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Show 2 flows' }));
    expect(count()).toHaveTextContent('Showing 2 of 4');

    await press('Filters, 1 applied');
    await press('Remove Apps: Slack or Jira');
    expect(count()).toHaveTextContent('Showing 4 of 4');
  });

  it('drops ticks that were not applied', async () => {
    render(tree());
    await press('Filters');
    await press(/^Apps/);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Slack' }));
    await userEvent.keyboard('{Escape}');
    expect(count()).toHaveTextContent('Showing 4 of 4');
    // Escape closed the picker and left the card open.
    await press(/^Apps/);
    expect(screen.getByRole('checkbox', { name: 'Slack' })).not.toBeChecked();
  });

  it('finds a folder by its path and filters by it', async () => {
    render(tree());
    await press('Filters');
    await press(/^Folder Any/);
    const dialog = screen.getByRole('dialog', { name: 'Folder' });
    await userEvent.type(within(dialog).getByRole('searchbox'), 'onboarding › sales');
    await userEvent.click(within(dialog).getByRole('button', { name: /^Sales/ }));
    expect(count()).toHaveTextContent('Showing 2 of 4');
  });

  it('stands a zero down only when every flow was listed', async () => {
    const { rerender } = render(tree());
    await press('Filters');
    expect(screen.getByRole('button', { name: 'Connector (0)' })).toBeDisabled();
    rerender(tree({ list: listed({ complete: false, unlistedFlowIds: [201] }) }));
    expect(screen.getByRole('button', { name: 'Connector (0)' })).toBeEnabled();
    expect(screen.getByText('Counts cover the 4 flows that loaded.')).toBeVisible();
  });

  it('states no counts while a search is still reading steps', async () => {
    render(tree({ readingAll: { done: 1, total: 4 } }));
    await press('Filters');
    await search('sales');
    expect(await screen.findByRole('button', { name: 'Helper' })).toBeVisible();
  });
});
