/**
 * @module sidepanel/components/groups/detail/GroupSourceBlock
 * @description Where an app group comes from: its source app and directory fields, as label and
 * value rows, plus the one edge Okta cannot see past (nested directory groups).
 * @see docs/features.md
 */
import React from 'react';
import { CopyButton, Fact, FactList } from '../../shared';
import type { GroupSourceApp } from './groupSourceApp';
import type { GroupDirectoryProfile } from '../../../../shared/schemas/okta';

interface GroupSourceBlockProps {
  /** The app group's source and directory read. */
  sourceApp: GroupSourceApp;
}

/** A directory identifier, set as code. */
const Code: React.FC<{ children: string }> = ({ children }) => (
  <code className="break-all font-mono text-xs text-neutral-900">{children}</code>
);

/** The source app's label, or its id when only that is known. */
const SourceValue: React.FC<{ sourceApp: GroupSourceApp }> = ({ sourceApp }) => {
  if (sourceApp.appName) return <>{sourceApp.appName}</>;
  if (sourceApp.appId) return <Code>{sourceApp.appId}</Code>;
  return <span className="text-neutral-500 italic">Not reported by Okta</span>;
};

/** The directory rows, each only when Okta returned the field. */
const DirectoryRows: React.FC<{ fields: GroupDirectoryProfile }> = ({ fields }) => {
  const kind = [fields.groupType, fields.groupScope].filter(Boolean).join(' · ');
  return (
    <>
      {fields.dn && (
        <Fact label="Distinguished name">
          <Code>{fields.dn}</Code>
        </Fact>
      )}
      {fields.windowsDomainQualifiedName && (
        <Fact label="Windows name">
          <Code>{fields.windowsDomainQualifiedName}</Code>
        </Fact>
      )}
      {fields.samAccountName && (
        <Fact label="Pre-Windows 2000 name">
          <Code>{fields.samAccountName}</Code>
        </Fact>
      )}
      {fields.externalId && (
        <Fact label="External ID">
          <Code>{fields.externalId}</Code>
        </Fact>
      )}
      {kind && <Fact label="Type · scope">{kind}</Fact>}
      {fields.objectSid && (
        <Fact label="SID">
          <Code>{fields.objectSid}</Code>
        </Fact>
      )}
    </>
  );
};

/** Renders the source rows and, when a distinguished name exists, the nested-groups box. */
const GroupSourceBlock: React.FC<GroupSourceBlockProps> = ({ sourceApp }) => {
  const { directory } = sourceApp;
  const dn = directory?.dn;
  return (
    <div className="space-y-2">
      <FactList>
        <Fact label="Source">
          <SourceValue sourceApp={sourceApp} />
        </Fact>
        {directory && <DirectoryRows fields={directory} />}
      </FactList>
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
