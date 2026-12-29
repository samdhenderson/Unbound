# 0040: Okta Workflows is read through its console's own API, read-only and within fixed limits

Status: Accepted, 2026-12-22, by the project owner

## Context

An admin with many Okta Workflows folders cannot search across them. The Flows page filters
only the open folder, and nothing in it looks inside a flow. Someone about to change a group
cannot find the flows that mention it.

Okta publishes no API for reading flows. The Workflows console calls one of its own under
`/app/api` on `https://<org>.workflows.okta.com`. Okta does not document it, support it, or
promise to keep it. The project allows an undocumented read only beside a documented
fallback, and here there is none.

The calls were checked live in one test org as a super admin on 2026-12-22. Three things found
there shaped this decision:

- A flow list carries each flow's `client_token`, which looks like the secret that invokes it.
- A card can hold anything an admin typed, secrets included.
- The host has its own session and its own rate limit, 6,000 requests a minute.

## Decision

**The panel may read Workflows through this API, as an exception for this feature alone.**
These limits are part of the exception:

1. **`GET` only.** Nothing is created, changed, run or switched on or off.
2. **Nine reads, and no others:** the org, folders, Integration Builder projects, what is inside
   a project, the flows in a folder or project part, one flow, the org's flow ids, its flow
   counts, and connections. The panel names a read and its ids; the
   content script builds the path. A tenth read needs this record's limits revisited.
3. **Trimmed in the page.** The content script parses each answer and passes on named fields
   only. `client_token` never leaves the page, nor does text typed where secrets go (below).
4. **Names on disk, the rest in memory.** Nothing read from Workflows is logged or exported. What is
   kept, and where, is below.
5. **Through the scheduler**, in one bucket of its own. A run over many flows is paced at 1,200
   requests a minute or fewer. Runs are paced one by one, not together.
6. **Withhold when the shape is wrong.** An answer that differs from the tested one fails as
   unreadable. It never reads as an empty list or an empty flow, and the panel says when a
   search was incomplete.

**Text typed into a step is shown.** The admin can already read it in Workflows, and the panel
already held it in memory so a search could look through it. Hiding it only meant a search could
say where a match was and not what it was. Limit 4 still covers it.

**Closing the panel does not cost the read.** An org can have over a thousand flows, one request
each.

- `chrome.storage.session` keeps the list and the steps. It is in memory, only the extension's own
  pages can read it, and it goes when Chrome quits. The flows stop at 8 MB of its 10 MB; a flow that does
  not fit is read again.
- IndexedDB keeps the names in the list (folders, flows, cards, apps), and which groups each flow
  mentions in which step. It is plaintext, so descriptions, connection names, which are often emails,
  and all other typed text are left out. It does not expire.
- Steps and mentions are used only while the flow's edit date still matches the list.
- A saved mention can say a flow mentioned a group. It never supports a miss, because a group made or
  renamed since was not looked for.
- **Clear saved flows** deletes both for the org on screen. Other open windows drop what they hold.

**Text typed where secrets go stays in the Workflows page.** Workflows marks no field as secret, so
[`secretFields.ts`](../../src/shared/workflows/secretFields.ts) goes by the card, the field's group,
its name and the shape of what it holds:

- everything typed into a card that sends an API request, and into a field group for a request or
  credentials;
- the key, passphrase, secret and salt fields of encryption, signing and JWT cards;
- a field named like a password, secret, token, API key or authorization;
- text shaped like an authorization header, a signed token or a private key, or JSON that names
  one of the fields above.

The panel is told only that something was typed there, and shows `Not shown`, or one line for a whole
request. A value linked from
another step still shows its source, because a link holds no text. Text set into a secret by name is
kept back with it. A secret typed as ordinary text into an ordinary field is shown. In a table filter
only the shape of each side is checked, and a name typed for a field is not checked at all.

A Workflows tab answers these reads and nothing else. The general request path, the SAML
action and the page readers are refused there, because they are written for the Okta org.

**A flow's order is stated only when its links settle it.** Cards are not listed in running
order. In Okta's public templates, every card in an If/Else branch can also link to the card where
the branches meet, so that link is read as the end of the branch. The order is given when one walk
places every step once and uses every link. Otherwise the steps are shown without numbers, and a step
that only one answer of an If/Else leads to still sits under it.

**A flow kept inside a card is opened as part of the flow that holds it.** If/ElseIf, If Error and
For Each - Ignore Errors each store whole flows in the answer the panel already reads, so opening
them takes no request. Their steps sit under a branch, up to eight flows deep. A branch in no known
order says so, and the rest keep their numbers. One that cannot be read leaves a field marked not
read. A card can also run another flow when it fails, which counts as a call. That setting's layout
comes from Okta's public templates, since the test org has none.

**Older Connector Builder projects come from the org's own record.** No folder or project read
lists them, but `org`, already the first read, carries their ids and names, and `flows` lists each
one. Workflows builds its own connector menu from the same list. The test org has no such project,
so the row's fields come from the console's code. A list in another shape is marked unread, and
the walk goes on.

**A flow that nothing lists is found through itself.** Its own read names its folder's id, and
`flows` lists that folder. The panel asks up to five missing flows at a time and stops after 20 in
a row that lead to no new folder. What is left counts as missing. One production org's 106 older
connector flows were first listed this way, but an older project's name is not in that answer, so
the panel says the name was not read.

**A field is read by the markers Workflows stores beside it.** They say whether a field was added by
hand, picked from a menu or hidden, so a card the panel has never seen still reads. Lookup keeps a
reader of its own. The markers `custom`, `forceHide`, `proxy`, `table` and `expr` are known from
Okta's public templates and have not been confirmed in a live flow. Each is optional, so one that is
missing or in another shape costs a detail of that field and the flow still loads.

**A list or a set of pairs is read without its layout.** Every name and value inside is kept as
text, because an id can be on either side of a pair. The page shows them side by side and does not
say which belongs to which. A table filter's layout is known, so it reads as column, comparison and
value.

**A name an admin typed is kept apart from the panel's own labels.** A Lookup stores its left side
as a field's name, and Assign, Return and Construct store their row names the same way. That text is
searched and shown like any other typed text, and a label from the console is not searched.

**Object Construct nests a dotted name.** Run in the test org, rows named `profile.team` and
`profile.role` returned one `profile` object, so the page nests them. No other card was tested, so
their names stay as typed.

**A link outranks a leftover value.** A number, a true or false, or an object that another card
fills can still hold what was there before, so the link is believed. The inputs of a card that
starts a flow keep what was typed to try the flow out. Those values are dropped, because the flow
never uses them and a search would match them.

**A hidden `expand` card is followed and never shown.** Workflows adds one to pass on a value from
inside an object. The field names the step behind it, and its links are left out of the running
order, where the cards on either side have a link of their own.

**A custom connector's flows are listed through its project.** No folder read returns them, but
the org's flow ids count them, so without the two project reads an org with one connector could
never have a complete list. Projects and their parts are stored as folders are, and shown the
same way. A connector's dropdowns and fields may also use a helper flow, and those uses are not
read, so a helper in a project never claims that nothing calls it.

## Alternatives rejected

- **Send Workflows paths through `makeApiRequest`.** It takes any same-origin path and four
  writing methods, and returns the whole answer. The console has a write beside almost every
  read, sometimes on the same path.
- **Parse in the side panel**, as Okta's API responses are. The raw answer would cross two
  message hops with `client_token` in it.
- **Drop a row that does not parse**, as `parseOktaList` does. A dropped folder or flow would
  make "no card holds this id" untrue without anyone knowing.
- **`POST /group/folderView` for the top folders.** It is a read, and it alone says which top
  folders have subfolders. `GET /group?org_id=` lists the same folders without that field, so
  each top folder costs one more read and `GET` stays the only method.

- **Keep typed text hidden and name only the step and field.** This was the first version. A Lookup
  read as `Row 2`, and an admin had to open Workflows to learn what a match was. It protected
  little, since the same admin can read the text there.
- **Hold request contents in the panel and leave them off the page.** A search could then still
  confirm that a secret is there, so they are not passed on at all.

- **Keep the steps on disk too.** They would survive Chrome quitting, and a secret typed into an
  ordinary field would sit there in plaintext.

## Consequences

- A group id typed inside an API request is not found by search or on the group's page. A miss
  says that request contents and keys are not searched.
- Join and Get Multiple are not read further yet. A value that passes through a Join shows as
  `Not read`.
- Okta can change or remove these calls without notice. The feature then says it cannot read
  Workflows. Nothing else in the panel depends on it.
- Only `<org>.okta.com` orgs are covered. The Workflows address of a preview or EMEA org has
  not been tested.
- The test org has no older Connector Builder projects. One production org confirmed that they
  load with their real names. A flow that leads to no folder is counted as missing.
- A scheduled flow starts with the same card as a helper, and the list's `scheduled` field tells
  them apart. That comes from the console's code, since the test org has no scheduled flow.
- What a signed-out Workflows session returns has not been observed. A 401 or a redirect
  counts as signed out. Anything else that is not the expected JSON counts as not read.
- Flow reads report no rate limit, so their pace is this project's choice and not Okta's.
