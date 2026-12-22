# MentorMatch – User guide

MentorMatch pairs the mentees and mentors of the CIT mentoring programs (MINGA, Buddy, MIX) and writes all the mails for you.
This guide is for the people who run the programs. You need no technical knowledge.

---

## Quick start (5 minutes)

1. **Get the app.** Open the [latest release](https://github.com/simonzieger/mentormatch/releases/latest) and download **`MentorMatch.html`** (under *Assets*). Put it into your team folder.
2. **Open it.** Double-click the file. It opens in your browser (Chrome, Edge, Firefox or Safari). Nothing to install. No data leaves your computer.
3. **Practice.** Click **Try it with demo data**. You get invented people and can try everything. Nothing is sent.
4. **Read** *Your semester at a glance* below. It says what to do when.

The app also has a short guide inside: click **? Guide** at the top right.

---

## Your semester at a glance

| When | What you do | Where |
|---|---|---|
| Before the registration opens | Set the new semester and the deadline on the registration page. | BayernCollab – see [Every semester](BAYERNCOLLAB-FORM.md#every-semester) |
| After the registration deadline | **Main round**: match everybody, send the mails, save the result Excel. | MentorMatch → *Main round* |
| When new people register, or somebody leaves | **Late round**: match the new people, send only the new mails, save a new result Excel. | MentorMatch → *Late round* |
| Before each get-together | **Broadcast mail**: one invitation to everybody (or to a group). | MentorMatch → *Broadcast mail* |
| End of the semester | **Certificates** for the mentors, as PDF by mail. | MentorMatch → *Certificates* |

**One person per semester runs the rounds.** If two people work in parallel with different Excel files, the app loses track.

---

## The three golden rules

1. **Save the result Excel after every round.** It is the memory of the app: who is matched with whom, who got which mail, who left.
2. **Always load the newest result Excel.** Its name has date and time: `MentorMatch_2026-10-15_14-30_Late-round-1.xlsx`.
3. **Keep all versions** in one team folder. Never delete old ones. They let you undo a mistake.

---

## Words in this guide

| Word | Meaning |
|---|---|
| **Export** | The file with all registrations. You download it from the registration page in BayernCollab. |
| **Result Excel** | The file MentorMatch saves at the end of a round. Load it again in the next round. |
| **Main round** | The first matching of a semester, after the registration deadline. Everybody gets a mail. |
| **Late round** | Every matching after the main round. Existing pairs stay. Only changes get a mail. |
| **Needs a look** | The pairs with a problem, e.g. different subjects or a wish that is not met. Only these need your check. |
| **Pin 📌** | Keeps a pair when you let the app re-calculate the rest. |
| **Outlook package** | A download that puts all mails into Outlook as drafts. You check them, then send all at once. |
| **Test mode** | Every mail goes to your own address instead of the participants. For a safe try with real data. |

---

## Get the registrations out of BayernCollab

1. Open the registration page in BayernCollab (you must be a form admin).
2. Export the registrations as **Excel** or **CSV** (usually: form admin menu → *Export*).
3. Export **all** entries. MentorMatch keeps only the current semester by itself.

With the new registration page it is **one file** for mentors and mentees. With the old pages, there are two files (mentors, mentees) – drop both.

Participants correct their data themselves: logged in with *Edit* on the registration page, otherwise by registering again with the same email. MentorMatch always uses the **last** registration.

---

## Main round (once per semester, after the registration deadline)

![Load step](screenshot-import.png)

1. Open `MentorMatch.html` and drop the export(s) into the window. The app chooses **Main round** by itself.
2. Check the box at the top: it says *Main round*. If it warns that a round was already saved in this browser, you probably want a late round instead.
3. Check **Semester** (new form) or the date under **Use only current registrations** (old forms). The export contains all semesters; the app suggests the current one.
4. If a yellow box appears (unknown subject area, possible duplicates), follow its instructions.
5. **Continue to matching.** Click **Needs a look**: it lists only the pairs with a problem – another field (Math↔Informatics), a same-gender or German wish not met, a mentor who arrives 2+ weeks after the mentee, or a mentor over capacity. Often there is no better partner; then keep the pair. Each pair shows why it was made (green = in common, orange = problem).
   - **Click a pair** (or *Edit ›*). A panel opens with both people in detail:
     - **Change mentor** – a list of fitting mentors with free places, best first. *Choose* makes the change and pins it.
     - **Change mentee** – the same from the mentor's side. Mentees without a mentor come first. If you pick a mentee who already has a mentor, the two mentors **swap** (the panel says exactly what happens before you click). If the mentor has a free place, you can also *add* the mentee as an extra one.
     - **Release this pair** – both stay in the program; the mentee moves to *Mentees without a mentor*.
     - **… left the program** – see *Somebody leaves* below.
   - **📌** in the table pins a pair: it stays when you click *Re-optimize the rest*.
   - Every change shows a notice at the bottom with **Undo**.
   - Mentees without a mentor: click *Find a mentor ›*. Mentors without a mentee: click the name → *Give … a mentee*.
   ![Matching step with "Needs a look"](screenshot-matching.png)

6. **Continue to mails & result.** The page has two steps:
   - **① Send the mails** – download the Outlook package (see *Sending many mails* below). Check the line above it: the mails name the semester; if the app suggests another one, click *Use …*.
   - **② Save the result Excel** – put it into the team folder. A green tick shows the file name. If you change something afterwards, the app asks you to save again.

   ![Mails & result](screenshot-mails.png)

If you close the browser tab with a result that is not saved, the browser asks first.

Everybody gets a mail: matches, and rejections for people without a partner.

---

## Late round (any time after the main round)

Use it when new people register, or when somebody withdraws. Also for a single person.

1. Drop the **new** export (one file with the new registration page, two with the old pages) **and** the **newest result Excel**. The app switches to **Late round** by itself. (If you drop several result Excels, it takes the newest.)
2. If the box says *Main round was chosen because no result Excel was dropped*: you forgot the Excel – drop it too.
3. Check the box *Memory loaded*: it shows the state of the file (round, date, time). New people are counted.
4. Matching: pairs from earlier rounds stay as they are. Only new people and free places are matched.
   **On-time registrations come first**, then earlier late registrations, then newer ones.
   The table first shows only **New in this round**; *All pairs* shows the rest.
5. Send the mails. **Only changes get a mail** – nobody gets the same news twice.
6. **Save result Excel** (new version).

### Somebody leaves

In step 2, click the pair and choose **Mentor/Mentee … left the program**, then confirm.
- Only their partner is affected: a new partner in the same round if possible, and always a short info mail. All other pairs stay.
- The person stays out in all later rounds. *take back in* under *Withdrawn* reverses it; *Undo* works too.

**Corrections:** participants correct their data with *Edit* on the registration page (when logged in) or by registering again with the same email – the app always uses the **last** registration (also if they switched between mentor and mentee). After the matching, a new registration does not change an existing pair.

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

## Certificates for mentors (end of the semester)

1. Choose **Certificates** and drop the **newest result Excel**.
2. All mentors who have a mentee are ticked. Tick or untick single mentors (e.g. somebody whose mentee left).
3. Type the signer's name, check the function and place, and choose the **signature as a PNG** (transparent or white background). Optional: the **logo** of your school (PNG or JPG) – it appears top right.
4. Click **Preview the first certificate**. If the semester line asks *Right semester?*, fix it.
5. **Outlook package** – each draft has the mentor's PDF attached. Check, then type SEND.

The PDFs are **locked** (can be printed, not changed); untick *Lock the PDF* if you need open files.

**Digital signature (better than the lock):** under *Digital signature* choose your personal certificate file (.p12 or .pfx, e.g. from the TUM certificate service) and type its password → *Use*. Every PDF is then digitally signed: PDF readers show who signed, and every change breaks the signature. The file and the password are never stored – after a reload, choose them again.

**Set up once:** signer, function, texts, signature image and logo are kept in the browser. To use them on another computer or give them to a colleague: *Settings: save to a file* at the bottom of the page, and there *load from a file*. The texts of the certificate and of the mail can be changed under *Edit the certificate and the mail*; the footer can hold your full contact details. *Other ways* gives the same mails as .eml drafts, or only the PDFs (e.g. to print them). The signature is stored in the browser only if you tick *Remember*.

---

## Sending many mails (Outlook package)

Works with **classic Outlook on Windows**.

1. Click **Outlook package** and unzip the downloaded file (*right-click → Extract all*).
2. Open Outlook. Double-click **START - Put mails into Outlook.cmd**.
   - *Windows protected your PC* → **More info → Run anyway**.
   - Outlook asks whether a program may send mails → **Allow**.
3. All mails appear as drafts in **Drafts › MentorMatch …**. Check them. Change or delete single drafts if needed.
4. Back in the black window, type **SEND** and press Enter. All drafts in that folder are sent.
5. In the app, click **Save result Excel**.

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
| *Hobbies cannot be compared* | Only with the old mentor page: it exports hobby IDs. The new registration page does not have this problem. |
| A mail bounces | Correct the address in BayernCollab. In the next late round, confirm *Same person*. |
| *Right semester?* | The mail text names another semester than the data. Click *Use …*, or fix it under *Edit templates & sender*. |
| *Is this really a new semester?* | A round was already saved in this browser. For new registrations, choose *Late round* and drop the newest result Excel. |
| *… does not look like a registration export* | You dropped another file. Use the BayernCollab export. |

## Test with real data first (test mode)

In *Mails & result* or *Broadcast*, click **Test mode** and type your own address. Now **every** mail goes to you; the subject starts with `[TEST]`, and the first line names the real recipients. Participants get nothing.

- Keep the exports unchanged. (Do not replace all addresses with one test address: the app knows people by their address, so it would see only one person.)
- To get only a few test mails: untick mail types in *Mails of this round*, or delete most drafts in Outlook before you type SEND.
- A result Excel saved in test mode ends with `_TEST`. Do not use it for a real round.
- Test mode is off again after a reload. For the real sending, click *Turn off*.

## Practice a late round

1. *Try it with demo data* → check the matching → save the result Excel.
2. Reload the page, choose **Late round**, click **Practice: demo exports with late registrations**, and drop the Excel from step 1.
3. Five mentees and two mentors registered late. Try *… left the program* on a pair and look at the mails.

---

## Questions

**Does the app send mails by itself?** No. Outlook sends them, and only after you type SEND. Until then, all mails are drafts you can check.

**Is any data uploaded?** No. The app reads the files only in your browser. The result Excel contains personal data – keep it in an approved team folder.

**I use a Mac / no classic Outlook.** The Outlook package needs classic Outlook on Windows. On a Mac, use *Open* for each mail (fine up to about 50 mails) or the `.eml` drafts under *Other ways*.

**A new version of MentorMatch came out.** Download the new `MentorMatch.html` from the [releases](https://github.com/simonzieger/mentormatch/releases) and use it instead of the old one. Your result Excels keep working. Your settings (templates, signature, logo) are kept by the browser; to be safe, click *Settings: save to a file* at the bottom of the page before you change, and *load from a file* afterwards.

**I lost the newest result Excel.** Look in the team folder and ask your colleagues first. If it is really gone, load the newest file you still have. The app does not know the rounds after it: people matched then can be matched again and get mails again. So use **Test mode** first and compare with the sent mails in Outlook.

**Somebody asks for another partner after the mails went out.** Talk to both people first. The app keeps pairs from earlier rounds on purpose: a pair ends only when somebody leaves the program. If one of them leaves, mark this with *… left the program* in the next late round; the partner then gets a new partner if possible.

**Something is wrong in the app.** Write down what you did and what you saw (a screenshot helps), and send it to the person who looks after MentorMatch. Do not change the result Excel by hand.
