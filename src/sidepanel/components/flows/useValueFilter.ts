/**
 * @module sidepanel/components/flows/useValueFilter
 * @description The value a flow's cards are filtered by, and the one pointed at. Kept in the page
 * only, so another flow starts unfiltered.
 */
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react';
import type { NumberedStep } from '../../flows/flowModel';
import {
  cardsWith,
  isSameValue,
  isUseOf,
  type FlowValue,
  type KeptCards,
} from '../../flows/valueFilter';

/** The value pointed at. Held outside React state so a hover redraws only its copies. */
interface Pointed {
  get: () => FlowValue | null;
  set: (value: FlowValue | null) => void;
  subscribe: (listener: () => void) => () => void;
}

function createPointed(): Pointed {
  let current: FlowValue | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set: (value) => {
      current = value;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

export interface ValueFilter {
  picked: FlowValue | null;
  /** The cards left, or `null` when all of them show. */
  kept: KeptCards | null;
  /** Picks a value, or lets go of it when it is the one picked. */
  press: (value: FlowValue, button: HTMLElement) => void;
  /** Shows every step and puts focus back on the value that was pressed. */
  showAll: () => void;
  pointed: Pointed;
  /** Takes focus when the pressed value is no longer on the page. */
  barRef: RefObject<HTMLDivElement | null>;
  /** `id` of the text that says what pressing a value does. */
  hintId: string;
}

/** Absent where cards are not filtered: values there are plain text. */
export const ValueFilterContext = createContext<ValueFilter | null>(null);

export function useValueFilter(steps: readonly NumberedStep[]): ValueFilter {
  const [picked, setPicked] = useState<FlowValue | null>(null);
  const [pointed] = useState(createPointed);
  const hintId = useId();
  const pressed = useRef<HTMLElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const isReturning = useRef(false);

  const kept = useMemo(() => (picked ? cardsWith(picked, steps) : null), [picked, steps]);
  // Steps read again may no longer hold the value.
  const isLive = kept !== null && kept.size > 0;

  // Once every card is back, so the page scrolls to where the value now is.
  useLayoutEffect(() => {
    if (picked !== null || !isReturning.current) return;
    isReturning.current = false;
    const button = pressed.current;
    (button?.isConnected ? button : barRef.current)?.focus();
  }, [picked]);

  const press = useCallback(
    (value: FlowValue, button: HTMLElement) => {
      pressed.current = button;
      pointed.set(value);
      setPicked((was) => (isSameValue(was, value) ? null : value));
    },
    [pointed],
  );
  const showAll = useCallback(() => {
    isReturning.current = true;
    setPicked(null);
  }, []);

  return useMemo(
    () => ({
      picked: isLive ? picked : null,
      kept: isLive ? kept : null,
      press,
      showAll,
      pointed,
      barRef,
      hintId,
    }),
    [hintId, isLive, kept, picked, pointed, press, showAll],
  );
}

const never = () => () => undefined;

/** What a value's `ValueToggle` needs. `null` for one that cannot be filtered by. */
export function useValueToggle(value: FlowValue | null) {
  const filter = useContext(ValueFilterContext);
  const isPointed = useSyncExternalStore(filter?.pointed.subscribe ?? never, () =>
    isUseOf(filter?.pointed.get() ?? null, value),
  );
  if (!filter || !value) return {};
  return {
    lit: isPointed || isUseOf(filter.picked, value),
    pressed: isSameValue(filter.picked, value),
    describedBy: filter.hintId,
    onPress: (button: HTMLElement) => filter.press(value, button),
    onPoint: (on: boolean) => filter.pointed.set(on ? value : null),
  };
}
