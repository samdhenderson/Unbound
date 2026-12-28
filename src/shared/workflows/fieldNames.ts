/**
 * @module shared/workflows/fieldNames
 * @description Names a card's fields. Some cards store text an admin typed as a field's name,
 * which is kept apart from the label so it is searched and not taken for one of ours.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import type { RawField } from '../schemas/workflows';

interface NamedField {
  /** The field's own random id, which pins name. */
  fieldKey: string;
  field: RawField;
  name: string;
  label: string;
  /** What was typed as the row's name. */
  rowName?: string;
}

const LOOKUP = /^root:kernel:control:[^:]+:lookup$/;
/** Assign, Return and Construct, where every field is a row someone named. */
const NAMED_ROWS = /^root:kernel:(control:[^:]+:(let|return)|object:[^:]+:construct)$/;

/** The console's label, or the panel's own for two fields whose stored name is an internal one. */
function labelOf({ key, group, metadata }: RawField): string {
  // A table filter's value is named by the random id of the output that fills it.
  if (group === '_expr') return 'Filter value';
  return metadata?.displayname || (key === 'flo' ? 'Flow' : key || 'Field');
}

/**
 * A row's name can be `flo` or `stash`, which on any other field mark a flow or a table. Without
 * it the value is read for what it is.
 */
const withoutName = (field: RawField): RawField => ({ ...field, key: '' });

/** A Lookup's fields in the console's order: each row is numbered, since its name was typed. */
function lookupFields(entries: [string, RawField][]): NamedField[] {
  const places = entries.map(([, { metadata }]) => metadata?.index);
  const placed =
    places.every((at) => typeof at === 'number') && new Set(places).size === places.length;
  const inOrder = placed
    ? [...entries].sort(([, a], [, b]) => (a.metadata?.index ?? 0) - (b.metadata?.index ?? 0))
    : entries;
  let row = 0;
  return inOrder.map(([fieldKey, field]) => {
    // Anything but the two fields of its own is a row, so an odd one never shows its typed name.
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

/** A card's fields with the name and label the panel gives each. */
export function fieldNamesOf(address: string, fields: ReadonlyMap<string, RawField>): NamedField[] {
  const entries = [...fields];
  if (LOOKUP.test(address)) return lookupFields(entries);
  const named = NAMED_ROWS.test(address);
  return entries.map(([fieldKey, field]) => ({
    fieldKey,
    field: named ? withoutName(field) : field,
    name: field.key,
    label: named ? field.metadata?.displayname || field.key || 'Field' : labelOf(field),
    ...(named && { rowName: field.key }),
  }));
}
