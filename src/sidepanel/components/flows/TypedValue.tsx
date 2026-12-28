/**
 * @module sidepanel/components/flows/TypedValue
 * @description Text an admin typed into a card, or picked from its menu. A group id also links to
 * its group when the org index knows it. Pressing the text leaves the steps that hold it.
 *
 * @see docs/claims.md
 */
import React from 'react';
import { oktaIdKind } from '../../../shared/utils/oktaId';
import { typedValue } from '../../flows/valueFilter';
import { EntityLink, ValueToggle } from '../shared';
import { useFlowSteps } from './flowStepsContext';
import { useValueToggle } from './useValueFilter';

/** Longer text, or text on several lines, is for reading and copying rather than pressing. */
const LONGEST_PRESSED = 80;
const isPressable = (text: string) => text.length <= LONGEST_PRESSED && !/[\r\n]/.test(text);

interface TypedTextProps {
  text: string;
  look?: 'chip' | 'words';
  /** The whole text it is part of, or `null` when no one typed that. It lights with its copies. */
  typed?: string | null;
}

/** Typed text that only lights: a name, or the words around a value. */
export const TypedText: React.FC<TypedTextProps> = ({ text, look = 'chip', typed = text }) => {
  const { lit } = useValueToggle(typed === null ? null : typedValue(typed));
  if (look === 'words' && !lit) return <>{text}</>;
  return (
    <ValueToggle look="chip" lit={lit}>
      {text}
    </ValueToggle>
  );
};

/** A name typed for a field or a row. */
export const TypedName: React.FC<{ name: string; typed?: string | null }> = ({ name, typed }) =>
  name === '' ? <>Blank</> : <TypedText text={name} typed={typed} />;

export interface TypedValueProps {
  text: string;
  /** The console's words for it, when it was picked from a menu. */
  choice?: string;
}

const TypedValue: React.FC<TypedValueProps> = ({ text, choice }) => {
  const { groupName } = useFlowSteps();
  const { onPress, ...toggle } = useValueToggle(typedValue(text, choice));
  const press = isPressable(text) ? onPress : undefined;
  if (oktaIdKind(text) !== 'group') {
    return (
      <ValueToggle look="chip" {...toggle} onPress={press}>
        {choice ?? text}
      </ValueToggle>
    );
  }
  const id = text.trim();
  const name = groupName(id);
  return (
    <span className="inline-flex max-w-full flex-col items-start gap-1 align-middle">
      <ValueToggle look="mono" {...toggle} onPress={onPress}>
        {id}
      </ValueToggle>
      {name !== undefined ? (
        <EntityLink type="group" id={id} name={name} />
      ) : (
        choice !== undefined && <ValueToggle look="chip">{choice}</ValueToggle>
      )}
    </span>
  );
};

export default TypedValue;
