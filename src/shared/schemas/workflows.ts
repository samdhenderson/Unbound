/**
 * @module shared/schemas/workflows
 * @description Zod schemas for Okta Workflows: what its console API answers, and the trimmed
 * records the content script passes on.
 *
 * @remarks
 * - Every schema strips what it does not name. A flow list carries `client_token`, so an
 *   unnamed field must never reach a record.
 * - Lists are parsed whole. One row in another shape fails the list, because a dropped folder
 *   or flow would make a later "no flow holds this" untrue.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import { z } from 'zod';
import {
  FLOW_BRANCH_NAMES,
  FLOW_STEP_LAYOUTS,
  type FlowFieldValue,
  type FlowStepNode,
  type WorkflowsReadKind,
  type WorkflowsReadResults,
} from '../workflows/types';

const numericId = z.number().int().positive().safe();
const textId = z.string().min(1);
const nullableText = z
  .string()
  .nullish()
  .transform((value) => value ?? null);

/** The code of a folder Workflows keeps for itself and does not show. */
export const HIDDEN_FOLDER_CODE = 'ORG_FORGE_GROUP';

export const rawOrgSchema = z.object({ id: numericId, projects: z.unknown() });

/**
 * The org's own list of older Connector Builder projects. Parsed apart from the org, so a changed
 * shape costs their names and not the whole walk.
 */
export const rawOrgProjectsSchema = z.array(
  z.object({
    id: numericId,
    external_id: textId,
    name: textId,
    code: z.string().nullish(),
  }),
);

export const rawFolderListSchema = z.array(
  z.object({
    id: numericId,
    external_id: textId,
    name: z.string(),
    code: z.string().nullish(),
    /** The parents' number ids joined by dots; `null` at the top. */
    path: z
      .string()
      .regex(/^(\d+(\.\d+)*)?$/)
      .nullable(),
    hasSubfolders: z.boolean().nullish(),
  }),
);

export const rawFlowListSchema = z.array(
  z.object({
    id: numericId,
    external_id: textId,
    name: z.string(),
    description: nullableText,
    active: z.boolean(),
    /** Present on every row, so a missing key is a changed shape and not "not a helper". */
    channel_key: z.string().nullable(),
    channel_method: z.string().nullable(),
    /** Tells a scheduled flow from a helper: both start with the same card. */
    scheduled: z.boolean().nullish().catch(undefined),
    display: z.object({
      preview: z.array(
        z.object({ module: z.string().nullish(), name: z.string(), kernel: z.boolean().nullish() }),
      ),
    }),
    created: nullableText,
    edited: nullableText,
  }),
);

/** `GET /org/flostats` is an object keyed by flow id. */
export const rawFlowIdsSchema = z
  .record(z.unknown())
  .refine((stats) => Object.keys(stats).every((key) => /^[1-9]\d{0,15}$/.test(key)));

export const rawFlowCountsSchema = z.object({
  active: z.number().int().nonnegative(),
  inactive: z.number().int().nonnegative(),
  helper: z.number().int().nonnegative(),
});

export const rawConnectionListSchema = z.array(
  z.object({
    id: numericId,
    name: z.string(),
    /** The app's key, `okta`. */
    module: z.string().nullish().catch(undefined),
  }),
);

/** A flow, its cards still raw: a note or join has no fields worth holding to a shape. */
export const rawFlowSchema = z.object({
  flo: z.object({
    methods: z.array(
      // `uuid` is the card's id, which links and pins name. `node.key` is only its method.
      z.object({ address: z.string().min(1), uuid: z.string().min(1) }).passthrough(),
    ),
    orderings: z.unknown(),
    /** The folder, as a record or its id alone. Any other shape is a folder not stated. */
    group: z
      .union([
        z.object({
          id: numericId,
          name: z.string().min(1).nullish().catch(undefined),
          code: z.string().nullish(),
          path: z
            .string()
            .regex(/^(\d+(\.\d+)*)?$/)
            .nullish()
            .catch(undefined),
        }),
        numericId.transform((id) => ({ id, name: undefined, code: undefined, path: undefined })),
      ])
      .nullish()
      .catch(undefined),
  }),
});

export type RawFlow = z.infer<typeof rawFlowSchema>['flo'];
export type RawCard = RawFlow['methods'][number];

/** A marker that is not in the tested shape is ignored, so it costs a detail and not the flow. */
const flag = z.boolean().nullish().catch(undefined);
const marker = z.string().nullish().catch(undefined);

const rawFieldSchema = z.object({
  /**
   * The field's name, `id`, blank for a row left unnamed. The record's own key is a random id,
   * which pins name.
   */
  key: z.string(),
  group: z.string().nullish().catch(undefined),
  metadata: z
    .object({
      displayname: z.string().nullish(),
      table: z.boolean().nullish(),
      /** Its place on the card. */
      index: z.number().nullish().catch(undefined),
      /** Set on a hidden field that hands a value to a flow kept inside the card. */
      wormholeMethodId: marker,
      srcMethodId: marker,
      /** Set on a hidden field that fills a table filter: the card its value comes from. */
      method: marker,
      hidden: flag,
      forceHide: flag,
      /** Added by hand, so its name was typed. */
      custom: flag,
      /** A menu's options, each a value or a value with its label. */
      choices: z
        .array(z.union([z.string(), z.object({ label: z.string(), value: z.unknown() })]))
        .nullish()
        .catch(undefined),
    })
    .nullish()
    .catch(undefined),
  value: z
    .object({ type: z.string().nullish().catch(undefined), data: z.unknown(), proxy: z.unknown() })
    .nullish()
    .catch(undefined),
});

/** One input of a card, as Workflows stores it. */
export type RawField = z.infer<typeof rawFieldSchema>;

export const rawStepSchema = z.object({
  node: z.object({
    data: z
      .object({ name: z.string().nullish() })
      .nullish()
      .transform((data) => data ?? {}),
    model: z.object({
      config: z
        .union([numericId, z.string().regex(/^[1-9]\d{0,15}$/)])
        .nullish()
        .transform((id) => (id === null || id === undefined ? null : Number(id))),
      inputs: z
        .object({ data: z.record(rawFieldSchema).nullish() })
        .passthrough()
        // Inputs without `data` are a changed shape, not a card with no fields.
        .refine((inputs) => inputs.data !== undefined || Object.keys(inputs).length === 0)
        .nullish(),
      /** What to do on an error, which can name or hold a flow. */
      policy: z.unknown(),
    }),
  }),
});

const rawOutputSchema = z.object({
  key: z.unknown(),
  group: z.string().nullish().catch(undefined),
  metadata: z
    .object({
      displayname: marker,
      index: z.number().nullish().catch(undefined),
      hidden: flag,
      forceHide: flag,
      wormholeMethodId: marker,
      /** On a hidden `expand` card: where in the object the value sits. */
      path: z.array(z.string()).nullish().catch(undefined),
    })
    .nullish()
    .catch(undefined),
});

/** One output of a card, by the random id its pins name. */
export type RawOutput = z.infer<typeof rawOutputSchema>;

export const rawOutputsSchema = z.object({
  node: z.object({
    model: z.object({ outputs: z.object({ data: z.record(rawOutputSchema) }) }),
  }),
});

const flowFieldValueSchema: z.ZodType<FlowFieldValue> = z.lazy(() => fieldValueUnion);
const fieldValueUnion = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('text'), text: z.string(), choice: z.string().optional() }),
  z.object({ kind: z.literal('texts'), texts: z.array(z.string()) }),
  z.object({
    kind: z.literal('mapped'),
    fromStep: z.string(),
    output: z.string().optional(),
    name: z.string().optional(),
    path: z.string().optional(),
  }),
  z.object({ kind: z.literal('item'), path: z.string().optional() }),
  z.object({ kind: z.literal('slots'), parts: z.array(flowFieldValueSchema) }),
  z.object({
    kind: z.literal('condition'),
    left: flowFieldValueSchema,
    word: z.string(),
    right: flowFieldValueSchema.nullable(),
  }),
  z.object({
    kind: z.literal('filter'),
    tests: z.array(
      z.object({
        left: flowFieldValueSchema,
        word: z.string(),
        right: flowFieldValueSchema,
        join: z.string().nullable(),
      }),
    ),
  }),
  z.object({ kind: z.literal('withheld') }),
  z.object({ kind: z.literal('flow'), flowId: numericId }),
  z.object({ kind: z.literal('table') }),
  z.object({ kind: z.literal('blank') }),
  z.object({ kind: z.literal('unrecognised'), flowReference: z.literal(true).optional() }),
]);

const flowStepNodeSchema: z.ZodType<FlowStepNode> = z.lazy(() =>
  z.object({
    stepKey: z.string(),
    branches: z.array(
      z.object({
        when: z.enum(FLOW_BRANCH_NAMES),
        test: z.string().optional(),
        steps: z.array(flowStepNodeSchema),
        unordered: z.literal(true).optional(),
      }),
    ),
  }),
);

const folderRecordsSchema = z.array(
  z.object({
    id: numericId,
    externalId: textId,
    name: z.string(),
    parentPath: z.array(numericId),
    hasSubfolders: z.boolean().nullable(),
    inProject: z.boolean(),
  }),
);

type ResultSchemas = {
  [K in WorkflowsReadKind]: z.ZodType<WorkflowsReadResults[K], z.ZodTypeDef, unknown>;
};

/** The records the content script answers with, checked again where the panel receives them. */
export const workflowsResultSchemas: ResultSchemas = {
  org: z.object({ orgId: numericId, connectorProjects: folderRecordsSchema.nullable() }),
  folders: folderRecordsSchema,
  projects: folderRecordsSchema,
  projectParts: folderRecordsSchema,
  flows: z.array(
    z.object({
      id: numericId,
      externalId: textId,
      name: z.string(),
      description: z.string().nullable(),
      on: z.boolean(),
      helper: z.boolean(),
      connectorType: z.string().nullable(),
      folderId: numericId,
      cards: z.array(z.object({ app: z.string().nullable(), name: z.string() })),
      createdAt: z.string().nullable(),
      editedAt: z.string().nullable(),
    }),
  ),
  flow: z.object({
    flowId: numericId,
    folder: z
      .object({ id: numericId, name: z.string().nullable(), parentPath: z.array(numericId) })
      .optional(),
    steps: z.array(
      z.object({
        key: z.string(),
        name: z.string(),
        app: z.string().nullable(),
        connectionId: numericId.nullable(),
        fields: z.array(
          z.object({
            key: z.string(),
            label: z.string(),
            rowName: z.string().optional(),
            value: flowFieldValueSchema,
          }),
        ),
        returns: z.array(z.object({ key: z.string(), name: z.string(), used: z.boolean() })),
        layout: z.enum(FLOW_STEP_LAYOUTS).optional(),
      }),
    ),
    order: z.array(flowStepNodeSchema).nullable(),
    unordered: z.array(flowStepNodeSchema).optional(),
  }),
  flowIds: z.array(numericId),
  flowCounts: rawFlowCountsSchema,
  connections: z.array(z.object({ id: numericId, name: z.string(), app: z.string().nullable() })),
};
