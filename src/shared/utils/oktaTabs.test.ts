import { describe, it, expect, vi } from 'vitest';
import { findWorkflowsTab, isSleepingTab, pickOktaTab } from './oktaTabs';

const tab = (id: number, url: string | undefined, extra: Partial<chrome.tabs.Tab> = {}) =>
  ({ id, url, active: false, ...extra }) as chrome.tabs.Tab;

const ACME = 'https://acme.okta.com';
const OTHER = 'https://other.okta.com';
const WORKFLOWS = 'https://acme.workflows.okta.com/app/folders';
const inUse = { tabId: 1, orgKey: ACME };

describe('pickOktaTab', () => {
  it('takes the Okta tab in front over the one in use', () => {
    const tabs = [
      tab(1, `${ACME}/admin`, { lastAccessed: 9 }),
      tab(2, `${OTHER}/admin`, { active: true }),
    ];
    expect(pickOktaTab(tabs, inUse)?.id).toBe(2);
  });

  it('keeps the tab in use over a more recently viewed one while another site is in front', () => {
    const tabs = [
      tab(3, undefined, { active: true }),
      tab(2, `${OTHER}/admin`, { lastAccessed: 9 }),
      tab(1, `${ACME}/admin`, { lastAccessed: 1 }),
    ];
    expect(pickOktaTab(tabs, inUse)?.id).toBe(1);
  });

  it('takes the most recently viewed tab when none is in use or the one in use closed', () => {
    const tabs = [
      tab(2, `${ACME}/admin`, { lastAccessed: 5 }),
      tab(3, `${OTHER}/admin`, { lastAccessed: 9 }),
    ];
    expect(pickOktaTab(tabs, null)?.id).toBe(3);
    expect(pickOktaTab(tabs, inUse)?.id).toBe(3);
  });

  it('takes the first tab when Chrome reports no viewing times', () => {
    const tabs = [tab(5, `${ACME}/admin`), tab(6, `${OTHER}/admin`)];
    expect(pickOktaTab(tabs, null)?.id).toBe(5);
  });

  it('never picks a Workflows tab, even in front', () => {
    const front = tab(4, WORKFLOWS, { active: true, lastAccessed: 99 });
    expect(pickOktaTab([front], null)).toBeNull();
    expect(pickOktaTab([front, tab(2, `${ACME}/admin`)], null)?.id).toBe(2);
  });

  it('passes over an Okta help page, in front or viewed more recently', () => {
    const help = 'https://help.okta.com/article';
    const org = tab(2, `${ACME}/admin`, { lastAccessed: 1 });
    expect(pickOktaTab([tab(4, help, { active: true }), org], null)?.id).toBe(2);
    expect(pickOktaTab([tab(4, help, { lastAccessed: 9 }), org], null)?.id).toBe(2);
  });

  it('lets only the same org stand in while the tab in use is open but off Okta', () => {
    const left = tab(1, WORKFLOWS, { active: true });
    const other = tab(2, `${OTHER}/admin`, { lastAccessed: 9 });
    expect(pickOktaTab([left, other], inUse)).toBeNull();
    const admin = tab(3, 'https://acme-admin.okta.com/admin', { lastAccessed: 1 });
    expect(pickOktaTab([left, other, admin], inUse)?.id).toBe(3);
  });
});

describe('isSleepingTab', () => {
  it('is true only for an unloaded tab that is not in front', () => {
    expect(isSleepingTab(tab(1, ACME, { discarded: true }))).toBe(true);
    expect(isSleepingTab(tab(1, ACME, { status: 'unloaded' }))).toBe(true);
    expect(isSleepingTab(tab(1, ACME, { discarded: true, active: true }))).toBe(false);
    expect(isSleepingTab(tab(1, ACME, { discarded: false, status: 'complete' }))).toBe(false);
  });
});

describe('findWorkflowsTab', () => {
  it('finds the tab on the org’s exact Workflows host in the current window', async () => {
    chrome.tabs.query = vi
      .fn()
      .mockResolvedValue([
        tab(1, 'https://other.workflows.okta.com/app/folders', { active: true }),
        tab(2, `${ACME}/admin`),
        tab(3, WORKFLOWS, { lastAccessed: 1 }),
        tab(4, WORKFLOWS, { lastAccessed: 2 }),
        tab(5, undefined),
      ]);

    expect((await findWorkflowsTab('https://acme-admin.okta.com'))?.id).toBe(4);
    expect(chrome.tabs.query).toHaveBeenCalledWith({ currentWindow: true });
    expect(await findWorkflowsTab('https://third.okta.com')).toBeNull();
  });

  it('answers null without looking for an org with no known Workflows address', async () => {
    chrome.tabs.query = vi.fn();
    expect(await findWorkflowsTab('https://acme.oktapreview.com')).toBeNull();
    expect(chrome.tabs.query).not.toHaveBeenCalled();
  });
});
