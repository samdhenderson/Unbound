/**
 * The Home row that looks for a group's flows: offered only where a group page can answer, and
 * its press records the lookup before landing on the Rules pane.
 */
import type React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { EntityNavigation } from '../contexts/NavigationContext';
import type { SubjectRef, TaskRowView } from '../components/home/spine/taskRegistry';
import { fakeFlowsStore } from '../components/groups/detail/groupFlowsSection.fixtures';
import { FlowsStoreContext, type FlowsStore } from '../flows/flowsStore';
import type { HomeSubject } from './useHomeSubject';
import { useHomeTasks } from './useHomeTasks';

const ENG: SubjectRef = { kind: 'group', id: '00gFAKE0000000000001', name: 'Engineering' };

function setup(store: FlowsStore | undefined, subject: SubjectRef | null = null) {
  const nav: EntityNavigation = {
    navigateTo: vi.fn(),
    canNavigateTo: () => true,
    canDraftRule: () => true,
    canOpenUsersReport: () => true,
  };
  const home: HomeSubject = {
    subject,
    offer: null,
    moved: false,
    offerIsFree: true,
    facts: { loading: false, memberCount: null, groupType: null },
    use: vi.fn(),
    stop: vi.fn(),
  };
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <FlowsStoreContext.Provider value={store}>{children}</FlowsStoreContext.Provider>
  );
  const hook = renderHook(() => useHomeTasks({ nav, home }), { wrapper });
  act(() => hook.result.current.setKind('groups'));
  const row = () => hook.result.current.view.rows.find(({ id }) => id === 'flows');
  return { nav, row, ...hook };
}

describe('useHomeTasks, the flows row', () => {
  it('records the lookup once a group is picked, then opens its Rules pane', () => {
    const startGroupLookup = vi.fn();
    const { result, nav, row } = setup(fakeFlowsStore({ startGroupLookup }));
    act(() => result.current.press(row() as TaskRowView));
    expect(startGroupLookup).not.toHaveBeenCalled();
    act(() => result.current.pick({ kind: 'group', id: ENG.id, name: ENG.name }));
    expect(startGroupLookup).toHaveBeenCalledOnce();
    expect(nav.navigateTo).toHaveBeenCalledWith({ type: 'group', id: ENG.id, pane: 'rules' });
  });

  it('records the lookup on a press when a group is already in use', () => {
    const startGroupLookup = vi.fn();
    const { result, nav, row } = setup(fakeFlowsStore({ startGroupLookup }), ENG);
    act(() => result.current.press(row() as TaskRowView));
    expect(startGroupLookup).toHaveBeenCalledOnce();
    expect(nav.navigateTo).toHaveBeenCalledWith({ type: 'group', id: ENG.id, pane: 'rules' });
  });

  it('is not offered without a Flows store, or on an org with no Workflows address', () => {
    expect(setup(undefined).row()).toBeUndefined();
    expect(setup(fakeFlowsStore({ tab: { status: 'unsupported' } })).row()).toBeUndefined();
  });
});
