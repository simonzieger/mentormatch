# MentorMatch – User guide

MentorMatch matches the mentees and mentors of the CIT mentoring programs (MINGA, Buddy, MIX) and prepares all mails.
It is **one file**: `MentorMatch.html`. Double-click it. It opens in your browser. Nothing to install, nothing is uploaded.

---

## The three golden rules

1. **Save the result Excel after every round.** It is the memory of the app.
2. **Always load the newest result Excel.** Its name has date and time: `MentorMatch_2026-10-15_14-30_Late-round-1.xlsx`.
3. **Keep all versions** in one team folder. Never delete old ones. They let you undo a mistake.

---

## Before you start

- Download both exports from BayernCollab: **mentor registrations** and **mentee registrations** (Excel or CSV).
- For a late round or a broadcast mail: find the **newest result Excel** in the team folder.

---

## Main round (once per semester, after the registration deadline)

1. Open `MentorMatch.html`. Choose **Main round**.
2. Drop both exports into the window.
3. Check the date under **Use only current registrations**. The export contains all semesters; the app suggests the start of the current one.
4. If a yellow box appears (unknown subject area, possible duplicates), follow its instructions.
5. **Continue to matching.** Check the pairs. Each pair shows why it was made.
   - **Change** – choose another mentor. **📌** – fix a pair. **✕** – release a pair.
   - **Re-optimize the rest** – keeps fixed pairs, matches the rest again.
6. **Continue to mails & result.** Send the mails (see *Sending many mails* below).
7. **Save result Excel.** Put it into the team folder.

Everybody gets a mail: matches, and rejections for people without a partner.

---

## Late round (any time after the main round)

Use it when new people register, or when somebody withdraws. Also for a single person.

1. Choose **Late round**.
2. Drop both **new** exports **and** the **newest result Excel**.
3. Check the box *Memory loaded*: it shows the state of the file (round, date, time). New people are counted.
4. Matching: pairs from earlier rounds stay as they are. Only new people and free places are matched.
   **On-time registrations come first**, then earlier late registrations, then newer ones.
5. Send the mails. **Only changes get a mail** – nobody gets the same news twice.
6. **Save result Excel** (new version).

### Somebody withdraws

In step 2, open **Withdrawal…** next to the pair and choose the person.
- Their partner gets a new partner in the same round if possible, and always a short info mail.
- The person stays out in all later rounds. **↺** under *Withdrawn* takes them back in.

A person who is simply missing in the export is **not** treated as withdrawn. Nothing changes for them. Only a withdrawal you mark in the app ends a pair.

---

## Broadcast mail (e.g. invitation to a get-together)

1. Choose **Broadcast mail** and drop the **newest result Excel**. (After a round you can also click *Write a broadcast mail* in step 3.)
2. Choose recipients: role, status (matched / no match / withdrawn), program.
3. Write the text. Replace `[DATE]`, `[TIME]`, `[PLACE]`.
   - `{{firstName}}` → the person's first name.
   - `{{#matched}}…{{/matched}}` → only for people with a partner. `{{^matched}}…{{/matched}}` → only for people without.
4. Send with the **Outlook package** (below).

---

## Sending many mails (Outlook package)

Works with **classic Outlook on Windows**.

1. Click **Outlook package** and unzip the downloaded file (*right-click → Extract all*).
2. Open Outlook. Double-click **START - Put mails into Outlook.cmd**.
   - *Windows protected your PC* → **More info → Run anyway**.
   - Outlook asks whether a program may send mails → **Allow**.
3. All mails appear as drafts in **Drafts › MentorMatch …**. Check them. Change or delete single drafts if needed.
4. Back in the black window, type **SEND** and press Enter. All drafts in that folder are sent.
5. In the app, click **Mark all as done**, then **Save result Excel**.

No classic Outlook? Use **Open** for each mail (fine up to ~50), the `.eml` drafts, or the Word mail merge (broadcast only).

---

## If something looks wrong

| You see | Do this |
|---|---|
| *Column not found* | Choose the right column in the list. The app remembers it. |
| *Subject area unknown* | Choose the field for each value once. |
| *Same name, different email* | If it is the same person, delete one registration in BayernCollab. |
| *New email address?* | If it is the same person, click *Same person – use the new address*. |
| *Is this the newest result Excel?* | Load the file with the latest date and time. |
| *Older than 5 months* | Wrong semester? For a new semester, choose *Main round*. |
| *Hobbies cannot be compared* | The BayernCollab form exports IDs. Fix the form (see form recommendations). |
| A mail bounces | Correct the address in BayernCollab. In the next late round, confirm *Same person*. |

**One person per semester runs the rounds.** If two people work in parallel with different Excel files, the memory splits.
