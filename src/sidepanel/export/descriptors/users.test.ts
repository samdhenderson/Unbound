/**
 * @module sidepanel/export/descriptors/users.test
 * @description Unit coverage for the Users descriptors — the whole-org export
 * and its selection-scoped sibling, which must share the column catalog and the
 * schema exactly (the row set is scoped; the columns are not).
 */
import { describe, it, expect } from 'vitest';
import { buildExportEndpoint } from '../endpoint';
import { usersDescriptor, selectedUsersDescriptor } from './users';
import { userColumns, exportUserSchema } from '../columns/userColumns';

describe('usersDescriptor', () => {
  it('declares stable identity and the whole-org endpoint', () => {
    expect(usersDescriptor.id).toBe('users');
    expect(usersDescriptor.context.kind).toBe('whole-org');
    expect(usersDescriptor.endpoint).toBe('/api/v1/users');
  });
});

describe('selectedUsersDescriptor', () => {
  it('has its own stable registry id', () => {
    expect(selectedUsersDescriptor.id).toBe('users-selected');
  });

  it('scopes to the ticked users and fetches one entity per tick', () => {
    const { context } = selectedUsersDescriptor;
    if (context.kind !== 'from-selection') throw new Error('expected from-selection context');

    expect(context.kinds).toEqual(['user']);
    expect(context.rows).toBe('entity');
    expect(context.endpoint({ kind: 'user', id: '00uFAKE1' })).toBe('/api/v1/users/00uFAKE1');
  });

  it('adds no column catalog of its own', () => {
    expect(selectedUsersDescriptor.columnCatalog).toBe(userColumns);
    expect(selectedUsersDescriptor.schema).toBe(exportUserSchema);
  });

  it('offers no filter box, so it cannot ship fewer rows than were ticked', () => {
    expect(selectedUsersDescriptor.filter.kind).toBe('none');
  });
});

/**
 * An id is untrusted input: one holding `/` must stay a single encoded
 * segment, or it addresses a different endpoint than the export names.
 */
describe('hostile ids reach the request as one encoded segment', () => {
  it('encodes the ticked user id', () => {
    expect(
      buildExportEndpoint(selectedUsersDescriptor, {
        selectionRef: { kind: 'user', id: 'x/lifecycle/deactivate' },
      }),
    ).toBe('/api/v1/users/x%2Flifecycle%2Fdeactivate');
  });
});

describe('password provider columns', () => {
  const column = (id: string) => userColumns.find((c) => c.id === id);
  const row = exportUserSchema.parse({
    id: '00uFAKE1',
    credentials: {
      password: {},
      recovery_question: { question: 'Pet?' },
      provider: { type: 'ACTIVE_DIRECTORY', name: 'corp.example.com' },
    },
  });

  it('are off by default and read the raw provider fields', () => {
    expect(column('passwordProviderType')).toMatchObject({
      label: 'Password provider type',
      defaultEnabled: false,
    });
    expect(column('passwordProviderName')).toMatchObject({
      label: 'Password provider name',
      defaultEnabled: false,
    });
    expect(column('passwordProviderType')?.accessor(row)).toBe('ACTIVE_DIRECTORY');
    expect(column('passwordProviderName')?.accessor(row)).toBe('corp.example.com');
  });

  it('are empty, not throwing, when the row carries no provider', () => {
    const bare = exportUserSchema.parse({ id: '00uFAKE2' });
    expect(column('passwordProviderType')?.accessor(bare)).toBeUndefined();
  });

  it('keep the provider through the row schema and drop the rest of credentials', () => {
    expect(row.credentials).toEqual({
      provider: { type: 'ACTIVE_DIRECTORY', name: 'corp.example.com' },
    });
  });
});
