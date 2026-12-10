# Recommendations for the BayernCollab forms

> **New:** all recommendations below are built into one new registration page – see [BAYERNCOLLAB-FORM.md](BAYERNCOLLAB-FORM.md). This file explains the problems of the old two forms.

MentorMatch works with the forms as they are. These changes make the matching more exact and save work. Ordered by benefit.

## 1. Fixed option lists with text, not IDs (most important)

A test export (registrations from 2017) shows:

| Field | Mentors | Mentees |
|---|---|---|
| Hobby 1–3 | text (`climbing / bouldering`) | **internal ID** (`8c1d40e2-…`) |
| Language 1–3 | **internal ID** | **internal ID** |
| Student status at TUM | text (`BSc Informatics`) | **code** (`1`) |

These fields probably take their options from another list or form, so the export holds only the ID of the entry. Effects:

- **Hobbies** of mentees and mentors cannot be compared (ID vs. text). The app warns and matches without hobbies.
- **Languages:** equal IDs still count as a shared language, but English cannot be recognized and names are missing in Excel and mails.
- **Subject area:** for a code like `1` the app asks once for the field.

Fix: use the **same option lists with fixed texts** (static options) in both forms – or check whether BayernCollab can export the displayed names.

## 2. Hidden field “semester”

Add a hidden field `semester` with a default value, e.g. `WS 2026/27`, changed once per semester. The export can then be filtered exactly by round; the app no longer has to guess from the registration date.

## 3. Clean country list

The list has errors and duplicates, for example:

- `Main article: Names of the United States` (copied from Wikipedia)
- `England`, `Scotland`, `Wales`, `United Kingdom` **and** `United Kingdom of Great Britain and Northern Ireland`
- `Holland` and `Netherlands`, `Persia` and `Iran`, `Burma` and `Myanmar`
- `Lower Austria` (a state), `Yugosalavia` (typo; the country no longer exists)
- `Ivory Coast (Côte ?Ivoire)` (broken character)

The app evens these out, but a clean list (ISO 3166) is better.

## 4. Fewer hobby options

With 38 options and three choices, two random people share a hobby with a probability of about 22 %. With about 15 interest areas it is about 52 %. Fewer, broader options make hobbies a useful criterion.

## 5. Mentors: consent to a mentee from the other field

Math ↔ Informatics matches are allowed if necessary. A field in the mentor form makes this transparent:

> *I am also open to mentor a student from Mathematics / Informatics.* (yes / no)

## 6. Mentors: preferred region instead of one country

A region (Europe, Latin America, Asia, …) matches more often and fits wishes like “a Latin American mentee”.

## 7. Contact addresses

The page header says `mix-ece.asa@xcit.tum.de`, the privacy note says `mix-mentoring.asa@xcit.tum.de`. One of them is probably outdated.

## 8. To decide

- **Birth date:** only used for a small age-gap penalty. Data minimization suggests removing it or asking for an age group.
- **Mentors' gender wish:** mentees can state one, mentors cannot (one wrote it into the comment). A field makes it transparent but narrows the matching.
- **Fixed field names:** if fields are renamed, the column has to be chosen once in the app (“Check columns”). The app remembers it.
