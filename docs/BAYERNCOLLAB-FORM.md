# BayernCollab registration page

One page with one ConfiForms form for mentors **and** mentees of all three programs (MINGA, Buddy, MIX). It replaces the two old pages (`mentors2018`, `mentees2018`) and keeps their structure, settings and most of their texts. MentorMatch reads its export directly.

## Why one form

- **One export per round** instead of two – nothing to forget or to mix up.
- **The same option lists for both roles.** The old forms drifted apart: mentors chose hobbies from a data page (exported as IDs), mentees from a fixed list (exported as numbers), languages came from another data page. So hobbies and languages could not be compared.
- **One page to maintain.** For promotion, you can still send the link to mentors and to mentees separately.

The app still reads the two old exports, so nothing breaks during the change.

## What changed compared to the old pages

| | Old pages | New page |
|---|---|---|
| Role | two pages | first question *I register as* (Mentor / Mentee); the questions of the other role are hidden |
| Semester | only in the text | set automatically for each entry (not shown in the form) – the app filters by it, no more guessing by date |
| Hobbies | mentors: data page, mentees: fixed list | one fixed list for both (the old mentee list) |
| Languages | data page (exported as IDs) | one fixed list for both |
| Birth date | full date | not asked (less personal data; the age rule of the app then has no effect) |
| Subject area | own question | own question, as before (it decides MINGA, Buddy or MIX) |
| Study program | both roles | mentors only, from the TUM list or *Other program*; mentees are not asked |
| Level (Bachelor/Master) | – | taken from the mentor's study program, no extra question |
| Same-gender wish | mentees only | mentors and mentees (*Gender match*); the wish of either side counts |
| Confirmation mail | short thank-you | thank-you with name, email and study program to check, next steps, contact addresses |
| Countries | data page | the same data page as before |
| Certificate | link to a request form | mentors get it by email after the semester (MentorMatch makes it) |
| Timestamp, anonymous input, secure storage, own records only, form admins | as on the mentor page | the same |

---

## Create the page

The whole page – text, form, field definitions, rules and confirmation mail – is in [`bayerncollab-page.xml`](bayerncollab-page.xml), in the storage format of BayernCollab.

1. In the space of the mentoring programs: **Create** a new blank page, title e.g. *CIT Mentoring Programs – Registration*.
2. Open the **source editor** (`<>`), delete everything, paste the whole content of `bayerncollab-page.xml`, apply.
3. Replace `[SEMESTER]` (twice) and `[DATE]` in the text.
4. Publish. Test: choose *Mentor* – the mentor questions appear; choose *Mentee* – the mentee questions appear instead.
5. Make 2–3 test registrations, export them (form admin menu → Export → Excel or CSV), drop the file into MentorMatch. Then delete the test entries.
6. Keep the old pages locked and link the new one.

## Every semester

1. **Semester:** edit the page, find the rule *Create ConfiForms Entry* below the text “timestamp and semester” and change the end of its title from `semester=winter-2026-27` to e.g. `semester=summer-2027`. Old entries stay – MentorMatch filters by semester.
2. **Text:** update `[SEMESTER]` and the deadline.
3. **Open and close:** the form macro has a *locked* option (as on the old pages). Unlock it for the registration period.

---

## The form

"Both" = shown for mentors and mentees. Role fields carry their question as help text, so question and field disappear together when the other role is chosen. The labels are what MentorMatch looks for in the export; small changes are fine (columns can be assigned by hand in the app, and it remembers them).

| Field name | Label | Type | For | Required |
|---|---|---|---|---|
| `role` | I register as | select: Mentor · Mentee | both | yes |
| `semester` | Semester | text, set automatically, hidden | both | – |
| `firstName` | First name(s) | text | both | yes |
| `lastName` | Family name (last name, surname) | text | both | yes |
| `gender` | Gender | select: female · male · inter / diverse | both | yes |
| `email` | Email | text, checked | both | yes |
| `nationality` | Nationality | country list (data page) | both | yes |
| `subjectArea` | Subject area affiliation | select: Informatics · Mathematics · ECE | both | yes |
| `language1–3` | Language 1–3 | select (fixed list) | both | no |
| `hobby1–3` | Hobby 1–3 | select (old mentee list) | both | hobby 1 |
| `studyProgram` | TUM study program | searchable select (TUM programs and *Other program*) | mentor | – |
| `germanSkills` | German skills | yes / no | mentor | – |
| `capacity` | Mentoring capacities | 1 · 2 · 3 | mentor | – |
| `availableFrom` | Availability | date | mentor | – |
| `preferredCountry` | Preferred mentee country | country list | mentor | – |
| `homeCountry` | Country of home university | country list | mentee | – |
| `homeUniversity` | Home university | text | mentee | – |
| `arrivalDate` | Arrival date | date | mentee | – |
| `wantsGermanSpeaker` | German speaking mentor preference | yes / no | mentee | – |
| `wantsSameGender` | Gender match | yes / no | both | no |
| `comments` | Additional information | text area | both | no |
| `commitment` | Commitment | checkbox | both | yes |
| `consent` | Confirmation | checkbox (privacy text as before) | both | yes |

Role fields are not required in ConfiForms (a hidden required field could block the form); MentorMatch handles empty values. The option lists are in [`src/io/formSpec.ts`](../src/io/formSpec.ts). Option ids are readable words (e.g. `board-games-chess-card-games`), so the app reads the export whether ConfiForms writes ids or labels.

### Rules

- **Show by role:** five *Field Definition Rules*, all watching `role`. `role:mentor` shows the mentor fields and hides the mentee fields; `role:mentee` does the opposite; `role:[empty]` hides both blocks until a role is chosen. ConfiForms does not undo a *Show field* rule by itself, so each case has its own rule.
- **Timestamp and semester:** as the timestamp on the old mentor page – set when the entry is created, hidden in the form.
- **Confirmation mail** after each registration: the thank-you of the old pages, name, email and subject area to check, what happens next, how to withdraw, the contact addresses.

---

## For developers

The page is generated: change [`src/io/formSpec.ts`](../src/io/formSpec.ts) (fields, options) or [`scripts/make-form-page.mjs`](../scripts/make-form-page.mjs) (texts, layout) and run `npm run form-page`. The demo export and the tests use the same field list.

MentorMatch splits the export by `role`, uses only registrations of the chosen semester (default: the newest; late rounds use the semester of the main round), takes the semester for the mail texts, and derives the level from the study program. Without a subject area (older exports), the field comes from the study program (`FORM_PROGRAM_FIELD`).
