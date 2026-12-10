# BayernCollab registration page

One page with one ConfiForms form for mentors **and** mentees of all three programs (MINGA, Buddy, MIX). MentorMatch reads its export directly.

## Why one form

- **One export per round** instead of two – nothing to forget or to mix up.
- **The same option lists for both roles** (hobbies, languages, subject area). Two forms drifted apart before: one exported hobbies as IDs, the other as text, so hobbies could not be compared.
- **One page to maintain.** For promotion, send two links (one for mentors, one for mentees) – both go to this page.

The old setup with two pages still works in the app; nothing breaks during the change.

---

## Page text

> **Title:** CIT Mentoring Programs – Registration (MINGA · Buddy · MIX)
>
> International students who start at the TUM School of Computation, Information and Technology get a TUM student as their mentor. The mentor helps with the first steps in Munich: finding the way on campus, everyday questions, and meeting people.
>
> | Program | Subject area | Contact |
> |---|---|---|
> | MINGA Mentoring | Informatics | minga-mentoring.asa@xcit.tum.de |
> | Buddy Program | Mathematics | minga-mentoring.asa@xcit.tum.de |
> | MIX Mentoring | Electrical and Computer Engineering | mix-ece.asa@xcit.tum.de |
>
> **How it works**
> 1. Register below – as a mentor or as a mentee. It takes about 5 minutes.
> 2. After the registration deadline we match mentors and mentees of the same subject area, and consider languages, hobbies and your wishes.
> 3. You get an email with your match. The mentor writes first.
> 4. You can still register after the deadline. We match late registrations as long as mentors are free.
>
> **Registration deadline for the [SEMESTER]:** [DATE]
>
> **Privacy:** We use your data only to find a match and to invite you to our events. Your match gets your name, email address and study program. [Link to the privacy notice]
>
> Questions or you want to withdraw? Write to the address of your program.

Replace `[SEMESTER]`, `[DATE]` and the privacy link. The privacy text is a proposal – have it checked by whoever is responsible for data protection at your school.

---

## The form

Form name (internal): `cit_mentoring`. Anonymous registration must be allowed: many mentees do not have a TUM login before they arrive.

"Both" = shown for mentors and mentees. Mentor/Mentee = shown only after this role is chosen. **Labels must stay exactly like this** – MentorMatch finds the columns by them. (Small changes are fine; the app lets you assign columns by hand and remembers it.)

| Field name | Label | Type | Shown for | Required | Options / note |
|---|---|---|---|---|---|
| `role` | I register as | radio | both | yes | `Mentor – I study at TUM and want to help` · `Mentee – I am an international student coming to TUM` |
| `semester` | Semester | dropdown | both | yes | **one** option: the current semester, e.g. `Winter semester 2026/27` (preselected) |
| `subjectArea` | Subject area | dropdown | both | yes | `Informatics (MINGA)` · `Mathematics (Buddy)` · `Electrical and Computer Engineering (MIX)` |
| `firstName` | First name(s) | text | both | yes | |
| `lastName` | Family name | text | both | yes | |
| `email` | Email | email | both | yes | must be unique in this semester (see rules) |
| `gender` | Gender | dropdown | both | yes | `female` · `male` · `diverse` · `prefer not to say` |
| `birthYear` | Year of birth | number | both | no | only for a small age-gap rule |
| `nationality` | Nationality | text | both | yes | |
| `studyProgram` | TUM study program | text | both | yes | help text: "e.g. MSc Informatics" |
| `level` | Level | dropdown | both | yes | `Bachelor` · `Master` · `Exchange` |
| `language1` | Language 1 | dropdown | both | no | language list below; help text: "Languages you speak besides English" |
| `language2` | Language 2 | dropdown | both | no | language list |
| `language3` | Language 3 | dropdown | both | no | language list |
| `hobby1` | Hobby 1 | dropdown | both | yes | hobby list below |
| `hobby2` | Hobby 2 | dropdown | both | no | hobby list |
| `hobby3` | Hobby 3 | dropdown | both | no | hobby list |
| `germanSkills` | Do you speak German? | dropdown | Mentor | yes | `yes` · `no` |
| `capacity` | How many mentees can you support? | dropdown | Mentor | yes | `1` · `2` · `3` |
| `availableFrom` | In Munich from | date | Mentor | yes | help text: "From when can you meet your mentee?" |
| `preferredCountry` | Preferred mentee country | text | Mentor | no | |
| `homeCountry` | Country of home university | text | Mentee | yes | |
| `homeUniversity` | Home university | text | Mentee | yes | |
| `arrivalDate` | Arrival date | date | Mentee | yes | |
| `wantsGermanSpeaker` | Would you prefer a German-speaking mentor? | dropdown | Mentee | yes | `yes` · `no` |
| `wantsSameGender` | Would you prefer a mentor of your gender? | dropdown | Mentee | yes | `Yes, I prefer a mentor of my gender` · `No, any gender is fine` |
| `comments` | Additional comments | textarea | both | no | |
| `consent` | Consent | checkbox | both | yes | "I agree that my data is used as described above." |

The option lists (languages, hobbies) are in [`src/io/formSpec.ts`](../src/io/formSpec.ts) – the single source for the page and the app. Option ids are readable words (e.g. `board-games-chess-card-games`), so MentorMatch reads the export whether ConfiForms writes the ids or the labels.

## Create the page

The whole page – text, form, field definitions and confirmation mail – is in [`bayerncollab-page.xml`](bayerncollab-page.xml), in the storage format of BayernCollab.

1. In the space of the mentoring programs: **Create** a new blank page, title e.g. *CIT Mentoring Programs – Registration*.
2. Open the **source editor** (`<>` in the editor toolbar), delete everything, paste the whole content of `bayerncollab-page.xml`, apply.
3. In the page text, replace `[SEMESTER]`, `[DATE]` and `[LINK TO THE PRIVACY NOTICE]`.
4. Check the form admins: the file uses the group `TUINSBSGV-0ALLEINTL` (as on the other CIT forms). If your team uses another group, change it in the macro *ConfiForms Form Definition* (click it → Edit).
5. Page permissions: anonymous users must be allowed to **view** the page (mentees often have no TUM login yet).
6. Publish. Make 2–3 test registrations (one mentor, one mentee), export them (form admin menu → Export → Excel or CSV) and drop the file into MentorMatch. Then delete the test entries.

Optional, 2 minutes in the editor: hide the mentor fields for mentees and the other way round – insert *ConfiForms Field Definition Rules*: if `role` is `mentor`, hide `homeCountry`, `homeUniversity`, `arrivalDate`, `wantsGermanSpeaker`, `wantsSameGender`; if `role` is `mentee`, hide `germanSkills`, `capacity`, `availableFrom`, `preferredCountry`. Without the rules, both groups are shown under the headings *Only for mentors* / *Only for mentees*; MentorMatch ignores the fields of the other role.

For developers: the file is generated – change `src/io/formSpec.ts` or `scripts/make-form-page.mjs` and run `npm run form-page`.

### Rules

1. **Show by role** (optional, see above).
2. **Email check:** the field only accepts something that looks like an email address. A second registration with the same address is no problem: MentorMatch uses the newest one.
3. **Confirmation mail** (ConfiForms IFTTT, event `onCreated`, action "Send email", to `[entry.email]`):

   > Subject: Your registration for the CIT Mentoring Programs
   >
   > Dear [entry.firstName],
   >
   > thank you for your registration for the CIT Mentoring Programs (MINGA · Buddy · MIX). We match mentors and mentees after the registration deadline and will write to you then.
   >
   > If something changes – for example, you can no longer take part – please write to us.
   >
   > Your CIT Mentoring Team

### Staff view

The form is set so that non-admins see only their own records, and the data is stored securely (as recommended by TUM IT). Form admins export all entries from the form admin menu (cogwheel → Export) as Excel or CSV and drop the file into MentorMatch.

---

## Every semester

1. Change the only option of `semester` to the new semester: edit the page, click the definition of `semester`, change the option to e.g. `summer-2027=Summer semester 2027`. Do not delete old entries – MentorMatch filters by semester.
2. Update deadline and semester in the page text.
3. After the deadline: export → MentorMatch → main round.

## What MentorMatch does with the form

- Splits the export by `role` into mentors and mentees.
- Uses only registrations of the chosen semester (default: the newest). Late rounds use the semester of the main round.
- Takes the semester from the form for the mail texts.
- Reads level and year of birth directly instead of guessing them.
