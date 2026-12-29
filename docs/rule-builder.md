# Rule builder

The rule builder is the Rules-tab rung where an admin writes a group-rule condition, as text or
blocks, with the rule's name and target groups. It lints Okta's quirks, previews who the
condition places, and saves through deactivate, update, reactivate.
**Status: shipped, behind eight facts that wait on a live-org check**
([below](#facts-pending-live-verification)): a pending fact keeps the feature it gates
withheld, and the builder says so.

The rung is `src/sidepanel/components/rules/builder/` (entered through `RuleBuilderRung`). The
pure engine is `src/shared/rules/` (`ruleParser.ts`, `clauseShape.ts`, `dialect/`, `builder/`).
Every number and consequence the builder shows follows [claims.md](./claims.md).
Unfamiliar word? See the [glossary](./README.md#glossary).

## Entry and drafts

- **Ways in.** The rules strip's **New rule** (`newRuleEntry`), a rule page's strip, a group's
  **Create feeding rule**, and Home's **Build**. The rule's strip reads **Edit condition** only
  where a changed condition could save (`putAcceptsExpressionChange` is verified and the rule is
  not Broken) and **Draft condition** otherwise (`conditionEntryLabel`). Home's **Change a
  rule’s condition** lands in the builder under the same test.
- **Seeding from another tab.** Create feeding rule and Build send a
  `{ type: 'rule', draft: RuleBuilderSeed }` intent through `NavigationContext` (handler
  `ruleDraft`). The seed is `{ groupId, expression?, name? }` and carries established values
  only: the page the reader was on, and an expression the reader built. `useRuleSeedRequest`
  writes it as a fresh `new:<n>` draft, one-shot. With no `ruleDraft` handler, both omit
  the control.
- **Drafts** live in `useRuleDrafts`, held by `RulesTab`: in memory only, keyed `rule:<id>` or
  `new:<n>`, kept across popping the rung and switching tabs, never persisted. A draft edited
  back to its starting text is dropped, so _Unsaved draft_ means the text differs.
- **A draft keeps the version it began from** (`RuleDraft.baseline`): condition, name, targets,
  exclusions and `lastUpdated`. Edits and reloads never move it. When the rule on
  screen differs from it (`ruleDrift`), Save goes and `DraftDriftNotice` says what changed.
  **Continue from the current version** moves the draft onto what Okta holds, re-applying the
  staged edits (`rebaseDraft`). A rule draft with no baseline is `no-start` and never saves.
- **The starting text is the rule as Okta holds it.** A listed rule's `conditionExpression` can
  be a display sentinel or absent, so the rung reads the raw rule once per rule version
  (`useLoadedRawRule`, gated on `isActive`) and edits against that, falling back to the listed
  rule on a failed read.

## The condition

- **One parser, with spans.** The builder parses with the evaluator's own jsep configuration
  (`ruleParser.ts`), extended with source spans, so the two cannot drift.
- **Text is the source of truth** ([ADR-0014](./adr/0014-rule-condition-edited-as-text-patches.md)).
  A draft is its source string plus that string's parse. Every edit (a visual block, a lint fix,
  an envelope change) is a text patch followed by a re-parse, so untouched bytes never change
  and switching modes loses nothing.
- **Islands.** A subtree the expression tree does not model renders as an island: shown as
  written, with its reason, edited as text. Text that does not parse is one island covering the
  whole source. It can be copied but never saves.
- **Visual and Text** are one section (`ConditionEditor`) with a toggle. The mode lives in the
  draft store (`RuleDrafts.modeOf` / `setMode`), apart from the text, so switching editors is not
  an edit. Visual mode is the sentence editor
  ([rule-expression.md](./rule-expression.md#the-sentence-editor)). **Edit in Text** on a kept row, and a lint finding's
  location, open the text editor with the span selected.
- **Draft undo is the editor's, in both modes.** `useDraftHistory` holds condition-text snapshots
  per draft key in memory, at most `DRAFT_HISTORY_LIMIT`. A discrete edit is one entry, and
  keystrokes fold into one entry per word, broken by a pause of `TYPING_PAUSE_MS` or a switch to
  deleting. Cmd/Ctrl+Z, Shift+Cmd/Ctrl+Z and Ctrl+Y (`useUndoShortcuts`) replace the browser's
  undo in the text area. Discard and a landed save clear it. The envelope is not in it.
- **Text mode is the `Textarea`** (8 rows), completions right under it, then the lint list. A
  parse failure shows once, as the field’s error with line and character, held
  while completions are open: the lint does not list `parse-error` or `too-long` (`LINT_PLACEMENT`),
  and the `==` fix sits beside the error (`fieldFix`).
  `ParseErrorKind` keys the sentence (`ruleBuilderCopy.parseFailureText`).
- **Text that does not parse blocks Visual.** `useConditionMode.setMode` refuses `visual` while the text is
  `invalid`, and the tab says why (`TabItem.unavailableReason`). **Restore the last version that parsed** writes the draft's last parsing text back
  as one undo entry.

The expression catalog, the typed tree and the sentence lens under visual mode are in
[rule-expression.md](./rule-expression.md).

## Lint

`lint(doc, ctx)` (`src/shared/rules/builder/lint/`) returns findings with a code, a severity, a
span and an optional fix (text patches), worded by `lintCopy`. The context is what the panel
already holds (`useRuleLintContext`): the schema, the loaded rules, and the snapshot's groups
**only when its walk completed**, because pinning a name-based reference to ids is exact only
over every group. A lint whose field is missing stays silent. Envelope
findings show on their own cards, the rest under the condition (`RuleLintList`). Placement is
the code's (`LINT_PLACEMENT`): a **problem** is
listed and counted in **N issues**, a **note** (advice) waits behind **N notes**, and `empty`,
`parse-error` and `too-long` are unlisted, said once elsewhere.

What Okta refuses at save (`===`, `!==`, `;`, `matches`, `refused-at-save`) is a problem, as are
a stray `,` and a chained comparison, fixed where one reading is certain. Notes: unparenthesised
`&&` in `||` (`mixed-connectives`) and a text attribute in an `Arrays` slot (`csv-attribute`). Type and surface lints read the typed tree (`lint/tree.ts`); a type left `unknown` never fires. **Data-backed lints read only what the preview holds:** `useBuilderPreview`
hands its `population` (a finished preview's candidates, tied to the text that read them, or a
held group scope) into the lint context through `onPopulationChange`, and nothing is read to
fill it (`lint/population.ts`). `case-variants` is a bare `user.x == "Literal"` whose value is
held in other cases, with exact counts and their scope (a rule's `==` matches case exactly),
and its fix is the Aa edit.
`zero-matches` is stated only from a finished group walk, or from complete candidates for a
clause reached from the root through `or` alone.

## Preview

The preview states who the condition places, exact or absent. The org snapshot holds no users
(PRIVACY.md promises it never will), so the preview reads one of two populations, on a press
that first quotes its cost, and the evaluator (`evaluateParsedRule`) decides every user in it.
There is no sampling ([ADR-0015](./adr/0015-rule-preview-population.md)).

- **Preview** (`useRulePreview`) reads a candidate set that is a superset of the matches, plus
  the rosters of the rule's target and excluded groups. An edit drops its answer.
- **Preview within a group** (`useGroupScopedPreview`) is offered when no candidate set can be
  built or its search is capped. Its population is the members of a group the reader picks.

### Narrowing: the candidate set

`src/shared/rules/builder/preview/candidateSearch.ts` translates the condition. Its one rule is
soundness: every user the evaluator would call a match is a candidate. A clause that cannot be
argued sound adds no constraint, or refuses the whole translation with a
`CandidateWithheldReason` code.

| Condition                                                | Candidates                                                                                                                               |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `a AND b`                                                | the conjuncts that translate, ANDed; every roster kept as an option                                                                      |
| `a OR b`                                                 | every disjunct translated: searches ORed, rosters merged, a search and a roster as a **union**                                           |
| `user.x == v`, `user.x` alone (boolean)                  | `profile.x eq v`                                                                                                                         |
| `>`, `>=` on a number                                    | `profile.x gt/ge n`                                                                                                                      |
| `String.startsWith(user.x, "s")`                         | `profile.x sw "s"`                                                                                                                       |
| `String.stringContains(user.x, "abc")`, 3+ characters    | `profile.x co "abc"`                                                                                                                     |
| `user.getInternalProperty("status") == "ACTIVE"`         | `status eq "ACTIVE"`                                                                                                                     |
| `isMemberOfGroup`, `isMemberOfAnyGroup` (literal ids)    | those groups' rosters, used as the candidates directly                                                                                   |
| `user.x != null`, string                                 | `profile.x pr` (`userSearchPresentEmptyString`)                                                                                          |
| `user.x != null`, number / boolean                       | `profile.x pr` (`userSearchPresentZeroFalse`)                                                                                            |
| `Arrays.contains(user.arr, "v")`                         | `profile.arr eq "v"` (`userSearchEqMatchesArrayElement`)                                                                                 |
| `isMemberOfGroupName…` (eq, `StartsWith`, `Contains` 3+) | the rosters of every group `GET /api/v1/groups?search=` finds, once `groupSearchCoversEveryType` is verified (`groupSearchFoldsCase` is) |

Refused: negation, `<` and `<=` (a missing value met `< 3`), `>` below zero and `>=` at or below it (`null-as-zero`), `String.endsWith`, a `co` literal under three characters, an attribute under
a transform, the other `Arrays.*` functions, `isMemberOfGroupNameRegex`, and a top-level field such as
`user.status`. Every user search also names every status, so a bare search's
default status set never narrows the population.

- **The smallest complete roster wins.** When the condition's groups are walked anyway for the
  evaluator's group context, the preview reads every roster option and `rulePreviewAssembly`
  keeps the smallest one that was read whole. Otherwise it reads the option naming the fewest
  groups. A union de-duplicates by user id.
- **Name-based group searches** run as their own operation before the rest
  (`useOktaApi/rulePreviewReads.ts`), each page scheduled with `logQuery: false`. A name that
  finds more than `MAX_GROUPS_PER_NAME_SEARCH` (50) groups reads none of their rosters and
  withholds its counts as `group-names-over-cap`.
- **The user search stops past `MAX_PREVIEW_USERS`** (100,000, also `MAX_SCOPED_MEMBERS`);
  exactly that many is complete. A capped run is `needs-scan` with `search-over-cap`: no rows, no
  count, not a failure. The card says so and opens the group picker; the save's confirm predicts
  nothing.

### Preview within a group

- **States** (`GroupScopeState`): `unpicked`, then `sizing` (reading
  `GET /api/v1/groups/{id}?expand=stats`), then `sized` with the member count, the holding mode
  and the walk's quote. `size-failed` when the count cannot be read, and `too-large` above
  `MAX_SCOPED_MEMBERS` (100,000), refused before any walk. `walking` reports members read, and
  `held` ends in a stop code (`finished`, `capped`, `cancelled`, `failed`, `rows-dropped`). Any
  stop but `finished` withholds every total.
- **Full or projected.** At `FULL_PROFILE_CEILING` (10,000) members or fewer, each member's whole
  profile is held with id, status and the account dates. A larger group, or one with no reported
  count, keeps identity fields plus only the attributes the condition reads
  (`scopeProjection.ts`). `credentials`, `managedBy`, `_links` and `_embedded` are never held.
- **Stale attributes.** An edit that reads an attribute a projection dropped renders
  `stale-attributes` with a **Re-read**, never a count, because a dropped attribute must never
  read as unset ([ADR-0004](./adr/0004-absent-attribute-is-null.md)).
- **Reuse.** One walk per group per session. A held scope is re-decided on every settled
  edit with no request, `stale` while the debounce is pending.
- **Counts are the group's.** The band names the group and its member count once, with no
  org total. A target's joiners are stated only when its whole roster is held,
  otherwise `members-not-read`. Leavers withhold as `rule-credit-not-read`, because the walk does
  not read which rule added each member.
- **Lifetime.** React state only: never `entityCache`, IndexedDB, `chrome.storage` or a log
  (codes and counts only). Dropped on unmount or org change; an inactive tab stops a walk.

### One outcome

`useBuilderPreview` folds the candidate and group-scope paths into one view, in this order: a
run in flight, a finished preview for the current text, a held group scope, then the offer.
`RulePreviewBody` renders it as one `PreviewOutcome`.

- **Layout.** Two cards. **Who this catches** has fixed slots, so the
  card keeps its shape: the read button on the header, the scope pills (**Org-wide**, **Within
  a group**), the group band, the answer (one number of would-be members), one row per target
  group, and **Breakdown**, folded, with the arithmetic on its line. **On the target groups**
  follows. `previewPresentation` decides the pills and the button for each state.
- **The read button** is **Preview** before a read, **Re-read** after, **Retry** after a failure, each with its cost as its second
  line and the full sentence as its description; **Cancel** while reading. A state that cannot
  read keeps the button, stood down with `unavailableReason`, its reason on hover and focus.
- **One signal per fact.** A failure is a danger mark in the answer's slot, **Retry** is in the
  header only, and a stopped walk is one badge in the band.
- **Withheld in place.** A value that cannot be stated is a short word in its slot (`Not
stated`, `Not predicted`), its reason on the shared `ReasonMark`. A target row
  reads `+N` joins and `−N` leaves in two fixed columns, and the whole row expands to the
  people, each with **Why**.
- **Who would leave.** Okta removes a non-matching member at reactivation
  (`conditionEditRemovesNonMatching`), checked only for people this rule alone added. While
  `removalSparesOtherSources` is pending, a member who stops matching is
  `other-source-unverified`: `Cannot be determined`, never a number of leavers. So is one Okta
  does not credit to this rule, or one another active rule on the group may match.
- **Impact and the test user.** The one-hop impact comes from the org snapshot, and its app
  row is labelled **Group Push apps**: the only apps the snapshot walks assignments for. The
  **Other feeding rules** label carries the one-hop limit as its reason, and the snapshot's age
  shows in the card header. **Read all apps** reads every app assigned each
  target group. The test user is any user the admin picks, the one open in the Okta tab by
  default; **Check** reads them. Each button carries its cost. The answer is the rule
  page's own `RuleUserReport` over the draft, without the rule's status and with the user's
  status scope (`PinnedUserCheck`, `usePinnedUserCheck`).

## Saving

**A condition is edited as patches to its text and saved only through `editRuleConditionVerb` /
`createRuleVerb`** (`src/sidepanel/selection/verbs/ruleCondition.ts`), run by
`useRuleConditionRun` through the house `VerbRunner` ([selection-verbs.md](./selection-verbs.md)).
Nothing else writes a condition.

- **The gate is `builderSaveGate`** (`ruleBuilderSave.ts`). It reads codes only: whether a tab is
  connected, the rule's status, `putAcceptsExpressionChange`, the parse state, whether the draft
  differs from what Okta holds, and the admin-group preflight's findings. The fact gates only a
  changed condition; an untouched rule is `unchanged`.
  A new rule rests on no pending fact and needs a name and at least one target group.
- **A withheld verb is omitted, never disabled; its reason sits on the card that causes it**
  (`SAVE_WITHHELD_HOME`). `not-connected`, `broken` and the unverified or refused PUT are the
  Condition card's **Copy only** badge, its sentence on the mark; `unparseable` is the field's
  error; `admin-target` is the finding on **Added to**. A new rule's empty fields are each
  marked **Required** at once (`builderCardMarks`). **Copy expression** copies unparseable text
  exactly as written.
- **Unparseable text never saves. A condition the evaluator cannot answer may**, its confirm
  saying who it adds is not predicted, and why.
- **Ranking.** Save or Create is the `primary` and Copy follows it, `secondary`. Withheld for a
  cause, Copy leads (`copyLeads`). **Undo edit** and **Redo
  edit** are reversible row verbs, each omitted while it has no entry to step to. **Save &
  activate**, **Create & activate** and **Discard draft** have no symmetric undo, so they sit
  behind **More**, and **Discard draft** confirms in a `Modal` that lists each change it drops as a
  row (name, condition, groups added and removed). Every write opens the verb's confirm first.

- **Group pickers search through `useRuleGroupSearch`.** Once the org snapshot's groups walk has
  finished for the connected org (`OrgEntityIndex.origin` equals `oktaOrigin`, and
  `groups.complete` is set), it matches anywhere in the name, case-insensitively, from one
  character, capped at 20, at zero requests. Until then it uses Okta's `q=` search, which
  matches only the start of a name and needs two characters (`GroupSearch.minQuery`).
- **Four cards, one order for new and existing rules** (`RuleEnvelopeSection`): **Name**,
  **Condition**, **Added to**, **Except**. **Name** counts to 50. **Added to** counts to 100 and shows each target chip's
  change: added, removed (struck, **Put back**), or not found (a held target the completed
  groups walk lacks). **Except** lists excluded users on **Review**, **Read-only**, warning from
  90 of 100. Staged values live in the draft's `envelope`. The confirm states a removal's
  consequence (`removalConsequence`).
- **Admin-group preflight.** Only targets the draft **adds** are read, and only at the verb's
  preflight, never per pick: `GET /api/v1/groups/{id}/roles`, one per added group, in one
  `runOperation` (`useAdminTargetCheck`). A group with admin roles refuses the confirm, shows
  beside the target with **Remove target**, and withholds Save until it is removed. A `403` or a
  failed read is stated as **not checked**, never as clear. Okta's own response is the
  `adminGroupTargetRejected` fact, worded by `adminTargetNote`.
- **The write.** `planRuleEdit` (`src/shared/rules/ruleEdit.ts`) plans it and `executeRuleEdit`
  (`src/sidepanel/hooks/ruleEditRun.ts`) runs it. It re-reads the rule and refuses if it differs
  from the draft's baseline, comparing the expression byte for byte, then runs
  pause/save/resume through `runOperation`. A new rule is `executeRuleCreate`.
- **A save is claimed only when Okta stored what was sent.** The `PUT` response's expression is
  compared byte for byte. A difference is `mismatch`: not reported as saved, and the rule is left
  Inactive, so an unreviewed condition adds no one. **Undo** writes the previous definition back.
- **An inactive rule stays inactive**, and its confirm and results say nobody is added or removed
  until activation.
- **A cancelled run says so.** Each stopped step carries `stopped`. The results state whether the
  change was saved and whether the rule is now Inactive, and offer **Activate rule**.
- **The confirm quotes a preview only for the exact text being saved.** The rung
  and the verb both compare its `expression` with the draft byte for byte.
- **After a run.** A landed save drops the draft and records an undo entry
  (`UPDATE_RULE_CONDITION` when the expression changed, `UPDATE_RULE_TARGETS` for a name or
  target edit) and an audit record; a create records an audit record only. **Undo** opens the
  History tab's own confirm (`AuditLogUndoModal`) through `useUndoAction`, writes the previous
  definition forward, and refuses on drift. Its consequence for memberships is
  `conditionRestoreConsequence`.
- **Facts override for tests.** `RuleConditionFactsProvider` swaps the facts for a subtree so a
  test or story can render a fact as verified. Production mounts none.

## Facts pending live verification

The facts live in [`src/shared/rules/ruleConditionFacts.ts`](../src/shared/rules/ruleConditionFacts.ts),
one entry per fact: the question, what it gates (`gates`), the copy for each state, and the
steps (`howToVerify`). **Eight of nineteen are pending.** Only the maintainer's
live-org check verifies a fact: run its steps with fake placeholders, delete the probe rules,
then set its `state`. Copy in the panel and the guide branches on it.

`defaultStatusScope` was recorded from Okta's support article "Group Rule Restrictions", not from
a live check: a rule with no status clause reaches every status except DEPROVISIONED.

Ten more were checked live:

- `putAcceptsExpressionChange`: Okta stores a condition sent to an inactive rule exactly, and
  refuses the `PUT` on an active one. Opens **Edit condition** and Save.
- `conditionEditRemovesNonMatching`: removed at reactivation; pausing removes nobody.
- `stringEndsWithAccepted`, `anyGroupNameAccepted`: Okta refuses both. Neither is offered.
- `adminGroupTargetRejected`: Okta refuses the rule.
- `userSearchEqCaseSensitivity`: `eq` ignores case. Opens nothing.
- `groupSearchFoldsCase`: group search ignores case.
- `userSearchEqMatchesArrayElement`, `userSearchPresentEmptyString`, `userSearchPresentZeroFalse`:
  `Arrays.contains` and **is set** preview org-wide. Integers stay withheld.

The pending facts, by what each withholds while pending (each entry's `gates` states it exactly):

- **Counting leavers:** `removalSparesOtherSources`.
- **Saving:** `expressionLengthLimit` and `getInternalPropertyStatus`.
- **Candidate search:** `groupSearchCoversEveryType`. Name-based clauses get no org-wide
  preview.
- **Custom-expression editor:** `signInDeviceProfileAccepted`, `oieListReceiverAccepted`,
  `signInNullOutcome` and `signInExpressionLengthLimit`.

## Not built

- **Read-only mode.** The panel cannot detect admin roles. A 403 shows up as a rejected step.
- **A status-scope picker** waits on `getInternalPropertyStatus`.
- **Exclusion editing, fragment recovery, a value picker, a mover simulator, a rule from a
  group's members, rule health.** Each has an entry in [features-plan.md](./features-plan.md).
