/**
 * @module sidepanel/components/flows/ObjectFields
 * @description The object a card builds, one name and value a line, with what is inside a name
 * under a bar.
 */
import React from 'react';
import type { FlowField } from '../../../shared/workflows/types';
import FieldValue from './FieldValue';
import { objectRows, type ObjectRow } from './objectRows';
import { TypedName } from './TypedValue';

const Rows: React.FC<{ rows: ObjectRow[]; inside?: boolean }> = ({ rows, inside = false }) => (
  <ul
    className={`space-y-1.5 text-sm text-neutral-900 ${inside ? 'ml-2 mt-1.5 border-l-2 border-neutral-300 pl-3' : ''}`}
  >
    {rows.map(({ key, name, typed, value, rows: within }) => (
      <li key={key}>
        <div className="flex flex-wrap items-start gap-x-2 gap-y-1">
          <span className="min-w-0">
            <TypedName name={name} typed={typed} /> :
          </span>
          {value && (
            <div className="min-w-0">
              <FieldValue value={value} />
            </div>
          )}
        </div>
        {within.length > 0 && <Rows rows={within} inside />}
      </li>
    ))}
  </ul>
);

const ObjectFields: React.FC<{ fields: readonly FlowField[] }> = ({ fields }) => {
  const rows = objectRows(fields);
  return rows.length === 0 ? null : <Rows rows={rows} />;
};

export default ObjectFields;
