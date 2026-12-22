# 0039: What a live org did with 54 group rules, and what the evaluator now answers from it

Status: Accepted, 2026-12-19. Corrected the same day: tests 38 B and 41 A were first
transcribed wrongly (38 B as N, 41 A as M); the table and §3 hold the owner's results.

## Context

[0037](0037-an-operand-okta-may-stop-on-withholds.md) and
[0038](0038-a-value-that-reads-several-ways.md) left many answers open: a value Okta does not
document carried every reading, and a verdict stood only where the readings agreed. Each open
point waited on a live check. On 2026-12-19 the maintainer ran one.

**Engine and org.** One Identity Engine org. No Classic-engine org was tested.

**Method.** Each condition was saved and activated as a real group rule, and each user's
membership of its group was read twice. A rule Okta would not save was recorded with its error.
Test 1 ran alone first; the rest ran in nine batches, each with its own control rule and group,
and every control filled with both users at the first read. No membership changed between the
two reads, no activation failed and no rule read back `INVALID`. All test rules and groups were
deleted afterwards.

**The two users.** Both `ACTIVE`, both in Everyone.

- **A**: first name, last name, login, email, department `Sales`, title `VP Engineering`, city
  `San Francisco`, country code `US`, employee number `"4521"` (text), primary phone
  `555.123.4567`, and three custom attributes: `level` 5 (number), `favoriteColors`
  `["blue", "red"]`, `isContractor` true. In the groups `Sales Team` and `admin-east` by hand.
- **B**: first name, last name, login and email only. Every other attribute, the custom ones
  included, was left out of the response (`secondEmail` and `mobilePhone` read `null` for both).

Placeholders stand in for every name, id and email; no org domain is recorded.

## Decision

**1. What the org answered.** M: the user joined. N: the user did not. R: Okta refused the rule
at save (`E0000001`, "Api validation failed: validateRule").

| #   | Condition                                                                                    | A   | B   |
| --- | -------------------------------------------------------------------------------------------- | --- | --- |
| 1   | `user.firstName == "Ada"`                                                                    | M   | M   |
| 2   | `String.len(user.costCenter) == 0`                                                           | M   | M   |
| 3   | `String.len(user.costCenter) == 0 OR user.firstName == "Ada"`                                | M   | M   |
| 4   | `String.stringContains(user.costCenter, "x") OR user.firstName == "Ada"`                     | M   | M   |
| 5   | `user.level < 3`                                                                             | N   | M   |
| 6   | `user.isContractor OR user.firstName == "Ada"`                                               | M   | N   |
| 7   | `!user.countryCode OR user.firstName == "Ada"`                                               | N   | N   |
| 8   | `user.department == "sales"`                                                                 | N   | N   |
| 9   | `String.stringContains(user.department, "sales")`                                            | N   | N   |
| 10  | `Arrays.contains(user.favoriteColors, "BLUE")`                                               | N   | N   |
| 11  | `isMemberOfGroupName("sales team")`                                                          | M   | N   |
| 12  | `true`                                                                                       | M   | M   |
| 13  | `user.department AND true`                                                                   | R   | R   |
| 14  | `!user.department OR user.firstName == "Ada"`                                                | N   | N   |
| 15  | `user.isContractor == "true"`                                                                | N   | N   |
| 16  | `user.employeeNumber == 4521`                                                                | N   | N   |
| 17  | `user.title matches "VP"`                                                                    | R   | R   |
| 18  | `user.title matches '(?i)vp engineering'`                                                    | R   | R   |
| 19  | `isMemberOfGroupNameRegex("admin")`                                                          | N   | N   |
| 20  | `isMemberOfGroupNameRegex("/.*admin.*")`                                                     | N   | N   |
| 21  | `Arrays.contains('us, uk', "uk")`                                                            | M   | M   |
| 22  | `Arrays.contains('10, 20, 30', 10)`                                                          | N   | N   |
| 22b | `Arrays.contains(user.department, "Sales")`                                                  | M   | N   |
| 22c | `Arrays.contains('Sales,Marketing', user.department)`                                        | M   | N   |
| 23  | `user.status == "ACTIVE"`                                                                    | R   | R   |
| 24  | `user.getInternalProperty("status") == "ACTIVE"`                                             | M   | M   |
| 25  | `user.id != null`                                                                            | R   | R   |
| 26  | `String.endsWith(user.email, "…")`                                                           | R   | R   |
| 27  | `isMemberOfAnyGroupName("Sales Team", "No Such Group")`                                      | R   | R   |
| 28  | `user.department == "Sales" and user.city == "San Francisco"`                                | M   | N   |
| 29  | `user.department == "Sales" or user.city == "Nowhere"`                                       | M   | N   |
| 30  | `… == "Sales" && user.city == "San Francisco" \|\| user.city == "Nowhere"`                   | M   | N   |
| 31  | `… == "Sales" OR … == "Marketing" AND user.city == "Nowhere"`                                | M   | N   |
| 32  | `user.firstName == "Ada" OR !user.countryCode`                                               | M   | M   |
| 33  | `Arrays.contains('10,20,30', 10)`                                                            | N   | N   |
| 34  | `user.favoriteColors[0] == "a" OR user.firstName == "Ada"`                                   | M   | N   |
| 35  | `user.countryCode + "x" == "x"`                                                              | N   | N   |
| 36  | `user.employeeNumber > 100`                                                                  | N   | N   |
| 37  | `user.department > "M"`                                                                      | M   | N   |
| 38  | `Arrays.get(user.favoriteColors, 9) == "a" OR user.firstName == "Ada"`                       | M   | M   |
| 39  | `String.substring(user.department, 0, 99) == "Sales"`                                        | M   | N   |
| 40  | `String.substringAfter(user.department, "#") == ""`                                          | M   | N   |
| 41  | `String.substringBefore(user.department, "#") == "Sales"`                                    | N   | N   |
| 42  | `String.replace(user.primaryPhone, ".", "") == "5551234567"`                                 | M   | N   |
| 43  | `user.getInternalProperty("created") != null`                                                | R   | R   |
| 44  | `user.customThing != "x"` (not in the schema)                                                | R   | R   |
| 45  | `Arrays.size(user.getGroups({'group.profile.name': 'Sales Team', 'operator': 'EXACT'})) > 0` | M   | N   |
| 46  | `not (user.department == "Marketing")`                                                       | M   | M   |
| 47  | `user.department eq "Sales"`                                                                 | M   | N   |
| 48  | `user.department === "Sales"`                                                                | R   | R   |
| 49  | `user.department == "Sales";`                                                                | R   | R   |
| 50  | `user.isContractor == TRUE`                                                                  | M   | N   |
| 51  | `user.level + 1 > 5`                                                                         | M   | N   |
| 52  | `user.profile.department == "Sales"`                                                         | R   | R   |

Tests 19 and 20 had no positive control, and A's membership of `admin-east` was not re-read, so
they show only that these two conditions did not match.

**2. A stop is that user's no-match.** Test 6: A joined and B did not, though the right side of
the OR was true for B. The rule stayed active and other users were unaffected. So a stop is
definite, per user, and OR does not rescue it once it is reached. Test 32 shows `OR`
short-circuits left to right: its right side stops for both users (7, 14), yet both matched. The
same laziness for `AND` and for the ternary's branches is generalised (§5). The evaluator now
carries a definite stop as its own value: it reaches the verdict as `no-match`, ends a
connective it is the right side of, and is skipped when the left side decides. A part Okta only
_may_ stop on keeps 0037's mark.

What stops, as seen: a missing value as a truth operand (6 B); `!` over a missing value (7 B) or
over text (7 A, 14 A); an index into a missing list (34 B). `Arrays.get` on a missing list does
not stop (38 B): the index form and the function part here, and the evaluator keeps them apart.

An N cell says "false, or the rule stopped". A verdict below stands only where every reading
still consistent with the table gives it; elsewhere the walk keeps the readings that remain.

**3. The values seen, and the readings they leave.**

- `String.len` of a missing value is `0` (2, 3).
- `String.stringContains` on a missing subject does not stop and is not `null` (4): it is
  `false` for a needle empty text does not hold.
- Ordering a missing value: `missing < 3` matched (5 B) and `missing > "M"` did not (37 B). Three
  readings fit both: null orders lowest; the missing value reads as `0` or `""`; and, with the
  missing value on the left of `>` or `>=`, a stop. The walk answers an ordering only where all three agree
  (so `missing < 3` matches and `missing > 5` does not) and withholds otherwise
  (`null-ordering`): `missing > -1`, `missing >= 0`, `missing < -1`, two missing sides, and a
  missing boolean.
- `Arrays.get` past the end (38 A) or on a missing list (38 B) does not stop and is not `"a"`.
  It reads as `null` or `""`,
  so `!= "a"` matches while `== null` and any ordering of it withhold (`index-out-of-range`).
  An index past the end (`x[9]`) was not tested and keeps its mark.
- `String.substring` past the end clamps (39); `substringAfter` with an absent separator gives
  empty text (40 A). `substringBefore` with an absent separator is not the whole text (41 A):
  empty text, `null` and a stop remain, so `== "Sales"` is no-match and `== ""`, `== null`,
  `!=` and `not` withhold (`separator-not-found`). Neither result is carried to the other
  function.
- `missing + "x"` is not `"x"` (35 B). That rules out only a missing value read as empty text:
  `null` flowing on, the text `"nullx"`, and a stop all remain, so the walk carries those three
  and withholds where they part (`concat-null`), as in `missing + "x" == null` or
  `!= "nullx"`. `missing + 1 > 5` did not match (51 B); `null`, the number read as `0`, and a
  stop remain, so `missing + 1 > 0` withholds.
- `substringAfter` of a missing subject is not empty text (40 B); `null` with the mark.
- CSV text in an `Arrays.contains` list slot is split at its commas, each item trimmed and kept
  as text (21, 22, 33). An attribute's text is a one-item list there (22b); whether a comma in it
  splits is not known, so both readings stand. In `Arrays.flatten`, `Arrays.add`, `Arrays.get`,
  `Arrays.size` and `Arrays.toCsvString` neither the split nor the item types were run, so a
  CSV text there withholds where reading items as text or as typed values parts (`csv-list`).
- `==`, `String.stringContains` and `Arrays.contains` compare with case (8, 9, 10).
  `isMemberOfGroupName` matched across ASCII letter case (11). A name that differs from the
  argument only in accents, spaces or non-ASCII letter case withholds (`group-name-case`):
  Java's `equalsIgnoreCase` and a database collation part on those.
- Unlike types did not match with `==` (15, 16), which is false or a stop. `==` stays no-match
  and carries the mark, so `!=` or `not` over unlike types withholds. Text ordered against a
  number does not match (36). Text orders lexicographically (37 A).
- `String.replace` reads its target literally (42).
- `user.getGroups` with one exact-name criterion answers by name (45).

**4. A rule Okta refuses at save never runs, and says so in its type.** Tests 13, 17, 18, 23,
25, 26, 27, 43, 48, 49 and 52 were refused. Each withholds under a reason code in
`RefusedAtSaveReason`, so a caller reads "Okta refuses this" from the type: `strict-equality`,
`semicolon`, `top-level-field`, `matches-operator`, `refused-function`,
`internal-property-name`, `profile-path` and `condition-not-boolean`. The `matches` operator was
evaluable before; it is not now, and its lint says Okta refuses it.

Test 44 (an attribute not in the schema) and test 13 for B (whose department is missing, so its
type does not show) were refused because of the schema, which a user object does not carry. A
rule that exists was accepted when saved, so the evaluator answers those from the user alone;
the builder's schema lints catch them before save.

**5. What is generalised, along the same mechanism.** Rows the corpus cites to this section are
generalisations, not tested shapes:

- `AND` short-circuits as `OR` does (32), and the ternary evaluates only its chosen branch:
  both are SpEL's lazy operators, and only `OR` was run.
- Okta's parser is SpEL, whose word operators are case-insensitive keywords. `and`, `or`,
  `not`, `eq` and `TRUE` were run (28, 29, 46, 47, 50); `ne`, `lt`, `le`, `gt`, `ge` and any
  letter case of `and`, `or`, `not`, `true` and `false` are read the same way. `user["department"]`
  stays suspect.
- `!==` refuses as `===` does (SpEL has neither); any other top-level field refuses as `status`
  and `id` do; any name `user.getInternalProperty` does not document refuses as `created` does.
- The stop for a missing truth operand holds under AND, on either side, as the whole condition
  and as a ternary test. `!` over text stops for text Spring cannot read as a boolean; text such
  as `"true"` stays withheld.
- A condition, or an AND or OR operand, that is a number or a list for this user refuses at save
  as text does (13 A). The whole condition counts, not only an operand.
- The ordering readings of §3 hold mirrored (a missing value on the right of `<` or `<=` may
  stop) and for `<=` and `>=`.
- Text against a number does not match under any ordering.
- The unlike-type mark covers `Arrays.contains` with a needle of another type than an item.
- A missing value joined with `+` to text on either side carries the three readings of §3.
- A missing list given to `Arrays.contains` does not match whatever the needle.
- A missing list indexed past the end stops as an index into it does (34 B).
- `Arrays.get` on a missing list reads the same at any position as at 9 (38 B), and as `null`
  or `""` like a position past the end.
- `getGroups` with one exact-name criterion matches only that name, not one it begins.

**6. What stays open.** Whether `isMemberOfGroupNameRegex` needs a full match and what a leading
`/` means (19 and 20 are inconclusive). The value of `missing + text` and `missing + number`.
How a missing value orders beyond the agreement in §3. What `Arrays.get` past the end or on a missing list returns.
What `substringBefore` returns for an absent separator.
What the substring functions return for a missing subject (40 B and 41 B rule out only the
literals tested). Whether `isMemberOfGroupName` folds accents, spaces or non-ASCII case. Whether
the other group-name functions ignore case. Whether unlike types are unequal or stop. How CSV
items are typed outside `Arrays.contains`. What `!` does with text Spring reads as a boolean,
with a number or a list. Classic-engine orgs, and any org but this one.

## Consequences

- The facts `stringEndsWithAccepted` and `anyGroupNameAccepted` are verified false.
  `getInternalPropertyStatus` stays pending: its type holds a full status list, and the check
  saw only that an `ACTIVE` user reads `"ACTIVE"` while `user.status` is refused.
- `String.endsWith` and `isMemberOfAnyGroupName` stay in the group-rule surface's list so a
  condition already written with one reads as written; the catalog calls them never evaluable,
  and the sentence editor does not offer them.
- The candidate search refuses `<` and `<=` (`null-orders-lowest`): a user without the attribute
  matches, and no search returns users without it. It refuses `>` below zero and `>=` at or
  below it (`null-as-zero`), which a missing value read as `0` meets. Name-based group functions
  also wait on a new pending fact, `groupSearchFoldsCase`, since `isMemberOfGroupName` matched
  across case.
- Every consumer that names the group a reference points at (the clause ledger, the blast
  radius, the user comparison) goes through the evaluator's one name matcher, `findGroupByName`,
  and inherits its withhold.
- Lints: a clause Okta refuses at save is a `refused-at-save` problem; `matches-mode` is gone;
  the group-reference lint counts names as the evaluator matches them; the case-variants
  sentence states that `==` matches case exactly.
- The conformance corpus cites §1 for rows the tests cover and §5 for generalised ones.
- `ruleEvaluator.liveObservation.test.ts` holds both users and every row.
- 0004 §4's standalone `!` observation is confirmed and widened: `!` over a missing value stops
  wherever it sits. 0037's "may stop" mark stays for parts not observed. 0038's readings collapse
  where §3 leaves one, and narrow where it leaves several.
