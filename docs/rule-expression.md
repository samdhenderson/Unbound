# Rule expression catalog and tree

The foundations of the expression editor, which is the rule builder's visual mode
([rule-builder.md](./rule-builder.md)). Text stays the source of truth
([ADR-0014](./adr/0014-rule-condition-edited-as-text-patches.md)).
Unfamiliar word? See the [glossary](./README.md#glossary).

## Catalog and surfaces

[`src/shared/rules/dialect/catalog.ts`](../src/shared/rules/dialect/catalog.ts) holds
`FUNCTION_CATALOG`: every Okta EL (Expression Language) function the panel knows, with typed parameters, a return type
and a category. `SURFACES` declares, per place an expression is written (a `Surface`, such as a group rule's condition), its
`dialect` (Classic or Identity Engine syntax), the sources it reads, whether it must produce a boolean or a value, its operators, and
which catalog entries it allows or refuses, each refusal with a reason code (`RefusalReason`).

- **`groupRule`** reads `user` only and must produce a boolean. It refuses `Time.*` and
  `Convert.*` (Okta rejects them there), `Instant` and `DateTime` (the org time zone is
  unreadable), `Arrays.remove` and `Arrays.clear` (`returns-collection`: not computed yet),
  `Groups.*` (group claims only), and the
  Identity-Engine-only (OIE, as against Classic) meanings (`oie-only`: `Version.*`, `Within.*`, `isMemberOfCriteria`,
  `getGroupsCriteria`).
- **`profileMapping`** is declared and not built. It reads `user`, `appuser`, `app` and `source`,
  produces a value, and refuses `Groups.*` (`group-claims-only`) and the `oie-only` entries. Its
  other constraints wait for the mapping editor ([features-plan.md](./features-plan.md), item K).
- **Evaluability is the evaluator's** (the evaluator is the code that decides whether a condition matches a user). `evaluabilityOf` and `isEvaluable` read
  `SUPPORTED_FUNCTIONS` and `GROUP_MEMBERSHIP_FUNCTIONS` from `shared/ruleEvaluator`, and the
  co-located test pins the catalog's arity (argument counts) against the evaluator's.
  `user.getInternalProperty` is evaluable: the evaluator reads `"status"` and `"id"` from the
  account (`EVALUATED_INTERNAL_PROPERTIES`), and the grammar gate refuses any other name
  (`internal-property-name`), `user.status` and the other top-level fields (`top-level-field`) and the
  fields we do not carry (`field-not-fetched`), wherever they sit. `evaluabilityOf` calls the
  functions Okta refuses at save (`REFUSED_FUNCTIONS`) never evaluable. A part Okta may stop on
  withholds as `may-throw` where a `true` depends on it
  ([ADR-0037](./adr/0037-an-operand-okta-may-stop-on-withholds.md)).
- `dialect/groupRule.ts` is a view over the `groupRule` surface for completions, the exclusions
  limit and the lint. Labels and refusals are codes; copy lives in the UI.

## The expression tree

`builder/tree/` is the builder's only projection of a parse (a typed view built from the parsed text).

- **Projection.** `projectTree(doc, surface, schema?)` reads the parse into typed nodes (group,
  not, compare, call, attribute, literal, list, conditional, concat, island), each with its span
  (its start and end in the text) and a type from the catalog, the schema or the literal (`unknown` when nothing pins it). The
  surface decides the sources, the functions, and whether the root is a boolean group. An island
  is text that does not parse, an unknown identifier or function, a read outside the surface's
  sources, or another syntax shape, and it carries a reason code. The parser reads `matches` as a
  binary operator, and its clause alone is a `matches-operator` island.
- **Concatenation.** On a surface that offers it (`SurfaceSpec.operators: ['concat']`, all four
  today), a `+` chain is a `concat` node typed string. A part may be an attribute of unknown type,
  because the evaluator reads a non-string part at run time: text, a boolean, or a number with
  its readings (`concat-non-string` where they part). A null, number or
  boolean literal, a list, a part whose known type is not string, or a `+` mixed with other
  arithmetic keeps the whole chain an `arithmetic` island. No source says Okta rejects `+` in a
  group rule, so it is offered there.
- **Printing.** `printNode(draft, surface)` writes any node canonically, with parentheses only
  where precedence needs them, and proves the text by parsing it back to the draft, or refuses
  with a code.
- **Edits.** `tree/edits`, `groupEdits`, `joinEdits`, `moveEdits` and `concatEdits` take a node
  path and return text patches or a coded refusal. A new group is inserted with its children,
  because a group of one has no text. A deletion takes one connective token (the `&&` or `||` between rows) with it, and a group
  left with one child collapses. `tree/caseEdits`' `setIgnoreCase` wraps the text in
  `String.toLowerCase` and lowercases the literal, or unwraps it; the population lint's Aa fix
  calls it.

## Sentence lens

`builder/sentence/` reads the tree as sentences ("all of: department is “Sales”, title starts
with “VP”"). **It is a view, not a second model:** every element carries the `NodePath` it came
from, and every intent (an edit the reader asks for) compiles to the tree edits above, so untouched bytes never change. It speaks in codes, and the words are
`components/rules/builder/sentence/sentenceCopy`.

- **Projection.** `projectSentence(tree, source, surface, lookup?)` returns a `Sentence`: a root
  `SentenceGroup` on a boolean surface, `conditional-value` or `value` on a value surface, or
  `unparseable`. A row is a condition, a membership, a generic boolean function, a value standing
  where a condition goes, a kept island, or a group.
- **Groups and `!`.** `&&`/`||` read as **all**/**any**. A `!` reads, in order, as the inverse
  operator of the condition under it (`!(a == b)` is **is not**), a negated membership, **none**
  of an `||` group's rows, else a **none** group of one. So `!(a && b)` is none of [all of
  [a, b]] ("not both"), never none of [a, b] ("neither"). `!` around an ordering is not read as
  its opposite.
- **Operators** (`sentence/operators`; writers in `operatorWriters`, keyed by `Dialect`, with `classic`
  and `oie` sharing one table). Reads are
  tolerant: the subject may sit on the right (`null == L`, `5 < L` reads **more than**), and the
  side is kept on a rewrite. `L != true` is **is not**, never **is false**, because a user with no
  value matches only the first.
- **Steps** (`sentence/steps`): a pinned catalog function is a step when its first parameter is
  its subject (labelled `text`, `list` or `input`, not variadic, so it takes a fixed number of arguments) and it returns a value. **item**
  reads `L[n]` and `Arrays.get(L, n)` and writes `L[n]`, and the lens keeps the position as
  written (from 0) while the copy counts from 1.
- **Offering** (`sentence/availability`) reads `SURFACES` allowed/refused and the facts. Reading
  is never gated: `String.endsWith` and `isMemberOfAnyGroupName` are read and shown, and never
  offered: their facts (`stringEndsWithAccepted`, `anyGroupNameAccepted`) are verified false.
- **Intents** return patches with a status (code plus plain summaries) or a coded refusal. A value
  edit that leaves a condition's subject a type its operator does not fit resets the operator to
  the type's first offered one in the same patch: an operator with no right side drops it, **is
  one of** makes it a list, and leaving **is one of** keeps the first item. `groupWithNext` uses
  the opposite mode (all to any, any or none to all), and when the two are the group's only rows
  its own connective changes instead, never a group of one. `ungroup` is refused `ungroup-none`.
- **Moves.** `tree/relocateEdits`' `relocate(doc, ctx, from, toGroup, index)` is the drag's tree
  edit. A group it leaves collapses as in `deleteNode`, and a drop inside the node itself is
  refused `into-itself`. `moveTargets` is Alt+↑/↓: swap with the neighbour, into a
  neighbouring group, or out of the group at its edge.

## Surfaces and dialects

One editor serves every surface; the argument is
[ADR-0016](./adr/0016-the-sentence-lens-is-the-cross-surface-editing-model.md).

- **A new expression surface is a `SURFACES` entry, not a new editor.** `sentence/availability` and the facts
  decide what is offered, and surface-specific chrome (the frame around the shared editor, such as a mapping's Use and Otherwise rows) is
  presentation over the same `Sentence`.
- **A dialect is a spelling.** Operator and step ids are meanings, and a draft names catalog
  meanings (`String.stringContains`), never spellings. The printer spells a draft for its
  surface's dialect. An intent on a dialect with no
  writers is refused `dialect-not-written`.
- **`oie` is taught at the two edges only.** `dialect/oie.ts` maps Identity Engine EL onto the
  catalog's meanings. `tree/projectOie` reads it into the same nodes Classic text of the same
  meaning produces, and `tree/print` spells it back. Everything between is dialect-neutral.
  - `user.profile.x` is the attribute `user` · `x`, and `user.status` and the other top-level
    properties are member-form internal properties. Context attributes
    (`security.risk.level`, and on account management `accessRequest.operation`) are typed from Okta's reference, an unlisted path is an
    `unknown-context-attribute` island, and `device.provider.*` and custom `device.profile.*`
    properties read untyped.
  - `x.m(a)` is the catalog call with the receiver (the value the method is called on) first (`form: 'method'`). `contains` reads by
    its receiver's type: text contains, a list includes. On an untyped receiver it is a
    `receiver-type-unknown` island, which is why the Policies tab reads the user schema.
  - `user.isMemberOf(…)` criteria (`form: 'criteria'`): values for one key are any of them, and
    several criteria mean **one group meeting all of them**. A single criterion with a Classic
    meaning reads as that meaning, and a name with no operator is **starts with**, never exact.
    Any other documented shape reads as `isMemberOfCriteria` (`CallNode.criteria`), and
    `user.getGroups(…)` reads as `getGroupsCriteria`, a list. Both are `read-only-shape`: stated,
    never offered for writing. A starts-with name that reads as a pattern (`'Engineering.*'`) is
    withheld (the panel declines the claim and names why, per [claims.md](./claims.md)) as `membership-criteria`: Okta's reference calls it a prefix match, which contradicts
    a literal prefix.
  - `user.created.withinDays(n)` and its siblings are the `Within.*` tests.
  - `{a, b}.contains(L)` reads as **is one of** only when `L` is one value.
  - `<`, `>`, `<=`, `>=` with a text side are `string-ordering` islands, because they compare as
    literal strings. The JavaScript-only syntax jsep reads but SpEL (the Spring Expression Language) lacks (`===` and `!==`, on
    every surface, and a `[…]` list) is a `not-spel` island, text after the expression (a trailing `;`) is unparseable, and
    `?.` is a `safe-navigation` island, so a draft never offers Copy for something Okta rejects.
  - The printer parenthesises every mix of `&&` and `||`, since Okta documents no precedence, and
    the `item` step (`[i]`) is never offered, since the reference does not document indexing.
- **Where Okta's docs are silent, SpEL is the grammar authority.** Okta EL is built on SpEL, so
  the shared parser, and so the Classic evaluator too, reads:

  - `{k: v}` as an inline map, with keys quoted only when they hold a `.`;
  - word operators (`and or not eq ne gt ge lt le`) and the literals `true`, `false` and `null`
    in any letter case, all mapped to their symbol by `WORD_OPERATOR_SYMBOL`;
  - a doubled quote inside a string as one quote (`'O''Brien'`), which the printer writes when a
    string holds both quote kinds;
  - collection projection, selection, first and last (`.![…]`, `.?[…]`, `.^[…]`, `.$[…]`) as one
    `CollectionExpression`, shown as a local `collection-operation` island. This needs a verbatim
    copy of jsep (the JavaScript expression parser) 1.4.0's member-chain loop with one added branch, so a jsep bump must re-copy it;
  - a method on `null` throws.

  What Okta does with a throw stays an Okta fact (`signInNullOutcome`): SpEL settles grammar, not
  runtime behaviour.

- **The `appSignIn` and `accountManagement` surfaces** are an `ACCESS_POLICY` rule's
  `conditions.elCondition.condition`.
  - The Policies tab picks the surface by the policy's `_embedded.resourceType`: `APP`, or
    `END_USER_ACCOUNT_MANAGEMENT`. Both are `oie` and boolean over `user`, `security`, `device`
    and `session`, and account management adds `accessRequest`. A policy that does not state its
    kind is read neutrally over both and offers no draft.
  - They share one table. It allows what the Identity Engine reference lists with a spelling, and
    refuses `not-in-oie-reference` (`startsWith`, `endsWith`, `stringSwitch`, `append`, `join`,
    `Arrays.get`, `toCsvString`) and `no-oie-spelling` (the name-contains and name-regex
    memberships). A refused function is read, never offered.
  - Both classic surfaces refuse the Identity-Engine-only meanings as `oie-only`.
  - Four pending facts gate offering: `signInDeviceProfileAccepted` (device.profile attributes),
    `oieListReceiverAccepted` (**is one of**, written `{…}.contains(x)`), `signInNullOutcome` and
    `signInExpressionLengthLimit`.

## The sentence editor

`components/rules/builder/sentence/` is the builder's visual mode, mounted by `ConditionEditor`.
A refused intent changes nothing and leaves a notice under the row it was refused on.

- **Rows.** A second group in a membership turns `isMemberOfGroup` into `isMemberOfAnyGroup`, and
  removing back to one turns it back. A row with a test and no subject yet (**Text starts
  with…**) lives in the editor, not the text, until its subject is picked.
- **Adding.** **+ Add condition** opens one search (the org's groups only with `searchGroups` wired).
  What the surface or a pending fact withholds is listed under **Not offered here** with its reason.
  There is no And/Or choice: the group's mode is its connective.
- **Depth.** Groups indent `MAX_INDENT_DEPTH` (3) levels. A deeper group folds to one tile and
  opens as a focused view (`useFocusedView`) with a breadcrumb back out.
- **Keyboard.** Alt+↑/↓ moves the focused row, and Delete or Backspace on the row itself (never in
  a field) deletes it. The keyboard help and the line saying what the last edit did are
  visually hidden: they exist for assistive tech.
- **Marks, not sentences.** A kept island is a dashed tile with the mark **Kept as written**,
  its reason (by `IslandReason`, `KEPT_REASON_TEXT`) on the mark, and **Edit in Text**. A
  comparison that treats an unset attribute specially carries a badge (`UNSET_MARK`), its
  sentence on the mark. A `case-variants` finding is a strip of the spellings held, its counted
  sentence on the mark, and **Ignore case**. A row whose place can change the verdict carries
  **Order matters** ([Readings](#readings)). There is no footer under the editor.
- **Words.** `sentenceCopy`, `sentenceLabels` and `expression/expressionCopy` are keyed by code.

## Readings

Where Okta leaves a value open, the evaluator carries every reading and gives a verdict only
where they agree ([ADR-0038](./adr/0038-a-value-that-reads-several-ways.md)). Where a live org
settled one, it carries that one ([ADR-0039](./adr/0039-group-rules-observed-in-a-live-org.md)).
A stop is that user's `no-match`: it ends a connective it is the right side of, and a left side
that decides skips it. A rule whose every reading ends `false`, `null` or a stop is `no-match`.

- **Missing values.** Observed: a missing truth operand, `!` over it, an index into it and
  `Arrays.get` on it stop; `String.len` of it is `0`; `stringContains` on it is `false`.
  Ordering it reads as lowest, as `0` or `""`, or (left of `>`) a stop, answering where those
  agree (`user.x < 3` matches) and else withholding (`null-ordering`). With `+` it reads as
  `null`, the text `"null"` or a stop (`concat-null`). Any other function over `null` reads as
  `null`, as the function over empty text, or as a stop; a predicate also as `false`.
  `Arrays.get` past a list is `null` or `""`; an index past it is `null` or a stop.
- **CSV text.** Okta documents that "You can use comma-separated values (CSV) as an input
  parameter for all `Arrays*` functions." Text in an `Arrays` list slot is split at its commas,
  each item trimmed and kept as text, as a live org showed
  ([`csvList.ts`](../src/shared/rules/csvList.ts)); other `Arrays` functions also read typed
  items. In `Arrays.contains` an attribute's text is a one-item list; with
  a comma in it, or a quote or an empty item anywhere, the rule withholds (`csv-list`). The
  `arg-type-mismatch` lint accepts text in an `Arrays` slot; `csv-attribute` notes an attribute
  there. Visual keeps `Arrays.contains` over literal CSV text as a function row; plain words
  read it as **is one of** its items.
- **Arrays in a group rule.** Okta's Classic page lists Array among the functions conditional
  expressions don't support, and also says "Group rule conditions only allow `String`, `Arrays`,
  and `user` expressions", with an `Arrays.contains` sample. The panel follows the group-rule
  passage. Nothing settles `Arrays.add`, `Arrays.flatten` or CSV text in a group rule
  specifically.
- **`isMemberOfGroupNameRegex`** runs on the safe regex engine
  ([ADR-0002](./adr/0002-linear-time-tenant-regex.md)) as a full match, with and without
  `(?i)`; a `{n,m}` or leading `(?i)` pattern also runs as a find. Where they part, it withholds.
- **Refused at save.** Okta refused `matches`, `===`, a `;`, `user.status`, `user.id`,
  `user.profile.x`, `String.endsWith`, `isMemberOfAnyGroupName`, `getInternalProperty("created")`
  and text as a connective operand. The panel extends these to `!==`, other top-level fields and
  names, and a number or list (ADR 0039 §5). Each withholds the whole rule under a code
  `isRefusedAtSave` reads, and lints as a problem. A stray `,` (`stray-comma`) and chained
  comparisons (`chained-comparison`) also withhold. SpEL's word operators (`and`, `eq`, `not`,
  …) answer. Visual parenthesises a comparison it nests.
- **Case.** `==`, `stringContains` and `Arrays.contains` compare with case;
  `isMemberOfGroupName` ignores ASCII case, and withholds where accents, spaces or other case
  differ. The other name functions answer only where case does not change the answer
  (`group-name-case`). Unlike types with `==` are no-match; `!=` over them withholds.
- **Precedence.** A live org read `AND` tighter than `OR` (test 31), as SpEL does; the
  `mixed-connectives` note's fix writes those parentheses.
- **Order.** SpEL reads `&&` and `||` left to right and stops at the first answer, so a part
  that stops Okta hides what follows. Moving a row can trade a match for a no-match or no
  answer, never anything else. Visual marks **Order matters** (`sentence/orderMatters`) on a row, or the `!`
  around it, that stops for a user with none of the attributes it reads (`ruleNodeMayStop`), in
  a group whose order can reach a match, unless it reads only `login` or `email` or every other
  row reads only its attributes and cannot match without them. It does not mark rows inside a
  ternary's value, or stops from a wrong-typed value that is set.
- **`String.replaceFirst`** answers where the target holds no regex metacharacter and the
  replacement no `$` or `\` (else `replace-target`); `String.replace` is literal. `substring`
  past the end clamps; a not-found separator gives `substringAfter` empty text and
  `substringBefore` the whole text.
- **Deprecated aliases.** `toUpperCase`, `toLowerCase`, `substringBefore`, `substringAfter` and
  `substring`, which Okta lists as deprecated, read as their `String.*` function
  (`DEPRECATED_FUNCTION_ALIASES`), in the evaluator and in Visual, which keeps the text.
- **`+`** adds two numbers. Joined to text, a whole number reads as `5` and `5.0` and a boolean
  as `true` or `false`; `null` is never empty text: `"null"` or a stop with text, `null` or a
  stop with a number. Text never orders against a number or equals one.

## Conformance corpus

[`src/shared/rules/conformance/conformanceCorpus.ts`](../src/shared/rules/conformance/conformanceCorpus.ts)
holds one row per expression and fixture: the expression, a named fake user with its complete
group list (`conformanceFixtures.ts`), the result `tryEvaluateRuleExpressionDetailed` must
return, and its evidence, the `basis`:

- **documented**: an Okta page states it, and the row quotes the page.
- **observed**: an ADR records it from a live org.
- **agreed**: Okta is silent, and every reading considered (a missing value read as false, as
  null, as empty text, or as a stop) gives the same verdict. The row names the readings.
- **withheld**: Okta is silent and the readings diverge, so the evaluator gives no verdict. The
  row names its open question, a key of `OPEN_QUESTIONS`.
- **gap**: Okta documents an answer, or every reading agrees on one, and the evaluator refuses.
  The row pins today's refusal and the answer it should give.
- **suspect**: the evaluator gives a verdict nothing above supports. The row pins it and names
  the readings that diverge.

`conformanceCorpus.test.ts` asserts every row, and that a withheld or gap row never expects a
verdict, every documented row quotes Okta, every expression of the 2026-12-17 audit is covered,
and the totals per basis hold. A new evaluator behaviour lands with its rows. Supporting a gap,
or withholding a suspect, moves its rows to their new basis in the same change.

The parity table (`src/shared/ruleEvaluator.parity.test.ts`) pins outcomes and the grammar gate
for one user without saying why. The corpus says why. `src/test/factories/ruleCorpus.ts` feeds
the builder's property tests and does not read the corpus.
