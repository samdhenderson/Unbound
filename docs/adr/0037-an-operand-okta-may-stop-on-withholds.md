# 0037: A part Okta may stop on reads as "false, or the rule stops", and a read Okta may refuse withholds the rule

Status: Accepted, 2026-12-18

Narrowed by [0039](0039-group-rules-observed-in-a-live-org.md): a live org showed a stop is that
user's no-match and `OR` short-circuits, so a definite stop now reads as `no-match`. The
"false, or the rule stops" mark stays for parts not observed; `user.status` is refused at save.

## Context

The evaluator's verdict for a group rule must never disagree with Okta's. Several readings in
[0004](0004-absent-attribute-is-null.md) and in the walk answered where Okta is silent.

**`user.status` and the other top-level account fields.** 0004 §2 resolved `user.status`,
`user.id`, `user.created` and the rest from the account's top-level fields. Okta's Classic
reference says that in a group rule `user.$attribute` is a profile attribute, and

> Use `user.getInternalProperty("status")` for group rules.

It lists `STAGED`, `PROVISIONED`, `ACTIVE`, `RECOVERY`, `PASSWORD_EXPIRED`, `LOCKED_OUT` and
`SUSPENDED` ("`DEPROVISIONED` isn't supported for this function"), and documents
`user.getInternalProperty("id")` as "Returns the user's ID". The Identity Engine reference adds
"You can't use the `user.status` expression directly with group rules." What Okta does with a
stored `user.status` (refuse the rule, or read a profile attribute called `status`) is not
documented.

**Parts whose result Okta does not document.** `String.*`, `Arrays.*` and the group functions are
Okta's own functions, and what they do with a `null` argument is Okta's implementation, which
it does not document (except `Arrays.size(NULL)` → `0` and `Arrays.isEmpty(NULL)` → `true`).
Ordering unlike types, an index past a list, and a string, number or list used as a truth value
are SpEL errors, and Okta documents none of them. The walk answered all of these anyway:
`false` for a predicate on `null`, JavaScript truthiness for a string under `&&`, "an unknown
value" elsewhere, so `|| true`, a ternary or a negation could turn them into `match`.

**What is observed.** 0004 §4 records one live observation: a rule that is `!` over a missing
value, standing alone, did not match the user. Nothing else about a stop is observed.

## Decision

**1. A part Okta may stop on reads as "false, or the whole rule stops".** The walk marks the rule
when it evaluates such a part, honouring SpEL's left-to-right short-circuit, so a part the walk
skips never marks it. Every give-up marks it, except where Okta answers a value and the gap is
ours: no group list, `==`/`!=` with a list, text `+` a number or boolean, a not-found
`substringAfter`/`substringBefore`, an empty `replace` target, and a status or id the response
did not carry. A `null` argument to any function marks it, except `Arrays.size` and
`Arrays.isEmpty`, which answer it unmarked as documented.

A flagged `false` is `no-match` under every reading considered: the part answered `false`, it
answered `null` (not a match), or Okta stopped. That last step assumes a stopped rule matches no
one, which the observation above fits and the live check can refute.

| The walk ends with | Marked | Verdict                    |
| ------------------ | ------ | -------------------------- |
| `false`            | either | `no-match`                 |
| `true`             | no     | `match`                    |
| `true`             | yes    | `unevaluable`, `may-throw` |

A clause shown on its own that is a marked `false` is a failed clause (`orStops`), since it fails
an AND either way; a marked `true` or other value withholds `may-throw`.

**2. `!` over `null` is a marked `false`.** The observation rules out `true`, so `!user.x` alone
and under `&&` stay `no-match`; `!user.x || true` and `!(!user.x)` withhold.

**3. A read Okta may refuse withholds the whole rule, wherever it sits.** Short-circuit does not
protect a rule Okta may refuse at save. So `user.<top-level name>` (`top-level-field`), a field we
do not carry such as `user.type` (`field-not-fetched`), and `user.getInternalProperty` with a
name other than `status` or `id` (`internal-property`) fail the grammar gate. A profile attribute
of the same name changes nothing.

**4. `user.getInternalProperty("status")` and `("id")` read the account**, as documented. A status
outside the listed values gives up as `internal-property`.

## Consequences

Rules that matched through a guessed reading now withhold, and `user.status == "ACTIVE" && false`
withholds where it answered `no-match`. The builder's `top-level-field` lint points at
`user.getInternalProperty("status")`. Candidate search narrows by `status eq` for that form only;
no recorded fact pins a user search's `id eq`, so the id adds no search.

Clause order under `||` and `&&` can change the app's verdict, because the walk follows SpEL's
short-circuit order: `X || true` withholds where `true || X` matches. If Okta stops on `X`, its
own answers differ the same way. Visual marks a row whose move can change the verdict
**Order matters** ([rule-expression.md](../rule-expression.md#readings)).

Profile mappings share the evaluator, so a mapping that reads these fields is withheld too.

A live org can collapse the pairs: once Okta is shown to answer a part without stopping, it
stops marking the rule.

[0038](0038-a-value-that-reads-several-ways.md) extends this to values: a function over `null`,
an index past a list and an ordering with `null` carry their readings, and the rule is `no-match`
where every reading misses.
