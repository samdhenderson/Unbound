/**
 * @module sidepanel/components/flows/objectRows
 * @description The object an Object Construct card builds, in the card's order. That card nests a
 * dotted name, `profile.team`, so its rows do too.
 *
 * @see docs/adr/0040-read-okta-workflows.md
 */
import type { FlowField, FlowFieldValue } from '../../../shared/workflows/types';

export interface ObjectRow {
  key: string;
  /** This level's part of the name. */
  name: string;
  /** The whole name as it was typed, or `null` for a level only the names inside it make. */
  typed: string | null;
  value: FlowFieldValue | null;
  rows: ObjectRow[];
}

/** A name with an empty part, `.team`, was not tested and stays whole. */
function partsOf(name: string): string[] {
  const parts = name.split('.');
  return parts.includes('') ? [name] : parts;
}

/** Only fields whose name was typed are rows of the object. */
export function objectRows(fields: readonly FlowField[]): ObjectRow[] {
  const top: ObjectRow[] = [];
  for (const { key, rowName, value } of fields) {
    if (rowName === undefined) continue;
    const parts = partsOf(rowName);
    let rows = top;
    parts.forEach((name, at) => {
      const isLast = at === parts.length - 1;
      let row = rows.find((each) => each.name === name && !(isLast && each.value));
      if (!row) {
        row = { key: `${key}/${at}`, name, typed: null, value: null, rows: [] };
        rows.push(row);
      }
      if (isLast) {
        row.typed = rowName;
        row.value = value;
      }
      rows = row.rows;
    });
  }
  return top;
}
