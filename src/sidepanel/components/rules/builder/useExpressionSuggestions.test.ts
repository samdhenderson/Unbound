/**
 * @module sidepanel/components/rules/builder/useExpressionSuggestions.test
 * @description Pins that the text editor's completions follow the live-checked facts: a
 * function Okta refuses in a group rule is not listed.
 */
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useExpressionSuggestions } from './useExpressionSuggestions';

/** The texts the list offers with the caret at the end of `source`. */
function offeredFor(source: string): string[] {
  const { result } = renderHook(() =>
    useExpressionSuggestions({ source, setSource: vi.fn(), schema: null }),
  );
  return result.current.list.items.map((item) => item.insertText);
}

describe('useExpressionSuggestions', () => {
  it('does not list a function Okta refuses in a group rule', () => {
    expect(offeredFor('isMemberOfAnyG')).toEqual(['isMemberOfAnyGroup()']);
    expect(offeredFor('String.st')).toEqual([
      'String.stringContains()',
      'String.startsWith()',
      'String.stringSwitch()',
    ]);
    expect(offeredFor('String.en')).toEqual([]);
  });
});
