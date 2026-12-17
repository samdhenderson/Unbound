/**
 * @module sidepanel/hooks/useUserCheckSubject
 * @description The user a check runs against: chosen in the user picker (or handed a default),
 * then read on a press of Check. Choosing costs nothing; Check spends the subject's quote.
 *
 * @remarks
 * - Choosing a user drops any subject already read, so a verdict never sits under another
 *   user's name. The returned `subject` is `idle` unless it is the chosen user's.
 * - The choice belongs to the rung identity that made it (`scopeKey`) and is retracted, like the
 *   subject, when that identity changes.
 * - A search row is unparsed: only its id and display name are kept, for the field. The verdict
 *   is always computed over the validated user `useQualificationSubject` reads.
 *
 * @see docs/rule-builder.md
 */
import { useCallback, useState } from 'react';
import type { OktaUser } from '../../shared/types';
import { userDisplayName } from '../../shared/utils/userDisplay';
import { useQualificationSubject, type QualificationSubjectState } from './useQualificationSubject';
import { useUserPicker, type UseUserPickerReturn } from './useUserPicker';

/** The chosen user, before or after it is read. */
export interface ChosenUser {
  readonly userId: string;
  /** From the picker row or the caller; absent when only the id is known. Untrusted. */
  readonly name?: string;
}

/** Options for {@link useUserCheckSubject}. */
export interface UseUserCheckSubjectOptions {
  /** The tab whose scheduler serves the search and the read; `null` when none. */
  targetTabId: number | null;
  /** The rung identity the choice belongs to. */
  scopeKey: string | null;
  /** Whether the owning view is visible; gates the picker's search. */
  enabled: boolean;
  /** The user chosen until the admin picks one (the user open in the Okta tab). */
  fallback?: ChosenUser | null;
}

/** What {@link useUserCheckSubject} returns. */
export interface UseUserCheckSubjectReturn {
  picker: UseUserPickerReturn;
  /** The user the check runs against, or `null` when none is chosen. */
  chosen: ChosenUser | null;
  /** The chosen user's read; `idle` until Check is pressed. */
  subject: QualificationSubjectState;
  /** Read the chosen user. `undefined` with nothing chosen or no tab. */
  check: (() => void) | undefined;
  /** Choose a user by id and read them at once, for a link that arrives naming the user. */
  chooseAndCheck: (userId: string) => void;
  /** Load the failed subject again. */
  retry: () => void;
}

const IDLE: QualificationSubjectState = { status: 'idle' };

interface Held {
  readonly scopeKey: string | null;
  readonly chosen: ChosenUser;
}

/** Hold the user a check runs against, and their read. */
export function useUserCheckSubject({
  targetTabId,
  scopeKey,
  enabled,
  fallback = null,
}: UseUserCheckSubjectOptions): UseUserCheckSubjectReturn {
  const raw = useQualificationSubject({ targetTabId, scopeKey });
  const { load, clear, retry } = raw;
  const [held, setHeld] = useState<Held | null>(null);

  // Retracted during render, as the subject is, so a choice never outlives its rung.
  const picked = held !== null && held.scopeKey === scopeKey ? held.chosen : null;
  const chosen = picked ?? fallback;

  const onPick = useCallback(
    (user: OktaUser) => {
      clear();
      setHeld({ scopeKey, chosen: { userId: user.id, name: userDisplayName(user) } });
    },
    [clear, scopeKey],
  );
  const picker = useUserPicker({ targetTabId, onPick, enabled });

  const chooseAndCheck = useCallback(
    (userId: string) => {
      setHeld({ scopeKey, chosen: { userId } });
      load(userId);
    },
    [load, scopeKey],
  );

  const chosenId = chosen?.userId ?? null;
  const check = useCallback(() => {
    if (chosenId !== null) load(chosenId);
  }, [chosenId, load]);

  const state = raw.state;
  const subject: QualificationSubjectState =
    state.status !== 'idle' && state.userId === chosenId ? state : IDLE;

  return {
    picker,
    chosen,
    subject,
    check: chosenId === null || targetTabId === null ? undefined : check,
    chooseAndCheck,
    retry,
  };
}
