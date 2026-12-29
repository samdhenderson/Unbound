/**
 * @module shared/workflows/fieldNames
 * @description Names a card's fields. A row someone added keeps the text typed as its name apart
 * from the label, so it is searched and not taken for one of the console's.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import type { RawField } from '../schemas/workflows';
import type { FlowStep } from './types';

export interface NamedField {
  /** The field's own random id, which pins name. */
  fieldKey: string;
  field: RawField;
  name: string;
  label: string;
  /** What was typed as the field's name. */
  rowName?: string;
}

const LOOKUP = /^root:kernel:control:[^:]+:lookup$/;
const CONSTRUCT = /^root:kernel:object:[^:]+:construct$/;
/** Cards that start a flow with values it is given. */
const STARTS = /^root:kernel:(control:[^:]+:callable|http:[^:]+:(accept|delegated))$/;
/** Assign, Return and Construct, where every field is a row someone named, marked or not. */
const NAMED_ROWS = /^root:kernel:(control:[^:]+:(let|return)|object:[^:]+:construct)$/;

export function layoutOf(address: string): FlowStep['layout'] {
  if (LOOKUP.test(address)) return 'lookup';
  if (CONSTRUCT.test(address)) return 'object';
  return STARTS.test(address) ? 'takes' : undefined;
}

/** An id Workflows made up, `2Va9Qr7JU`, which says nothing to a reader. */
export const isRandomId = (text: string): boolean =>
  /^(?=.*[0-9_-])(?=.*[A-Z])(?=.*[a-z])[\w-]{9,11}$/.test(text);

/** The console's label, or the panel's own for a field whose stored name is an internal one. */
function labelOf({ key, group, metadata }: RawField): string {
  if (group === '_expr') return 'Filter value';
  if (metadata?.displayname) return metadata.displayname;
  if (key === 'flo') return 'Flow';
  if (key === '_text_') return 'Text';
  return !key || isRandomId(key) ? 'Value' : key;
}

/**
 * A row's name can be `flo` or `stash`, which on any other field mark a flow or a table. Without
 * it the value is read for what it is.
 */
const withoutName = (field: RawField): RawField => ({ ...field, key: '' });

/** In the console's order. A field with no place of its own keeps to the end. */
const inOrder = (entries: [string, RawField][]): [string, RawField][] =>
  [...entries].sort(
    ([, a], [, b]) => (a.metadata?.index ?? Infinity) - (b.metadata?.index ?? Infinity) || 0,
  );

/** Whether every field says where it sits, so a row's number is its real one. */
function arePlaced(entries: [string, RawField][]): boolean {
  const places = entries.map(([, { metadata }]) => metadata?.index);
  return places.every((at) => typeof at === 'number') && new Set(places).size === places.length;
}

/** A Lookup's fields. A row is numbered, since its name is what it matches. */
function lookupFields(entries: [string, RawField][]): NamedField[] {
  const placed = arePlaced(entries);
  let row = 0;
  return (placed ? inOrder(entries) : entries).map(([fieldKey, field]) => {
    // Anything but the two fields of its own is a row, whatever it is called.
    if (field.group !== 'options' && (field.key === 'key' || field.key === 'else')) {
      const label = field.key === 'else' ? 'Otherwise' : labelOf(field);
      return { fieldKey, field, name: field.key, label };
    }
    row += 1;
    return {
      fieldKey,
      field: withoutName(field),
      name: 'row',
      label: placed ? `Row ${row}` : 'Row',
      rowName: field.key,
    };
  });
}

/** Whether the console numbered this added field itself, `text 3` after its own `text 1`. */
function isAutoNumbered({ key }: RawField, all: ReadonlyMap<string, RawField>): boolean {
  const stem = /^(.+?) ?\d+$/.exec(key)?.[1];
  return (
    stem !== undefined &&
    [...all.values()].some(
      ({ metadata }) =>
        !metadata?.custom && metadata?.displayname?.replace(/ ?1$/, ' 1') === `${stem} 1`,
    )
  );
}

/** Fields that carry values between cards and hold nothing an admin put there. */
const isMachinery = ({ group, metadata, value }: RawField): boolean =>
  Boolean(metadata?.srcMethodId || metadata?.hidden) ||
  Boolean(metadata?.forceHide && !metadata.custom && group !== '_expr' && value?.type !== 'flo');

/** A card's fields with the name and label the panel gives each, in the console's order. */
export function fieldNamesOf(address: string, fields: ReadonlyMap<string, RawField>): NamedField[] {
  const entries = [...fields].filter(([, field]) => !isMachinery(field));
  if (layoutOf(address) === 'lookup') return lookupFields(entries);
  const named = NAMED_ROWS.test(address);
  let item = 0;
  return inOrder(entries).map(([fieldKey, field]) => {
    const { key, metadata } = field;
    if (!named && !metadata?.custom) return { fieldKey, field, name: key, label: labelOf(field) };
    const bare = withoutName(field);
    const shown = metadata?.displayname;
    if (shown && shown !== key && isRandomId(key)) {
      item += 1;
      return { fieldKey, field: bare, name: key, label: `Item ${item}` };
    }
    if (isAutoNumbered(field, fields)) return { fieldKey, field: bare, name: key, label: key };
    // A renamed row keeps its first name as the key.
    const rowName = shown || key;
    return { fieldKey, field: bare, name: key, label: rowName || 'Field', rowName };
  });
}
