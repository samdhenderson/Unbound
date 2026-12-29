/**
 * @module sidepanel/components/flows/LookupTable
 * @description A Lookup card's rows: what the value is matched against, and what each returns. The
 * answer for no match comes last.
 */
import React from 'react';
import type { FlowField } from '../../../shared/workflows/types';
import FieldValue from './FieldValue';
import { isLookupOtherwise } from './listedFields';
import TypedValue from './TypedValue';

const HEAD =
  'border-b border-neutral-300 bg-neutral-50 px-2 py-1.5 text-left text-xs font-semibold text-neutral-600';
const CELL = 'px-2 py-1.5 align-top wrap-anywhere';

const LookupTable: React.FC<{ fields: readonly FlowField[] }> = ({ fields }) => {
  const rows = fields.filter(({ rowName }) => rowName !== undefined);
  const otherwise = fields.find(isLookupOtherwise);
  if (rows.length === 0 && !otherwise) return null;
  return (
    <div className="overflow-hidden rounded-md border border-neutral-200">
      <table className="w-full table-fixed text-sm text-neutral-900">
        <thead>
          <tr>
            <th scope="col" className={`w-3/5 ${HEAD}`}>
              When value is
            </th>
            <th scope="col" className={HEAD}>
              Returns
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-200">
          {rows.map(({ key, rowName, value }) => (
            <tr key={key}>
              <td className={CELL}>{rowName ? <TypedValue text={rowName} /> : 'Blank'}</td>
              <td className={CELL}>
                <FieldValue value={value} />
              </td>
            </tr>
          ))}
          {otherwise && (
            <tr>
              <td className={CELL}>Otherwise</td>
              <td className={CELL}>
                <FieldValue value={otherwise.value} />
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};

export default LookupTable;
