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
| Role | two pages | first question *Which describes you?* – two plain options (“I already study at TUM …” / “I am new at TUM …”), because people mix up *mentor* and *mentee* |
| Flow | one long form | five steps in panels; each step appears when the one before is answered (see *Rules*) |
| Corrections | write to the team | logged in: *Edit* in “Change your registration” below the form (email after the change); not logged in: register again, the last registration counts |
| Page text | long text above the form | short intro, *How it works* in three steps, details in expandable sections |
| Semester | only in the text | set automatically for each entry (not shown in the form) – the app filters by it, no more guessing by date |
| Hobbies | mentors: data page, mentees: fixed list | one list for both: the old mentee list plus cycling, cricket/handball/hockey/rugby, skating, writing; grouped by the interest areas the matching uses |
| Languages | data page (exported as IDs) | one searchable list for both, A–Z |
| Birth date | full date | not asked (less personal data; the age rule of the app then has no effect) |
| Subject area | own question | own question, as before (it decides MINGA, Buddy or MIX) |
| Study program | both roles | mentors only, from the TUM list or *Other program*; mentees are not asked |
| Level (Bachelor/Master) | – | taken from the mentor's study program, no extra question |
| Same-gender wish | mentees only | mentors and mentees (*Gender match*); the wish of either side counts |
| Confirmation mail | short thank-you | thank-you with role, name, email and subject area to check, how to correct, next steps, contact addresses |
| Countries | data page | the same data page as before |
| Certificate | link to a request form | mentors get it by email after the semester (MentorMatch makes it) |
| Timestamp, anonymous input, secure storage, own records only, form admins | as on the mentor page | the same |

---

## Create the page

The whole page – text, form, field definitions, rules and confirmation mail – is in [`bayerncollab-page.xml`](bayerncollab-page.xml), in the storage format of BayernCollab.

1. In the space of the mentoring programs: **Create** a new blank page, title e.g. *CIT Mentoring Programs – Registration*.
2. Open the **source editor** (`<>`), delete everything, paste the whole content of `bayerncollab-page.xml`, apply.
3. Replace `[SEMESTER]` (twice) and `[DATE]` in the text.
4. Publish (the form does not show in the preview). Test: at first only step 1 is visible. Choose an option – step 2 appears. Choose the subject area – step 3 for the chosen role appears; then step 4 and 5, one after the other.
5. Check the mails and *Change your registration*: logged in, register once – you get **exactly one** mail (the confirmation), and your entry appears below the form with *Edit*; change something, you get the second mail. Then open the page in a **private window (not logged in)**: the table must show **no entries**. If it shows entries of others, delete the panel *Already registered? Change your registration* and tell the developer.
6. Make 2–3 test registrations, export them (form admin menu → Export → Excel or CSV), drop the file into MentorMatch. Then delete the test entries.
7. Keep the old pages locked and link the new one.

## Every semester

1. **Semester:** edit the page, find the rule *Create ConfiForms Entry* below the text “timestamp and semester” and change the end of its title from `semester=winter-2026-27` to e.g. `semester=summer-2027`. Old entries stay – MentorMatch filters by semester.
2. **Text:** update `[SEMESTER]` and the deadline.
3. **Open and close:** the form macro has a *locked* option (as on the old pages). Unlock it for the registration period.

---

## The form

"Both" = shown for mentors and mentees. The form has five steps, each a Confluence *panel*: 1 Which describes you? · 2 About you · 3 Helping as a mentor / Your start at TUM · 4 What you would like to share · 5 Almost done. The labels are what MentorMatch looks for in the export; small changes are fine (columns can be assigned by hand in the app, and it remembers them).

| Field name | Label | Type | For | Required |
|---|---|---|---|---|
| `role` | I register as | radio: “I already study at TUM …” (mentor) · “I am new at TUM …” (mentee) | both | yes |
| `semester` | Semester | text, set automatically, hidden | both | – |
| `firstName` | First name(s) | text | both | yes |
| `lastName` | Family name (last name, surname) | text | both | yes |
| `gender` | Gender | select: female · male · inter / diverse | both | yes |
| `email` | Email | text, checked | both | yes |
| `nationality` | Nationality | country list (data page) | both | yes |
| `subjectArea` | Subject area affiliation | select: Informatics · Mathematics · ECE | both | yes |
| `language1–3` | Language 1–3 | searchable select, 84 languages A–Z (no English: everybody speaks it) | both | no |
| `hobby1–3` | Hobby 1–3 | searchable select, 44 hobbies grouped by area (“Sports – football / soccer”) | both | hobby 1 |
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

- **Steps:** five *Field Definition Rules* of the type *Show container*, each with *reverse rule* (so they also hide again). Each step opens when a question of the step before is answered:
  - `!role:[empty]` → step 2
  - `role:mentor AND !subjectArea:[empty]` → step 3 for mentors
  - `role:mentee AND !subjectArea:[empty]` → step 3 for mentees
  - `!capacity:[empty] OR !wantsGermanSpeaker:[empty]` → step 4 (these two questions are marked with * by hand)
  - `!hobby1:[empty]` → step 5

  A rule finds its panel by a CSS selector: the panel that contains the anchor of the step (e.g. `.panel:has([id*='cfstepabout'])`). If a rule does not work in BayernCollab, its panel just stays visible: the form still works, only less guided.
- **Timestamp and semester:** as the timestamp on the old mentor page – set when the entry is created, hidden in the form.
- **Confirmation mail** after each registration: the thank-you of the old pages, name, email and subject area to check, what happens next, how to withdraw, the contact addresses.
- **Change your registration:** a panel below the form with a *TableView* of the person's own entries and an *Edit* button. Filter `createdBy:[entry._user] AND !createdBy:[empty]`: only entries the logged-in user created. ConfiForms lets only the owner (or form admins) edit an entry, and people who register without logging in own nothing – so for them the rule below applies. After a change, a second mail (*onModified*) sends the new details. Its condition `!hasChanged(semester):true` skips the update that sets timestamp and semester right after a registration (otherwise everybody would get this mail too).
- **Corrections:** people simply register again with the same email address; the page, the message after sending and the confirmation mail say so. MentorMatch uses only the last registration per semester and email, even if the role changed. After the matching, a new registration does not undo a pair (people write to the team instead).

---

## For developers

The page is generated: change [`src/io/formSpec.ts`](../src/io/formSpec.ts) (fields, options) or [`scripts/make-form-page.mjs`](../scripts/make-form-page.mjs) (texts, layout) and run `npm run form-page`. The demo export and the tests use the same field list.

MentorMatch splits the export by `role`, uses only registrations of the chosen semester (default: the newest; late rounds use the semester of the main round), takes the semester for the mail texts, and derives the level from the study program. Without a subject area (older exports), the field comes from the study program (`FORM_PROGRAM_FIELD`).
