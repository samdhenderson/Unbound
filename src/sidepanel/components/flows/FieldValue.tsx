/**
 * @module sidepanel/components/flows/FieldValue
 * @description What one field of a step holds. A condition reads left, words, right; text with
 * values set into it keeps its line breaks.
 *
 * @see docs/claims.md
 */
import React from 'react';
import {
  ERROR_OUTPUT,
  type FlowFieldValue,
  type FlowFilterTest,
} from '../../../shared/workflows/types';
import { errorPart } from '../../flows/matchText';
import FlowLink from './FlowLink';
import FlowValuePill from './FlowValuePill';
import TypedValue, { TypedText } from './TypedValue';

const FromError: React.FC<{ path?: string }> = ({ path }) =>
  path ? (
    <>
      <strong className="font-semibold">{errorPart(path)}</strong> from the error
    </>
  ) : (
    <>The error</>
  );

const NotStated: React.FC<{ children: string }> = ({ children }) => (
  <span className="italic text-neutral-600">{children}</span>
);

const ConditionLine: React.FC<{
  left: FlowFieldValue;
  word: string;
  right: FlowFieldValue | null;
}> = ({ left, word, right }) => (
  <span className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1">
    <FieldValue value={left} />
    <span className="text-xs text-neutral-600">{word}</span>
    {right && <FieldValue value={right} />}
  </span>
);

const joinWord = (join: string) => join.charAt(0).toUpperCase() + join.slice(1).toLowerCase();

const FilterLines: React.FC<{ tests: FlowFilterTest[] }> = ({ tests }) => (
  <ul className="space-y-1">
    {tests.map(({ left, word, right, join }, at) => (
      // The tests never move.
      <li key={at} className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {join !== null && (
          <span className="text-xs font-semibold text-neutral-600">{joinWord(join)}</span>
        )}
        <ConditionLine left={left} word={word} right={right} />
      </li>
    ))}
  </ul>
);

const SlotText: React.FC<{ parts: FlowFieldValue[] }> = ({ parts }) => (
  <div className="whitespace-pre-wrap rounded-md bg-neutral-50 p-2 leading-6 wrap-anywhere">
    {parts.map((part, at) =>
      part.kind === 'text' && part.choice === undefined ? (
        <TypedText key={at} text={part.text} look="words" />
      ) : (
        <FieldValue key={at} value={part} />
      ),
    )}
  </div>
);

const FieldValue: React.FC<{ value: FlowFieldValue }> = ({ value }) => {
  switch (value.kind) {
    case 'text':
      return <TypedValue text={value.text} choice={value.choice} />;
    case 'texts':
      return (
        <span className="flex flex-wrap gap-x-2 gap-y-1">
          {value.texts.map((text, at) => (
            <TypedValue key={at} text={text} />
          ))}
        </span>
      );
    case 'mapped': {
      const { fromStep, output, name, path } = value;
      if (output === ERROR_OUTPUT) return <FromError path={path} />;
      return <FlowValuePill fromStep={fromStep} output={output} name={name} path={path} />;
    }
    case 'item':
      return (
        <>
          Current item
          {value.path && <span className="ml-2 font-mono text-xs">{value.path}</span>}
        </>
      );
    case 'slots':
      return <SlotText parts={value.parts} />;
    case 'condition':
      return <ConditionLine left={value.left} word={value.word} right={value.right} />;
    case 'filter':
      return <FilterLines tests={value.tests} />;
    case 'flow':
      return <FlowLink flowId={value.flowId} />;
    case 'table':
      return <>Table</>;
    case 'blank':
      return <>Blank</>;
    case 'withheld':
      return <NotStated>Not shown</NotStated>;
    case 'unrecognised':
      return <NotStated>Not read</NotStated>;
  }
};

export default FieldValue;
