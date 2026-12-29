# Components

Shared UI lives in [`src/sidepanel/components/shared/`](../src/sidepanel/components/shared/). Feature
components live in the folders beside it under `src/sidepanel/components/`, and the tab shells sit at the
top level. This doc holds the rules for building and using shared components. Prop and mode contracts are in
[component-primitives.md](./component-primitives.md), verb strips (the row of actions under a page header) in [action-bars.md](./action-bars.md),
and shell layout in [page-shell.md](./page-shell.md).

Unfamiliar word? See the [glossary](./README.md#glossary).

## Hard rules

1. **Never hand-roll a `<button>`, `<input>`, `<select>`, `<textarea>` or checkbox** in a feature
   component. Use `Button`/`IconButton`/`FilterPill`/`SortPill`, `Input`, `Select`, `Textarea` or
   `Checkbox`. If a shape is missing, add a variant to the shared component instead of inlining bespoke
   classes. The only raw controls are the [documented exceptions](#documented-raw-control-exceptions).
2. **Import from the barrel** `components/shared` (its `index.ts`, the one import point), not deep paths. Six shared components are not in it
   and are imported from their own files: `Icon`, `ClausePhrase`, `ActionBarAction`,
   `ActionBarSelection`, `MenuItemRow` and `PopoverOptionRow` (the last four belong to `ActionBar`,
   `Menu` and `Popover`).
3. **No raw hex and no ad-hoc spacing.** See [design-system.md](./design-system.md).
4. **Icons come from the `Icon` registry** (`shared/Icon.tsx`, typed names, `currentColor`). Never inline
   an `<svg>` in feature code.

## The variant/size convention

Every configurable component uses a `Record<Variant, string>` lookup map plus a composed `baseClasses`
string (`Button.tsx` is the model).

- The size scale is `sm | md | lg`. Three primitives (shared components such as `Button`) extend it:
  `Button` adds `xs` (24px, the recessed step for permanent furniture such as the selection register, the
  action strip's second row for verbs on what you ticked, and the fixed `ActivityBar`, never a page verb,
  an action such as Add or Deactivate), `Icon` is `xs | sm | md | lg | xl` (12/16/20/24/32px) and `LoadingSpinner` is
  `sm | md | lg | xl | 2xl` (16/20/24/32/48px). The scales align name for name, so a spinner standing in
  for a glyph (an icon from the `Icon` registry) takes the glyph's size name. Extend a scale only when a real call site needs the step, in
  Tailwind classes only.
- `Input` and `Select` share one height scale (sm 30px, md 38px, lg 46px, default `md`), so pass the same
  `size` to both in a row. `Select` draws the registry `chevron-down` itself, so never style its caret.
  That scale is not `Button`'s: an `sm` `Input` is 30px beside an `sm` `Button`'s 36px. A field that
  sits beside a button in one row and opens a picker is a `PickerField`, which takes `Button`'s heights
  from `controlHeight.ts`.
- `Button`'s `sublabel` is a small second line under the label, such as the counts a read
  spends (`costPhrase`, "1 request + 1 walk"). A two-line button holds its size's fixed height,
  border included, and takes the label's colour so it keeps the label's contrast. The line caps
  at 128px and truncates. `xs` cannot take one. With a `title` the line is decorative: the title
  is the accessible description and states it in full (`costSentence`), and the name stays the
  label ("Check"). Without one the line is part of the name. While `loading` a two-line button
  keeps its width and its focus (`aria-disabled`, `aria-busy`, click suppressed).
- Status names use the shared `StatusType` (`success | warning | danger | info`), never `error`.
- **`Button`'s `ghost` and `link` are different kinds of quiet.** `ghost` is still a box that keeps its
  horizontal padding, for a toggle or disclosure trigger. `link` drops horizontal padding and underlines
  on hover, so it suits a control that is a phrase in the layout (the count row's `Select all shown`).
  Never use `link` to make a verb quieter: a verb gets `secondary`, and the size scale makes it quiet.

## Choosing a primitive

The barrel (`components/shared/index.ts`) is the catalog, so check it before writing anything.

- Primitives with a written contract in component-primitives.md: `EntityLink` (reference an entity) and its `LinkChip`,
  `RuleExpressionText`, `TextLink`, `WashButton`, `StretchedButton`, `StableWidth`, `Tooltip`, `Menu` + `MenuButton`,
  `Popover`, `Tabs`, `PageHeader`, `HeaderSummary`, `ListRow`.
- `FactList` is the one label-and-value list: a `dl` of `Fact label="…"` children, `layout` `rows`
  (label beside value, the default, right for one fact alone) or `tiles` (label over value, wrapping).
  Leave out a fact Okta did not report rather than stating a stand-in.
- `ReasonMark` is a short word or `Badge` that carries its cause (`Not stated`, `Cancelled`): a
  focusable mark, the reason in a tooltip and read once as its description. Never a `title`.
- `SelectionChips` shows a multi-select's picks as removable chips. `getState` marks a pending
  change on each (`added`, `removed` with a visible **Put back**, `missing`), each with a glyph or
  stroke and a hidden word as well as its tone, so none rests on colour alone. A `missing` chip's
  reason (`getReason`) sits on its alert mark as a `ReasonMark`. Remove and Put back are 24px targets.
- `TimestampFacts` states an entity's Okta dates in a rung body as `FactList` tiles (with how long ago
  when `recency` is set), since the page header states none; a date Okta did not report is left out.
- Controls with their own shape: `ChoiceCard` (one of a few exclusive choices, as a card with a radio
  dot), `DisclosureRow` (a chevron and a label that fold a region), `ProportionRow` (a row filled to a
  percentage) and `LegendItem` (a chart legend entry that can toggle). `SpreadBar` draws a distribution,
  and a segment given `onSelect` is a button.
- `ValueToggle` is a value inside a card that filters by itself (a flow step's values). `onPress` makes it
  an `aria-pressed` button; without it the same look is a plain `<span>`. `lit` fills it when a copy is
  pointed at.
- `Eyebrow` is the one uppercase section-label recipe. `as` is `span` (default), `div`, `h2` or `h3`; use
  `h2` or `h3` only for a heading that joins the document outline.
- Copying: `CopyButton` is a labelled `Button` for a body of text (a list of emails, a CSV). `CopyableId`
  is a truncating `<code>` plus a ghost icon button, for one identifier in a line of metadata.
  `CopyIconButton` is that icon button alone, for an id the surface (the place on screen) already shows another way.
- `ClauseLedger` renders the tree from `explainRuleExpression` with its `&&`/`||` structure intact.
  Its **Raw expression** `Switch` sits on the root's line, beside the connective or "Condition", and
  the line stays in the raw view. `badges` sets a caller's qualifying marks left of the verdict chip,
  wrapping beneath it.

### `BrandMark` and `KeyMark`

`BrandMark` is the Unbound mark: 18 keys that rest as a **U** and roll into a **ring** whenever the mark
is in motion. It reports the panel's relationship with Okta. Pass a `role` (`seal`, `action`,
`progress`, `activity`, `empty`) and that role's `state`, and `resolveMark` in `shared/brandMarkRules.ts`
picks formation and colour. Omit `role` and it is the seal at rest.

- `shape` is `u` (default) or `ring` (the still ring as the rest shape). `colorway` is `ink` (default),
  `primary` or `inverse`, and a status tone overrides it.
- Sizes are `icon` 16px, `inline` 20px, `action` 28px, `masthead` 34px and `seal` 40px. It never animates
  below 24px, under reduced motion, under `data-motion="off"` or with `still`.
- Without `onClick` it is `role="img"` named "Unbound" (or `ariaLabel`), and `decorative` hides it beside
  a text label. With `onClick` it requires `ariaLabel`.
- **Anything that opens an Okta tab wears the still ring.** A `Button`, `LaunchpadVerb` or inline `Icon`
  takes `icon="okta-ring"`, and a node slot takes `<BrandMark shape="ring" size="icon" decorative />`. Such
  a control also spreads `useOktaIntent()`'s handlers (`contexts/OktaIntentContext`), so while it is
  hovered or focused the ring in the Okta context of the panel top (the fixed area above the scroller) lifts. A `LaunchpadVerb` opts in with
  `opensOkta: true`.
- Never use it in list rows as a status or as a generic spinner (use `LoadingSpinner` and `Skeleton`).

`KeyMark` is the engine underneath, and only the panel top (`MenuTrigger`, `OktaContext`) renders it
directly ([page-shell.md](./page-shell.md#the-okta-context)).

## Two conventions that outlive their primitive

**A chip is a proven answer. A non-answer is muted italic text and is never chipped** (a chip is a small
rounded label for one value; `EntityLink`,
`AppScopeIndicator` and `GroupSourceIndicator` follow it). A reference whose entity is gone ("no group in
this org has this id") is a proven answer and keeps its warning chip (`MissingGroupChip`).

**A value that arrives late must not move the text beside it.** Reserve the widest state with
`StableWidth` so a late chip, badge or label lands in a slot already the right size.

## Panes or a section stack

**A detail rung (one entity's detail screen) that answers several questions about one entity uses tabbed
panes (labelled parts of the rung's body) of one card**
(`UserDetailPanel`: Groups / Apps / Profile, through `Tabs`), not a stack of sections. Panes render as
siblings and the inactive ones carry the `hidden` attribute as well as the class. Every tab stays mounted
so each pane keeps its filter and disclosures as local state, and the attribute matters because jsdom (the simulated browser unit tests run in)
loads no stylesheet, so a class-only hide leaves every pane answering `getByRole`. Only the active pane
may load ([state-management.md](./state-management.md)), and a pane's tab shows no count until its load
has returned.

A pane may instead render conditionally when its container lifts all the state it shows
(`GroupDetailView`). A pane with local state worth keeping stays mounted and `hidden` (`SelectionTab`),
and anything in it that fetches, polls or listens is gated on `isActive && pane === key`.

**One question, one load, a few short sections: use the stack.** `RuleDetailView` is a `DetailSection`
stack because a rule has one condition and a few facts about it, most already on the `FormattedRule` the
list was rendering. Its one read, who the rule alone holds, sits in the foot of the _Then add to groups_ card under the rows it counts, waits for a press and quotes its cost; a section's verb (Edit groups) takes the header and a read the foot, so the two never share a corner. Page-level verbs belong to the verb strip, never flex-wrapped at the bottom of a card
([action-bars.md](./action-bars.md)).

## Documented raw-control exceptions

ESLint enforces the raw-control rule outside `components/shared`, and no file outside that folder has an
exception.

Inside `components/shared` a raw element is acceptable only where the semantics fit no `Button` variant.
`FilterToggle` is a raw `<button>` because its open-state wash maps onto no variant and `Button` emits
`aria-expanded` but no `aria-pressed` ([component-primitives.md](./component-primitives.md#the-filter-row)).
`ChoiceCard`, `DisclosureRow`, `ProportionRow`, `LegendItem`, `LinkChip`, `ValueToggle` and a selectable `SpreadBar` segment are raw
`<button>`s for the same kind of reason: each is a shape no `Button` variant draws. So are
`PickerField` (a field that opens a picker dialog, `aria-haspopup="dialog"`) and `Switch`
(`role="switch"` with `aria-checked`, a view setting such as the clause ledger's **Raw expression**;
a filter toggle stays a `FilterPill`).

A filter with no fixed number of values (Flows' apps and folders) is a `PickerField` that opens a searchable
`Modal`, never a row of pills: a filter panel in the docked band cannot scroll. Render the `Modal` beside the
panel, not inside it. React events bubble through a portal, so Escape in the picker would close the panel too.

`MenuItemRow` (`<div role="menuitem">` or `menuitemcheckbox`) and `PopoverOptionRow`
(`<div role="option">`) are not buttons: a menu line needs `aria-checked` and a disabled item that stays
visible and named, and a combobox (a text field with a pop-up list of options) option must not be interactive, because focus stays in the field
(`aria-activedescendant`) and a `<button>` inside `role="option"` is an axe `nested-interactive` violation.

Search fields are not exceptions: compose `Input` + `Icon` + `LoadingSpinner`, or use `SearchDropdown`.

## When to build vs reuse

- Reuse a shared component if one exists, and extend it with a variant or prop if the difference is
  stylistic. Build a new one only for a genuinely new primitive: put it in `shared/`, follow the
  variant/size convention, add it to the barrel, and document it in component-primitives.md if its shape
  is not obvious.
- A primitive with one caller lives beside that caller. The second feature to consume it moves it into
  `shared/` and the barrel, unchanged (`RuleExpressionText` did).
- Every component in `components/shared` has a co-located `.stories.tsx`, a Storybook example of it (`npm run lint:rules` checks it;
  [component-explorer.md](./component-explorer.md) has the templates).
- Split large feature UIs into subcomponents before they pass about 300 lines
  ([state-management.md](./state-management.md)).

## List rows derive; they never fetch

A row in a long list renders a few hundred times, so **a row must not own I/O.** Its whole rendered model
is derived by a pure module from the entity it was given and data already banked in a session cache.
`GroupListItem` is the pattern: `groupSourceSummary.ts` computes the badge, facts and meter state and
cannot fetch. The member-source meter is why: one breakdown costs `ceil(N/200)` paginated requests per
group ([scheduler.md](./scheduler.md)). The row renders a meter only from a breakdown already in the cache
(`useCachedMemberSource`, which has no API access), and otherwise offers an explicit action that hands the
job to a view that can show its cost.

- **Unknown is not zero.** A count not yet loaded renders as absent, not as `0`.
- **Use a bare `memo(...)` rather than a hand-written comparator.** `RuleCard`, `PolicyCard` and
  `GroupListItem` use the default shallow compare (each prop checked for sameness, one level deep), because a hand-written comparator goes stale the moment
  the row renders a field it forgot to compare. Add one only with a measured reason, and enumerate it
  against the render body.
