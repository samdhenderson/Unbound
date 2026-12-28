import { describe, it, expect } from 'vitest';
import { appLabel, cardLabel, cardOfAddress, cardOfPreview, isIfElse } from './cardIdentity';

// Addresses, modules and method names here were read from a live org's Workflows console.
describe('cardIdentity', () => {
  it.each([
    ['control', 'callable', 'Helper Flow'],
    ['control', 'if', 'If/Else'],
    ['control', 'spawn', 'Call Flow'],
    ['control', 'continueIf', 'Continue If'],
    ['list', 'each', 'For Each'],
    ['okta', 'addNewUserToGroup', 'Add User to Group'],
    ['okta', 'removeUserFromGroup', 'Remove User from Group'],
    ['okta', 'getUsersGroups', 'Get Users Groups'],
    ['stash', 'searchRows2', 'Search Rows'],
    ['control', 'branch', 'If/ElseIf'],
    ['control', 'tryCatch', 'If Error'],
    ['control', 'let', 'Assign'],
    ['crypto', 'sha1', 'SHA1'],
    ['crypto', 'sha256', 'SHA256'],
    ['object', 'each', 'For Each'],
  ])('labels %s %s as the console does', (module, method, label) => {
    expect(cardLabel(module, method)).toBe(label);
  });

  it('leaves a custom card name as it was written', () => {
    expect(cardLabel('larkspur_hr', 'sync_worker_v2')).toBe('sync_worker_v2');
  });

  it('reads the app from an address, and Tables for a table card', () => {
    expect(cardOfAddress('root:channels:http:okta:1.0.741:readUser').app).toBe('Okta');
    expect(cardOfAddress('root:channels:http:stash:0.7.148:searchRows2').app).toBe('Tables');
    expect(cardOfAddress('root:kernel:list:0.0.1:reduce').app).toBeNull();
  });

  it('gives a built-in card no app, whatever its module is called', () => {
    expect(cardOfPreview('somethingNew', 'run', true).app).toBeNull();
    expect(cardOfPreview('slack', 'sendMessage', false).app).toBe('Slack');
  });

  it('names the same app from a list, an address and a connection', () => {
    expect(cardOfPreview('okta', 'readUser', false).app).toBe(appLabel('okta'));
  });

  it('knows the If/Else from other control cards', () => {
    expect(isIfElse('root:kernel:control:0.0.1:if')).toBe(true);
    expect(isIfElse('root:kernel:control:0.0.1:continueIf')).toBe(false);
  });
});
