/**
 * @module sidepanel/components/groups/detail/GroupSourceBlock
 * @description Where an app group comes from: its source app and directory fields, as label and
 * value rows, plus the one edge Okta cannot see past (nested directory groups).
 * @see docs/features.md
 */
import React from 'react';
import { CopyButton, Skeleton } from '../../shared';
import type { GroupSourceApp } from './useGroupSourceApp';
import type { GroupDirectoryProfile } from '../../../../shared/schemas/okta';

interface GroupSourceBlockProps {
  /** The app group's source and directory read. */
  sourceApp: GroupSourceApp;
}

/** One label and value row. */
const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <>
    <dt className="text-xs font-medium text-neutral-600">{label}</dt>
    <dd className="min-w-0 break-words text-sm text-neutral-900">{children}</dd>
  </>
);

/** A directory identifier, set as code. */
const Code: React.FC<{ children: string }> = ({ children }) => (
  <code className="break-all font-mono text-xs text-neutral-900">{children}</code>
);

/**
 * The source app's label, or its id when only that is known. With neither, the
 * value says whether Okta named none or the group was never read.
 */
const SourceValue: React.FC<{ sourceApp: GroupSourceApp }> = ({ sourceApp }) => {
  if (sourceApp.appName) return <>{sourceApp.appName}</>;
  if (sourceApp.appId) return <Code>{sourceApp.appId}</Code>;
  return (
    <span className="text-neutral-500 italic">
      {sourceApp.directory.state === 'read' ? 'Not reported by Okta' : 'Not read'}
    </span>
  );
};

/** The directory rows, each only when Okta returned the field. */
const DirectoryRows: React.FC<{ fields: GroupDirectoryProfile }> = ({ fields }) => {
  const kind = [fields.groupType, fields.groupScope].filter(Boolean).join(' · ');
  return (
    <>
      {fields.dn && (
        <Row label="Distinguished name">
          <Code>{fields.dn}</Code>
        </Row>
      )}
      {fields.windowsDomainQualifiedName && (
        <Row label="Windows name">
          <Code>{fields.windowsDomainQualifiedName}</Code>
        </Row>
      )}
      {fields.samAccountName && (
        <Row label="Pre-Windows 2000 name">
          <Code>{fields.samAccountName}</Code>
        </Row>
      )}
      {fields.externalId && (
        <Row label="External ID">
          <Code>{fields.externalId}</Code>
        </Row>
      )}
      {kind && <Row label="Type · scope">{kind}</Row>}
      {fields.objectSid && (
        <Row label="SID">
          <Code>{fields.objectSid}</Code>
        </Row>
      )}
    </>
  );
};

/** Renders the source rows and, when a distinguished name exists, the nested-groups box. */
const GroupSourceBlock: React.FC<GroupSourceBlockProps> = ({ sourceApp }) => {
  const { directory } = sourceApp;
  const dn = directory.state === 'read' ? directory.fields?.dn : undefined;
  return (
    <div className="space-y-2">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-2">
        {(directory.state !== 'loading' || sourceApp.appId || sourceApp.appName) && (
          <Row label="Source">
            <SourceValue sourceApp={sourceApp} />
          </Row>
        )}
        {directory.state === 'read' && directory.fields && (
          <DirectoryRows fields={directory.fields} />
        )}
        {directory.state === 'unread' && (
          <Row label="Directory fields">
            <span className="text-neutral-500 italic">Not read</span>
          </Row>
        )}
      </dl>
      {directory.state === 'loading' && (
        <Skeleton count={3} size="sm" width="w-2/3" label="Loading directory fields" />
      )}
      {dn && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2">
          <span className="text-xs font-medium text-neutral-700">
            Nested groups: not visible from Okta
          </span>
          <CopyButton label="Copy distinguished name" getText={() => dn} />
        </div>
      )}
    </div>
  );
};

export default GroupSourceBlock;
