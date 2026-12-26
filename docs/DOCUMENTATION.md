# MentorMatch – Documentation

This document explains the problem, the process and how the app works. For day-to-day use, see the [user guide](USER-GUIDE.md).

---

## 1. Problem

The CIT mentoring programs connect international students (mentees) with students at TUM (mentors):

| Program | Field | Contact |
|---|---|---|
| MINGA Mentoring | Informatics | minga-mentoring.asa@xcit.tum.de |
| Buddy Program | Mathematics | minga-mentoring.asa@xcit.tum.de |
| MIX Mentoring | Electrical and Computer Engineering | mix-ece.asa@xcit.tum.de |

Both groups register in BayernCollab (Confluence forms). Every semester the team must:

1. pick the current registrations from an export that contains all semesters,
2. find good pairs under fixed rules (same field, capacities, wishes),
3. write one mail per pair and a mail to everybody without a partner,
4. handle late registrations and withdrawals for weeks after the main round, without sending anybody the same news twice,
5. invite everybody to get-togethers.

Done by hand, this takes days, is error-prone and depends on one person's knowledge. MentorMatch makes it repeatable.

### Goals

- **No installation.** Staff use Windows PCs with restricted rights. The app is one HTML file that runs offline in any browser.
- **Privacy.** Personal data never leaves the browser. No server, no upload.
- **Explainable.** Every pair shows why it was made. Every result Excel documents the rules used.
- **Human in the loop.** The app prepares; a person checks and sends.

---

## 2. Overview

```
BayernCollab exports ─┐
(mentors, mentees)    ├─► MentorMatch.html ─► pairs (review) ─► mails (Outlook) 
newest result Excel ──┘          │
                                 └─► new result Excel (= memory for the next round)
```

The app has three modes:

| Mode | Input | Output |
|---|---|---|
| **Main round** | the export (new form: one file; old forms: two files) | pairs, all mails, result Excel |
| **Late round** | the export + newest result Excel | new pairs, mails for changes only, result Excel |
| **Broadcast mail** | newest result Excel | personal mails to a chosen group |
| **Certificates** | newest result Excel | one PDF certificate per mentor, attached to a mail |

---

## 3. Semester process

```
registration open ──► deadline ──► MAIN ROUND ──► late round 1 ──► late round 2 ──► … ──► end of semester
                                   all mails       only changes      only changes
                                   result v1       result v2         result v3
```

- The **main round** runs once, after the registration deadline. Everybody gets a mail, including rejections. The rejection text says that late registrations may still lead to a match.
- A **late round** runs whenever needed: new registrations, withdrawals, or both. It can be for one person.
- **On-time registrations have priority** over late ones; earlier late registrations over newer ones.
- After every round, the result Excel is saved as a **new version** (date and time in the name). It is the only memory of the app.

### Responsibilities (recommended)

- One person runs the rounds of a semester. Two people with different Excel versions would split the memory.
- All result Excel versions live in one team folder. They contain personal data: keep them on an approved drive and delete them after the semester according to the data protection rules.

---

## 4. Input data

### 4.1 Exports

The app reads `.xlsx`, `.xls`, `.csv` (comma, semicolon or tab; UTF-8 or Windows-1252) and HTML tables. Both files can be dropped together; the app detects which file holds mentors and which mentees (by typical columns and the file name).

Repairs for known export problems:

- header lines wrapped in extra quotes,
- broken encodings (`M√§rz`, `MÃ¤rz` → `März`),
- German long dates (`16. November 1999`), epoch milliseconds, Excel serial dates, ISO dates,
- the ConfiForms comment prefix (`03. November 2017 10:02 Anonymous …`),
- two columns with the same name (`Student status at TUM`): the values decide which is the study program and which the subject area.

**New registration page** ([BAYERNCOLLAB-FORM.md](BAYERNCOLLAB-FORM.md)): one export for both roles. The app finds the role column (*I register as*) and splits the rows into mentors and mentees (`splitByRole` in `importer.ts`); the role options describe the situation (“I already study at TUM …”), and the app reads them by option id or label (`ROLE_BY_LABEL`). With a *Semester* column, the app filters by semester instead of by date; the semester of the main round is stored in the *Rounds* sheet and used in late rounds and in the mail texts.

### 4.2 Column mapping

Columns are found by name: form labels (`Family Name *`), export names (`Family name (last name, surname)`) and field names (`familyname`). If a required column is not found, the user chooses it once; the choice is remembered in the browser.

Required: first name, last name, email, subject area or study program. Without a subject area, the field comes from the study program (`FORM_PROGRAM_FIELD` in `src/io/formSpec.ts`). The new form asks only mentors for their study program.

### 4.3 Normalization

| Value | Rule |
|---|---|
| Field | from subject area; fallback: study program. Unknown codes (e.g. `1`) → the user maps them once. |
| Level | BSc / MSc / Exchange, from the study program |
| Countries | one name per country (`England`, `Wales` → United Kingdom; `Holland` → Netherlands; `Persia` → Iran …) |
| Languages | one English name (`Spanisch`, `español (native)` → Spanish). English is ignored for matching. Internal IDs are compared as they are; an ID that more than 60 % of all people give counts as English. |
| Yes/no | `yes`, `ja`, `true`, `x`, `1`, `yes, I prefer …` → yes |
| Capacity | 1–3 (other values → 1, more than 3 → 3) |

### 4.4 Current registrations and duplicates

- The export contains every registration ever made. The app finds the current round automatically: the newest block of registrations without a gap of more than 45 days. The user can change the date. In late rounds the date of the main round is used, and people from the memory always count.
- The same email twice: the newest registration counts. This is also the rule people are told: to correct something, they register again. In the one-form export it holds per semester even across roles (mentor → mentee), see `latestPerPerson` in `src/io/importer.ts`.
- After the matching, a new registration does not undo a pair: someone with a pair who registers again in the other role is left out of the round.
- Same name with different emails: hint only.

---

## 5. Matching rules

### 5.1 Hard rules (never broken)

- A mentee has at most one mentor.
- A mentor gets at most the number of mentees given in the form (1–3). An optional global cap (1 or 2) can be set.
- Fields: same field, or Mathematics ↔ Informatics if necessary (can be switched off). **ECE only with ECE.**
- Nobody is paired with themselves (same email in both forms).
- Optional: the same-gender wish as a hard rule (default: strong wish).

### 5.2 Priorities (strict order)

When places are short, the app decides in this order. A higher rule always wins over all lower rules together.

1. **As many mentees as possible** get a mentor.
2. **Registration priority:** on-time mentees before late ones; earlier late rounds before newer ones.
3. **Fewest extra mentees:** a mentor gets a 2nd mentee only if nothing else works. Two mentors with two mentees each come before one mentor with three.
4. **Fewest cross-field matches** (Math ↔ Informatics).
   The app has one setting for rules 3 and 4, *Rules… › If there are too few mentors*: mix the fields first, then 2nd mentees (default); 2nd mentees first, then mix; or never mix.
5. **Mentor waiting time:** mentors from earlier rounds get new mentees before new mentors.
6. **Best total score** (see 5.3).

### 5.3 Score (soft preferences)

Each pair gets points. The weights can be changed in the app (*Rules & weights → Weights*); they are written into the result Excel.

| Criterion | Default | Rule |
|---|---|---|
| Shared hobby | +12 | per shared hobby; priority 1 of the list counts fully, 2 → 80 %, 3 → 60 % (average of both sides) |
| Similar interests | +3 | different hobbies from the same area (outdoors, sports, culture, creative, games, social/travel) |
| Shared language | +8 | per shared language except English, weighted by priority |
| German-speaking wish | ±15 | mentee wants a German-speaking mentor: bonus if met, penalty if not |
| Same-gender wish | −30 | if the mentee or the mentor wants it and it is not met |
| Preferred country | +10 | mentor's preferred country = mentee's nationality or home-university country |
| Same study program | +6 | otherwise: same level (BSc/MSc) +4 |
| Late availability | up to −10 | mentor available after the mentee arrives; full penalty from 30 days |
| Age gap | up to −6 | from 5 years; full penalty from 10 years |

---

## 6. Algorithm

The assignment is a **min-cost max-flow** problem on a bipartite network:

```
source ─(1, priority)─► mentee ─(1, cost of pair)─► mentor ─(1 per place, k · SLOT)─► sink
```

- Each mentee can send one unit of flow; each mentor has one edge per place.
- Pair cost = `(maxScore − score) + CROSS·[different field] + MENTOR_WAIT·rank(mentor)`.
- The k-th extra place of a mentor costs `k · SLOT` (convex, so load is spread).
- The source edge of a mentee costs `PRIORITY·rank(mentee)`.

**Tiers.** The constants are built from the data so that one unit of a higher tier is larger than the largest possible sum of all lower tiers. This turns the weighted sum into a strict (lexicographic) order of the rules in 5.2. Integer costs keep the calculation exact.

**Solver.** Successive shortest paths with Dijkstra and node potentials. It yields a maximum flow, and among all maximum flows the one with the lowest cost: a **global optimum**, not a greedy one. 400 mentees × 300 mentors take well under a second.

**Why priority never costs a match.** The sets of mentees that can be matched together form a matroid (transversal matroid). Therefore a maximum matching exists that contains a maximum set of preferred mentees; preferring on-time mentees never reduces the number of matches.

**Fixed and forbidden pairs.** Pairs from earlier rounds and pairs the user pinned are placed first and use up places. Pairs the user released are excluded.

**Needs a look.** The review step has a view with only the pairs that need a human decision (`src/io/attention.ts`): a manual pair against the rules, another field, a same-gender or German wish not met, a mentor who is available 14 or more days after the mentee arrives, or a mentor over capacity. Small things (an age gap, a few days later) are left out on purpose, so the list stays short. In a late round, the table starts with *New in this round*.

**Manual changes in the matching step.** *Review* opens the pairs that need a look one after the other; *Keep pair* marks a pair as checked and pins it. Each pair opens in the details beside the list. *Change mentor* lists mentors in the order of the rules (fitting, same field, free place, score) and pins the choice. *Change mentee* works from the mentor's side (mentees without a mentor first, then same field, on time, score): choosing a mentee who has another mentor X swaps the two mentees if the old mentee fits X; otherwise the old mentee becomes unmatched. Mentees in pairs from earlier rounds are never offered. With a free place, the mentee can also be added as an extra mentee. The logic is in `src/io/manual.ts`; the panel shows its preview before the click. *Release this pair* keeps both people and forbids the pair. *… left the program* marks a withdrawal: all current pairs are kept and only the open people (the partner) are matched again, so nothing else moves. Every change can be undone (last 20 steps).

The engine (`src/engine/`) is a dependency-free TypeScript library and can be used without the UI.

---

## 7. Rounds and the memory (result Excel)

### 7.1 Sheets

| Sheet | Content |
|---|---|
| Matches | one row per active pair: pair since, new in this round, program, both people, score, shared hobbies/languages, notes, load of the mentor, chosen by hand (in this round) |
| Mentees without match | with the reason and the last mail they got |
| Mentors without match | the same for mentors (either side can be the larger one) |
| Mentor places | every mentor: places, used, free, mentees – free places first (useful for late rounds) |
| **Status** | **memory:** one row per person |
| **Rounds** | **memory:** one row per round |
| Settings | rules and weights used |

**Status** columns: Email · Role · First name · Last name · Field · Registered in · Status (matched / no match / withdrawn) · Partner (email) · Pair since · Last informed about (Match / No match / Partner withdrew) · Informed in · Withdrew in · Earlier partners (email).

*Earlier partners* are partners of a saved pair that ended because one of the two left the program. The certificates need them: a mentor whose mentee left still gets one.

**Rounds** columns: Round · Date · Registrations from · Semester · New mentees · New mentors · New pairs · Withdrawals.

The app reads these sheets by column name, so sorting rows or adding columns in Excel is fine. Do not rename the sheets *Status* and *Rounds*.

### 7.2 What happens in a late round

1. Every person in the export is looked up in the memory (by role and email). Unknown people are **new** and get the current round as registration round.
2. People marked as withdrawn stay withdrawn.
3. Pairs from earlier rounds stay **fixed**, unless one person is withdrawn – then the pair ends.
4. People in the memory but **missing in the export** keep everything: their pairs stay, they get no mails, a missing mentor gets no new mentee. The app shows a hint.
5. The engine matches the open mentees to the free places, with the priorities of 5.2.

### 7.3 Which mails a round produces

| Situation | Mail |
|---|---|
| New pair | match mail to mentor and mentee |
| Partner withdrew | info mail to the remaining person (says “a new match follows” if there is one) |
| No partner, not told yet | rejection (“no fitting partner for now – we will contact you if this changes”); the same for mentees and mentors, without saying which side was larger |
| No partner, already told | nothing |
| Pair unchanged | nothing |

A late round without changes produces no mails.

### 7.4 Safety checks

- The mode follows the files: a result Excel → late round; only exports → main round, with a visible note that the main round was chosen because no result Excel was dropped. The user can always change it.
- Warning in a main round if a round was already saved in this browser in the last 5 months (a second main round would mail everybody again).
- Several result Excels dropped at once: the one with the latest round (then the latest save) is used, with a note.
- A file without an email or subject-area column is refused instead of replacing an export.
- Version name with date and time; old versions stay.
- Warning if a newer state was saved in this browser than the loaded file.
- Warning if the loaded file is older than 5 months.
- Warning before saving if the mails of the round were not downloaded or opened yet; green confirmation with the file name after saving; a note if the result changed after the last save.
- The browser asks before the tab is closed while a result is not saved.
- Semester check: the semester in the mail text is compared with the semester of the data (the middle arrival date of the mentees: from July → winter semester, else summer semester; without arrival dates, the date of the main round). A mismatch shows a one-click fix.
- Test mode (`toTestAddress` in `src/io/email.ts`): every mail goes to one address, with `[TEST]` in the subject and the real recipients in the first line; also for the Word list and BCC. Only for the open tab (not stored). The result Excel gets `_TEST` in its name and does not count as a saved round; loading it as memory shows a warning.
- Suggestion to merge a person whose email changed (same name, old address missing, new address new).

---

## 8. Mails

### 8.1 Templates

Templates are in English and can be edited in the app (saved in the browser). Placeholders: `{{name}}`. Conditional parts: `{{#name}}…{{/name}}` (shown if the value is not empty) and `{{^name}}…{{/name}}` (shown if it is empty).

| Template | Main placeholders |
|---|---|
| Match | mentor/mentee names, emails, study programs, home university, arrival date, sharedHobbies, sharedLanguages |
| Mentee / mentor without match | firstName, program |
| Partner withdrew | partnerRole, partner names, newMatch |
| Broadcast | firstName, role, matched, partnerRole, partnerNames, program |

All templates also have program, programEmail, semester, signature. The program follows the mentee's field (the person's own field for broadcasts). The program address is in CC for round mails (switchable), never for broadcasts.

### 8.2 Ways to send

| Way | For | Notes |
|---|---|---|
| **Outlook package** | many mails, classic Outlook on Windows | creates drafts in a new folder, user checks, types SEND once |
| Open (mailto) | single mails, any mail program | some programs cut links longer than ~2000 characters (marked “long”) |
| `.eml` drafts (ZIP) | classic Outlook | opens each as a new, unsent message |
| Word mail merge | broadcasts if scripts are blocked | recipient list as Excel; text written in Word |
| BCC groups of 50 | quick, non-personal broadcasts | — |

### 8.3 Certificates

`src/io/certificate.ts` builds one A4 PDF per mentor with pdf-lib: letterhead, “To whom it may concern”, place and date, title, a short generic text (program, subject area, semester, number of mentees), the signature image, the signer and a footer. All texts are templates with placeholders and can be edited in the app. The standard PDF font is used, so the file stays small; letters outside Windows-1252 lose their accent (`Yılmaz` → `Yilmaz`). The signature (PNG) and an optional logo (PNG or JPG, top right) are chosen by the user and stored in the browser only on request – no logo is part of the code.

**Lock:** by default each PDF is encrypted with the standard PDF permissions (`@pdfsmaller/pdf-encrypt`, AES-256): it opens without a password and can be printed, but cannot be changed, commented or copied. The owner password is random and not kept; to change a certificate, make a new one. PDF permissions stop normal editing in PDF readers, but they are not a digital signature: special tools can remove them.

**Digital signature (optional):** with a personal certificate file (.p12 / .pfx) and its password, each PDF is signed instead of locked (`src/io/sign.ts`: `@signpdf` for the signature field and the PKCS#7 signature, `node-forge` to read the certificate). PDF readers show who signed; any change to the file makes the signature invalid. Whether a reader shows the signer as *trusted* depends on the certification authority of the certificate and on the reader's trust list. The certificate file and its password stay in the open browser tab and are never stored. No time-stamp server is used (that would need the network), so the signing time is the computer's time.

### 8.3a Settings file

*Save settings to a file* (menu at the top right) writes rules, mail templates, certificate texts, signer, signature image, logo and column choices into one JSON file; *Load settings from a file…* applies it in another browser – e.g. on a new computer or for a colleague. The settings file contains the signature image: keep it like the result Excels. Certificate files and passwords are never part of it.

Delivery: the Outlook package and the `.eml` drafts carry the PDF as an attachment (`attachments/…` in the ZIP, `Attachments.Add` in the script; `multipart/mixed` in the .eml). A ZIP with only the PDFs is also offered.

### 8.4 Outlook package – how it works

The ZIP contains `mails.json`, `outlook-import.ps1` and `START - Put mails into Outlook.cmd`. The `.cmd` starts Windows PowerShell with `-ExecutionPolicy Bypass` for this one script. The script uses Outlook's COM interface:

1. creates the folder *Drafts › MentorMatch ‹round› ‹date› ‹time›* (stops if it already has items – protection against running a package twice),
2. creates one draft per mail and saves it,
3. opens the folder in Outlook and waits,
4. sends all drafts still in the folder after the user types `SEND` (case-sensitive). Deleted drafts are not sent.

Requirements: classic Outlook (not “new Outlook”), PowerShell allowed on the PC. Outlook may ask once whether a program may send mail. If IT policy blocks scripts, use the other ways.

---

## 9. Edge cases

| Case | Behaviour |
|---|---|
| Same person as mentor and mentee | never paired with themselves; hint |
| Same name, different email | hint “registered twice?” |
| Email changed between rounds | merge suggestion; otherwise the person would count as new |
| Person missing in the export | no change, hint |
| Mentor lowers capacity after matching | keeps mentees, gets no new ones |
| Field changed after matching | pair stays (fixed) |
| Mentor with 2 mentees when a new mentor arrives | no redistribution; existing pairs are already in contact |
| Withdrawn person registers again | stays withdrawn until taken back in |
| Hobbies as IDs on one side, names on the other | warning; matching without hobbies |
| Very large rounds | exact up to several hundred people per side |

---

## 10. Settings stored in the browser

`localStorage`, key prefix `mentormatch:` – no personal data:

| Key | Content |
|---|---|
| `config` | rules and weights |
| `mail` | templates, programs, signature, semester |
| `mapping:mentor`, `mapping:mentee` | manual column choices |
| `fieldValues` | manual field choices for unknown codes |
| `lastSaved` | round and time of the last saved result (for the stale-file warning) |

Storage is per browser and per computer. A colleague on another PC starts with the defaults.

---

## 11. Known limits

- The Outlook package works only with classic Outlook on Windows (not with the new Outlook or on a Mac). If IT policy blocks scripts on a PC, use the other ways to send.
- The stale-file warning works only in the browser that saved the newer file.
- Language and hobby IDs of the old forms cannot be turned into names (see [form recommendations](FORM-RECOMMENDATIONS.md)). The new registration page uses readable option ids that the app maps back.
- Withdrawals and pair changes must be marked in the app; the app does not read replies or bounces.

---

## 12. Development

For maintaining and extending the code, see the [development guide](DEVELOPMENT.md).

```
src/
  engine/      matching library (no dependencies)
    types.ts       data model, defaults
    normalize.ts   cleaning of raw values
    scoring.ts     score and hard rules per pair
    mincostflow.ts solver
    match.ts       network, tiers, result
  io/          files and mails
    columns.ts     column detection
    importer.ts    xlsx/csv reading, date filter, duplicates
    rounds.ts      memory: read/write, round context, mail plan
    exporter.ts    result Excel
    email.ts       templates, mailto, .eml
    outlook.ts     Outlook package (PowerShell)
    broadcast.ts   broadcast recipients and mails
    certificate.ts certificates for mentors (PDF) and their mails
    manual.ts      manual changes from the mentor's side (swap, take over, add)
    openReasons.ts why a person is without a partner
    attention.ts   which pairs need a look
    sample.ts      invented demo data (with late registrations for practice)
  ui/          Preact interface (one component per step, see DEVELOPMENT.md §2)
```

| Command | Purpose |
|---|---|
| `npm install` | install dependencies |
| `npm run dev` | dev server with hot reload |
| `npm test` | unit and scenario tests (vitest) |
| `npm run typecheck` | TypeScript check |
| `npm run build` | `dist/MentorMatch.html` – the single file to share |
| `npm run sample` | demo exports in `sample/` (also a version with late registrations from September) |

**Release:** on GitHub, *Releases → Draft a new release*, create a tag like `v1.0.0`, write what changed, *Publish*. The workflow `.github/workflows/release.yml` then runs the tests, builds the app and attaches `MentorMatch.html` to the release (takes about a minute). Colleagues download it from the release page. If the file does not appear (GitHub sometimes misses the event, e.g. during an Actions outage), open *Actions → Attach MentorMatch.html to release → Run workflow* and enter the tag.

The tests cover normalization, scoring, the solver, priorities, all round scenarios (main round, single and batch late registrations, several late rounds, withdrawals on both sides, missing people, email changes, capacity changes, a round without changes), the memory format (write and read back), broadcasts and the Outlook package.
