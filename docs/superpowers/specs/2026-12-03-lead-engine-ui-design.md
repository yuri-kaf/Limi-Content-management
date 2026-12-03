# Lead engine in Limi: private inbox, assignment, Mine/Team, day groups, pain points

2026-12-03. Plan doc (business side): https://claude.ai/artifact/9ytbWqq6CV3khi17RZCoAZ

## What Ashim asked for

- The lead tool is his alone (ashimkaflebiz@gmail.com). He can grant it to teammates later.
- From the tool he hands each found lead to himself or to whichever teammate fits it best.
- Each engine lead carries the pain points we found (our guesses, with evidence) and what we can offer,
  so the first message is strong. Sales then records the real pain points and business state on the call.
- Leads page: "My leads" and "Team" tabs. The list is grouped by day: a low-contrast box per day, titled
  with the date, holding the leads reached out that day.
- UX first: nothing may feel cluttered.

## Decisions (Ashim picked 1 and 2)

1. The engine is its own page, `/engine`, in the sidebar only for people with access. The team's
   Leads page gains nothing engine-specific except the leads handed to them.
2. Leads scope: **My leads** = assigned to me; **Team** = assigned to anyone else, with a person filter.
   No lead shows in both.
3. Access = `users/{uid}.leadEngine: true`, or being the owner email. Only the owner may change that
   flag (Firestore rule), so another admin can't grant themselves the tool.
4. Engine output lives in a separate `prospects` collection, readable only by people with access.
   Taking or assigning a prospect creates a normal lead (source `engine`) and marks the prospect assigned.

## Engine page

A triage inbox that empties, not a second CRM.

- Header line: "24 to review · 6 A-tier · found today 6:10". Right: access button ("Only you" / "You + 2")
  and an overflow menu (Import from file, the bridge until the collectors write directly).
- Tabs: To review · Assigned · Skipped. One filter: tier (All · A · B · C), plus search.
- Desktop: list on the left (day boxes, like Leads), the selected prospect's brief on the right.
  Phone: list, tap opens the brief as a sheet.
- Brief: name, role and brokerage, city; tier and score; contact chips; "Why now" callout; "What we found"
  (pain points, each with its service and evidence link, labelled as our guesses); "What we can offer";
  the opening line with Copy; stats line.
- Actions, sticky at the bottom of the brief: **Take it** · **Assign to…** · **Skip** (with a reason).
  After an action the next prospect opens. Keys: j/k move, t take, a assign, s skip.

## Leads page

- Header: segmented `My leads n | Team n`, stats on the same line (hidden on phones), New lead.
- Status tabs unchanged, counted inside the scope.
- Toolbar: search, source, potential, sort, and in Team only a person filter. The Added by column
  becomes Owner and shows only in Team.
- Day boxes: one low-contrast rounded box per day, newest first. Title "Today", "Yesterday" or
  "Mon 1 Dec"; right side "5 reached out · 2 to contact". Day = when the lead was first reached
  out (`reachedAt`, set when it first leaves To contact), else when it was added. Rows sort inside a box.
- Sidebar badge counts only my follow-ups.

## Lead sheet

- Status row gains the owner chip (admins can reassign).
- Two tabs under the contacts: **Brief** and **History**.
- Brief: engine strip (tier, why now, audit link) when present; **Pain points** with three states
  (our guess, confirmed on the call, not true) and "Add what they told you"; **Services** chips
  (suggested, interested); opening line with Copy; note; facts.
- Confirming, rejecting or adding a pain point writes a line to History.

## Data

Lead: `assigneeEmail`, `assigneeName`, `reachedAt`, `painPoints[]`, `offers[]`, `engine{}`; source `engine`.
Prospect: identity, contacts, `score`, `tier`, `signals`, `painPoints`, `offers`, `whyNow`, `opener`,
`auditUrl`, `stats`, `status` (new, assigned, skipped), `skipReason`, `leadId`, assignee, `foundAt`.

## Out of scope this round

The collectors themselves (Places API, licence-file diffs, audits). They need Ashim's answers on the
Places API card and a service account. Until then, prospects arrive through Import from file.
