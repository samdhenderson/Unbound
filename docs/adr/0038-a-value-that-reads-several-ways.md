# 0038: A value Okta leaves open carries every reading, and a verdict stands only where they agree

Status: Accepted, 2026-12-19

Narrowed by [0039](0039-group-rules-observed-in-a-live-org.md): a live org settled many readings
(§3 there). Where one reading is left the walk carries it; where several are left (ordering a
missing value, `missing + text`, `Arrays.get` past the end or on a missing list, a not-found
`substringBefore`) it carries those and still answers
only where they agree. CSV items in `Arrays.contains` are trimmed text, not numbers.

## Context

[0037](0037-an-operand-okta-may-stop-on-withholds.md) made a part Okta may stop on read as
"false, or the rule stops". It covered a predicate. A value function over a missing value
(`String.toLowerCase(user.countryCode) == "us"`), an index past a list, CSV text in an `Arrays`
slot and `+` with a number still gave up, although every reading of them gives the same verdict
for many inputs. The conformance corpus listed 82 such rows as `gap`.

Okta's Classic reference documents three of the forms involved:

> You can use comma-separated values (CSV) as an input parameter for all `Arrays*` functions.
> These values are converted into arrays.

> The following Deprecated functions perform some of the same tasks as the ones in the previous
> table.

It lists `toUpperCase`, `toLowerCase`, `substringBefore`, `substringAfter` and `substring` there,
and lists "The `matches` operator to evaluate a string against a regular expression (Regex)"
among the operators of a condition, with `user.title matches '(?i)engineer'` as a sample. It does
not say whether a CSV item is trimmed or typed, whether `matches` is a full match or a find, what
a function returns for a `null` argument, or how SpEL prints a number joined to text.

## Decision

**1. A value Okta leaves open is a set of readings.** The walk produces `Readings`: two or more
values, each one way Okta may answer, with the reason code to withhold under if they part. An
operator or function over readings runs once per reading (at most 16), and readings that
collapse to one value are that value. A reading that is a stop is not a value: the walk marks
the rule, as 0037 does.

**2. The verdict.** If every reading ends `false` or `null`, the rule is `no-match`: each reading
misses, and a stop misses. If every reading ends `true` and nothing marked the rule, it is
`match`; if marked, `may-throw`. If the readings part, the rule withholds with their reason.

**3. The readings considered.** This table is the whole set, and the code carries exactly these.

| Form                                                                          | Readings                                                   |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------- |
| A function over `null` (the subject)                                          | `null`, the function over empty text, a stop               |
| A predicate over `null`                                                       | the above, and `false`                                     |
| `String.append`, `String.join` over `null`                                    | the above, and the text `null`                             |
| `null` outside the subject                                                    | the above, and the argument ignored (Commons Lang)         |
| `String.join` with a `null` item                                              | the above, and the item skipped                            |
| `Arrays.contains` over a `null` list                                          | `false`, `null`, a stop                                    |
| `Arrays.contains` of a `null` item                                            | the answer for `null`, `null`, a stop                      |
| `Arrays.toCsvString` over `null`                                              | `null`, empty text, a stop                                 |
| `Arrays.add`, `Arrays.flatten` over `null`, `Arrays.get` at a `null` position | withheld                                                   |
| An index past a list, or into `null`                                          | `null`, a stop                                             |
| `>`, `>=`, `<`, `<=` with `null`                                              | SpEL's order (`null` lowest), a stop                       |
| Text `+` `null`                                                               | text and `null` as text, the text alone, a stop            |
| Text `+` a whole number                                                       | `5` (`Integer`) and `5.0` (`Double`)                       |
| Text `+` a boolean                                                            | `true` and `false` as text                                 |
| CSV text written in an `Arrays` slot                                          | split as written or trimmed, each with or without typing   |
| CSV text from an attribute in an `Arrays` slot                                | the readings above, and a stop (the text is not converted) |
| `matches`, a widened regex                                                    | full match and find, `$` as Java places it                 |
| `String.replaceFirst`                                                         | the target as text and as a regex                          |
| A not-found `substringAfter`/`Before`                                         | empty text or the input, and `null`                        |

"The argument ignored" means `replace` and `replaceFirst` return the subject, `substringBefore`
returns the subject, `substringAfter` returns empty text, and `stringSwitch` skips the pair.

No reading renders `null` as the text `null` inside `toLowerCase`, `len`, `substring` or a
predicate. SpEL passes a `null` argument to the Java method as `null`; only concatenation
(`+`, `append`, `join`) turns it into text.

The asymmetry between `matches` and ordering is deliberate. SpEL's `matches` is a full match,
but Okta's page gives `user.title matches '(?i)engineer'` as a title test, which reads as a find,
so both stay. For ordering with `null`, SpEL's comparator is the only non-stop reading anyone
holds; nothing on Okta's pages suggests another.

CSV text with a quote, an empty item, or an item a Java number parse could read differently
(`1e3`, `0x1F`, `+5`, `5d`, `NaN`, `-0`) withholds (`csv-list`), as do `true`, `false` and
`null` in any case where typing changes the answer. A `replaceFirst` target or replacement
holding a regex metacharacter withholds (`replace-target`). A comparison chained without
parentheses (`a == b == c`, `user.a matches "x" == true`) withholds the rule
(`chained-comparison`): SpEL's grammar refuses it. So do `===` and `!==`
(`strict-equality`), a `;` outside a string (`semicolon`) and a leading or trailing `,`
(`stray-comma`), which once answered as `==`, `!=` and nothing; they now withhold the whole
rule.

**Arrays in a group rule.** Okta's Classic page says both "The following functions aren't
supported in these conditions: Conversion, Array, Time" (of conditional expressions) and "Group
rule conditions only allow `String`, `Arrays`, and `user` expressions", with
`Arrays.contains(user.favoriteColors, "blue")` as an allowed sample. The panel follows the
group-rule passage. Nothing on the page settles `Arrays.add`, `Arrays.flatten` or CSV text in a
group rule specifically; the CSV sentence is general.

**4. The safe regex subset grows, behind the same caps.** Counted repetition (`{n}`, `{n,}`,
`{n,m}`, bounds up to 100) expands into copies inside the 512-state cap, and a leading `(?i)`
folds ASCII case as Java does without `UNICODE_CASE`. A pattern using either is `widened`, and
the evaluator answers it only where full match and find agree (`regex-match-mode`).
[0002](0002-linear-time-tenant-regex.md)'s linear-time bound holds: the work is still states
times input.

## Consequences

The 82 `gap` rows close: 81 give their answer, and one becomes `withheld`
(`String.stringContains("Sales,Marketing", user.department)` for a missing department, since
every text contains empty text). Five rows outside the gaps also became `agreed`: three
`spel-syntax` rows over a sparse user, `user.department` alone, and the ternary sample. The
group-rule surface allows `String.replaceFirst`, `Arrays.add` and `Arrays.flatten`.

A form whose readings this record does not settle withholds. Each corpus row names its
readings, so a live observation narrows or widens the table in one place, and adding a reading
can only move a verdict to withheld.
