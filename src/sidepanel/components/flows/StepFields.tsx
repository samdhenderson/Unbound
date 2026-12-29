/**
 * @module sidepanel/components/flows/StepFields
 * @description A step's fields, label beside value. A condition takes the whole line and needs no
 * label, nor does text with values in it when it is all a card has.
 */
import React from 'react';
import type { FlowField } from '../../../shared/workflows/types';
import FieldValue from './FieldValue';
import { FIELD_GRID, FIELD_LABEL } from './stepFieldClasses';
import { TypedName } from './TypedValue';

const StepFields: React.FC<{ fields: readonly FlowField[] }> = ({ fields }) => {
  if (fields.length === 0) return null;
  return (
    <dl className={FIELD_GRID}>
      {fields.map(({ key, label, rowName, value }) => {
        const isCondition = value.kind === 'condition';
        const isWide = isCondition || value.kind === 'slots';
        const isUnlabelled = isCondition || (value.kind === 'slots' && fields.length === 1);
        return (
          <React.Fragment key={key}>
            <dt
              className={isUnlabelled ? 'sr-only' : `${FIELD_LABEL} ${isWide ? 'col-span-2' : ''}`}
            >
              {rowName ? <TypedName name={rowName} /> : label || 'Field'}
            </dt>
            <dd className={`min-w-0 text-sm text-neutral-900 ${isWide ? 'col-span-2' : ''}`}>
              <FieldValue value={value} />
            </dd>
          </React.Fragment>
        );
      })}
    </dl>
  );
};

export default StepFields;
