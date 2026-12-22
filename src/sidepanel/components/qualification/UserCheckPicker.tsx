/**
 * @module sidepanel/components/qualification/UserCheckPicker
 * @description The picker row of a user check: a field naming the chosen user, which opens the
 * user picker, and Check beside it, carrying what the read spends.
 *
 * @remarks
 * - Choosing costs nothing; Check spends the subject's quote, so the quote rides on Check: the
 *   counts as its second line, the full sentence as its `title` and accessible description. Its
 *   name is bare "Check", because the field and the section title carry the counterpart.
 * - Check spins for as long as the answer is being worked out (`busy`), so the card below holds
 *   no second spinner. It keeps its width while it spins, and the field keeps a floor, so a
 *   check never moves or crushes the row.
 * - With nothing chosen, Check is omitted rather than shown disabled.
 *
 * @see docs/rule-builder.md
 */
import React from 'react';
import { Button, PickerField } from '../shared';
import { costPhrase, costSentence } from '../../selection/verbs/costSentence';
import { userDisplayName } from '../../../shared/utils/userDisplay';
import type { QualificationSubjectState } from '../../hooks/useQualificationSubject';
import type { ChosenUser } from '../../hooks/useUserCheckSubject';
import { SUBJECT_QUOTE } from '../../selection/verbs/subjectQuote';

/** Props for {@link UserCheckPicker}. */
export interface UserCheckPickerProps {
  /** The chosen user, or `null` when none is. */
  chosen: ChosenUser | null;
  /** The chosen user's read; a loaded user names the field with their validated name. */
  subject: QualificationSubjectState;
  /** Open the user picker. */
  onChoose: () => void;
  /** Read the chosen user. Absent omits Check. */
  onCheck?: () => void;
  /** The answer is still being worked out after the read (the group's rules are loading). */
  busy?: boolean;
}

const CHECK_SUBLABEL = costPhrase(SUBJECT_QUOTE);
const CHECK_COST = costSentence(SUBJECT_QUOTE);

/**
 * The field's text: the read user's name, or the picked row's. A user chosen by id alone (an
 * arrival link) shows the placeholder until the read names them; a raw id is never the name.
 */
function chosenName(chosen: ChosenUser, subject: QualificationSubjectState): string | undefined {
  if (subject.status === 'loaded') return userDisplayName(subject.user);
  return chosen.name;
}

/** The field and its Check, on one row. */
const UserCheckPicker: React.FC<UserCheckPickerProps> = ({
  chosen,
  subject,
  onChoose,
  onCheck,
  busy = false,
}) => {
  const name = chosen ? chosenName(chosen, subject) : undefined;
  const login = subject.status === 'loaded' ? subject.user.profile.login : undefined;
  return (
    <div className="flex items-center gap-(--sp-field)">
      <div className="min-w-40 flex-1">
        <PickerField
          label="User"
          value={name}
          placeholder="Choose a user"
          onClick={onChoose}
          title={login}
        />
      </div>
      {chosen && onCheck && (
        <Button
          size="sm"
          className="shrink-0"
          onClick={onCheck}
          loading={subject.status === 'loading' || busy}
          sublabel={CHECK_SUBLABEL}
          title={CHECK_COST}
        >
          Check
        </Button>
      )}
    </div>
  );
};

export default UserCheckPicker;
