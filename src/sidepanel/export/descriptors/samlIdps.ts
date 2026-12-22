/**
 * @module sidepanel/export/descriptors/samlIdps
 * @description The Identity Providers export descriptor: the external SAML and OIDC identity
 * providers in the org.
 *
 * @remarks
 * - A self-contained whole-org descriptor. It exports every external Identity Provider in
 *   `/api/v1/idps`, with base identity columns plus the SAML trust issuer from the nested
 *   protocol credentials.
 * - Its schema is strict: only the fields the columns read survive the parse. Okta returns
 *   `protocol.credentials.client.client_secret` for OIDC and social providers, and the parse
 *   drops it. See docs/security.md.
 */

import { z } from 'zod';
import { formatDateForCSV } from '@/shared/utils/csvUtils';
import type { EntityExport, ExportColumn } from '../types';

/**
 * Local schema for an Okta Identity Provider list item. No level is `passthrough`:
 * an unnamed key is stripped, which is what keeps a provider's client secret and
 * signing material out of the parsed row.
 */
const idpSchema = z.object({
  id: z.string(),
  type: z.string().optional(), // 'SAML2', 'OIDC', ...
  name: z.string().optional(),
  status: z.string().optional(),
  created: z.string().nullish(),
  lastUpdated: z.string().nullish(),
  protocol: z
    .object({
      type: z.string().optional(),
      credentials: z
        .object({
          trust: z
            .object({
              issuer: z.string().optional(),
              audience: z.string().optional(),
              kid: z.string().optional(),
            })
            .optional(),
        })
        .optional(),
    })
    .optional(),
});

/** A validated Identity Provider row. */
type Idp = z.infer<typeof idpSchema>;

/** Base-identity columns available when exporting Identity Providers. */
const idpColumns: ExportColumn<Idp>[] = [
  {
    id: 'id',
    label: 'IdP ID',
    group: 'base',
    defaultEnabled: true,
    accessor: (i) => i.id,
  },
  {
    id: 'name',
    label: 'Name',
    group: 'base',
    defaultEnabled: true,
    accessor: (i) => i.name,
  },
  {
    id: 'type',
    label: 'Type',
    group: 'base',
    defaultEnabled: true,
    accessor: (i) => i.type,
  },
  {
    id: 'status',
    label: 'Status',
    group: 'base',
    defaultEnabled: true,
    accessor: (i) => i.status,
  },
  {
    id: 'issuer',
    label: 'Issuer',
    group: 'base',
    defaultEnabled: true,
    accessor: (i) => i.protocol?.credentials?.trust?.issuer,
  },
  {
    id: 'created',
    label: 'Created',
    group: 'base',
    defaultEnabled: false,
    accessor: (i) => i.created,
    format: (v) => formatDateForCSV(v as string | null | undefined),
  },
  {
    id: 'lastUpdated',
    label: 'Last Updated',
    group: 'base',
    defaultEnabled: false,
    accessor: (i) => i.lastUpdated,
    format: (v) => formatDateForCSV(v as string | null | undefined),
  },
];

/** Whole-org Identity Providers export (external SAML/OIDC IdPs). */
export const samlIdpsDescriptor: EntityExport<Idp> = {
  id: 'saml-idps',
  displayName: 'Identity Providers',
  icon: 'key',
  description:
    'External SAML, OIDC and social identity providers. Okta logs a client-secret read for OIDC and social ones.',
  context: { kind: 'whole-org' },
  endpoint: '/api/v1/idps',
  defaultQuery: { limit: 200 },
  schema: idpSchema,
  filter: { kind: 'none' },
  columnCatalog: idpColumns,
};

export default samlIdpsDescriptor;
