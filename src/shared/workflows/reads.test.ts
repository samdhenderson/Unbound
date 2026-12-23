import { describe, it, expect } from 'vitest';
import { parseWorkflowsRead } from './reads';

describe('parseWorkflowsRead', () => {
  it.each([
    { kind: 'org' },
    { kind: 'folders', orgId: 7 },
    { kind: 'folders', orgId: 7, path: '11.12.13' },
    { kind: 'projects' },
    { kind: 'projectParts', projectId: 50 },
    { kind: 'flows', folderId: 11 },
    { kind: 'flow', flowId: 101 },
    { kind: 'flowIds' },
    { kind: 'flowCounts' },
    { kind: 'connections', orgId: 7 },
  ])('accepts $kind', (read) => {
    expect(parseWorkflowsRead(read)).toEqual(read);
  });

  it.each([
    ['nothing', undefined],
    ['a path', '/app/api/org'],
    ['an unlisted kind', { kind: 'tables' }],
    ['a text id', { kind: 'flow', flowId: '101/run' }],
    ['a zero id', { kind: 'flow', flowId: 0 }],
    ['a negative id', { kind: 'flow', flowId: -1 }],
    ['a fractional id', { kind: 'flows', folderId: 1.5 }],
    ['an id past the safe range', { kind: 'flow', flowId: 2 ** 60 }],
    ['a flow read with no id', { kind: 'flow' }],
    ['a folder path that climbs', { kind: 'folders', orgId: 7, path: '11..12' }],
    ['a folder path carrying a query', { kind: 'folders', orgId: 7, path: '11&org_id=8' }],
    ['a project named by text', { kind: 'projectParts', projectId: '50/connector' }],
    ['a method', { kind: 'org', method: 'POST' }],
    ['a body', { kind: 'flow', flowId: 101, body: {} }],
  ])('refuses %s', (_case, read) => {
    expect(parseWorkflowsRead(read)).toBeNull();
  });
});
