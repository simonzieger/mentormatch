# MentorMatch – User guide

MentorMatch pairs the mentees and mentors of the CIT mentoring programs (MINGA, Buddy, MIX) and writes all the mails for you.
This guide is for the people who run the programs. You need no technical knowledge.

---

## Quick start (5 minutes)

1. **Get the app.** Open the [latest release](https://github.com/simonzieger/mentormatch/releases/latest) and download **`MentorMatch.html`** (under *Assets*). Put it into your team folder.
2. **Open it.** Double-click the file. It opens in your browser (Chrome, Edge, Firefox or Safari). Nothing to install. No data leaves your computer.
3. **Practice.** Click **Practice with demo data**. You get invented people and can try everything. Nothing is sent.
4. **Read** *Your semester at a glance* below. It says what to do when.

The app also has a short guide inside: click **Guide** at the top right. It opens at the task you are in.

---

## How the app is built

![Start screen](screenshot-start.png)

- **Start screen:** choose one of four tasks. The app then asks only for the files this task needs.
- **Bar at the top:** it shows the steps. The button at the right is always the next step. It turns blue when this page is finished. A click on *MentorMatch* goes back to the start screen; your work stays open.
- **Menu with three dots:** more actions. The one in the bar saves and loads your settings.
- **Undo:** in the matching you can take back every change (arrow button, or Ctrl/⌘ + Z). *Redo* is in the menu beside it (or Ctrl/⌘ + Shift + Z).
- **Keyboard:** everything works without a mouse. In the review, *Return* keeps the pair and opens the next one. The arrow keys move through the list.
- The app is light or dark, like your computer.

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
| **Pin** | Keeps a pair when you match the rest again. |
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

![Files](screenshot-import.png)

1. Open `MentorMatch.html`, choose **Main round** and drop the export(s) into the window. (You can also drop them on the start screen; the app then finds the task.)
2. **Check the numbers.** *Found in the export* shows how many mentors and mentees count, and for which semester. The export contains all semesters; the app suggests the current one. With the old forms, you choose a date instead.
3. If a yellow note appears (unknown subject area, wrong file, a round that was already saved), follow it. The table *If something looks wrong* below explains them.
4. **Continue to matching.** The list shows all pairs, with what they have in common. Click a pair to see both people side by side.

   ![Matching](screenshot-matching.png)

5. **Review the pairs with a problem.** Click **Review**. The app shows them one after the other: another field (Math and Informatics), a wish for the same gender or for German that is not met, a mentor who arrives two weeks or more after the mentee, or a mentor with too many mentees. For each pair:
   - **Keep pair** – it is fine. Often there is no better partner. The next one opens.
   - **Change mentor** – a list of fitting mentors with a free place, best first. *Choose* makes the change.
   - **Change mentee** – the same from the mentor's side. Mentees without a mentor come first. If you choose a mentee who already has a mentor, the two mentors **swap**; the list says what happens before you click. If the mentor has a free place, you can also *add* the mentee.

   Pairs you keep or choose are pinned: they stay when you match the rest again. You can also pin a pair by hand.
6. **Without a match** lists the people without a partner, and why. Click a person to find a partner.
7. **Continue to mails.** The page has three parts:
   - **Check the mails** – which mails go out, the semester in the text, the texts and the sender, and the test mode.
   - **Send the mails** – with the Outlook package (see *Sending many mails* below) or one by one.
   - **Save the result** – click **Save result Excel** and put the file into the team folder. If you change something afterwards, the app asks you to save again. Then click **Done**.

   ![Mails](screenshot-mails.png)

More in the matching: **Rules…** changes how the app matches. The most important one is *If there are too few mentors*: mix Mathematics and Informatics first (the default), give mentors a second mentee first, or never mix. The menu with the three dots at the list has *Match again, keep pinned pairs* and *Remove all my changes*. The menu in the details has *Release this pair*: both stay in the program, and this pair is not suggested again.

If you close the browser tab with a result that is not saved, the browser asks first.

Everybody gets a mail: matches, and rejections for people without a partner.

---

## Late round (any time after the main round)

Use it when new people register, or when somebody withdraws. Also for a single person.

1. Choose **Late round**. Drop the **new** export (one file with the new registration page, two with the old pages) **and** the **newest result Excel**. (If you drop several result Excels, the app takes the newest.)
2. Check the line *Newest result Excel*: it shows the round, the date and the time of the file. Below it, the app counts the new people.
3. Matching: pairs from earlier rounds stay as they are. Only new people and free places are matched.
   **On-time registrations come first**, then earlier late registrations, then newer ones.
   The list first shows only **New pairs**; *All pairs* shows the rest.
4. Send the mails. **Only changes get a mail** – nobody gets the same news twice.
5. **Save result Excel** (new version).

### Somebody leaves

In the matching, click the pair. Open the menu with the three dots in the details, choose **Mentor/Mentee … left the program**, and confirm.
- Only their partner is affected: a new partner in the same round if possible, and always a short info mail. All other pairs stay.
- The person stays out in all later rounds. *Take back in* under *Left the program* reverses it; *Undo* works too.

**Corrections:** participants correct their data with *Edit* on the registration page (when logged in) or by registering again with the same email – the app always uses the **last** registration (also if they switched between mentor and mentee). After the matching, a new registration does not change an existing pair.

A person who is simply missing in the export is **not** treated as withdrawn. Nothing changes for them. Only a withdrawal you mark in the app ends a pair.

---

## Broadcast mail (e.g. invitation to a get-together)

1. Choose **Broadcast mail** and drop the **newest result Excel**. (After a round you can also click *Write a broadcast mail* below the result.)
2. Choose who gets it: role, with or without a match, program.
3. Write the text. Replace `[DATE]`, `[TIME]`, `[PLACE]`.
   - `{{firstName}}` → the person's first name.
   - `{{#matched}}…{{/matched}}` → only for people with a partner. `{{^matched}}…{{/matched}}` → only for people without.
   - The preview shows the finished mail. *Next* shows the next person.
4. Send with the **Outlook package** (below).

---

## Certificates for mentors (end of the semester)

1. Choose **Certificates** and drop the **newest result Excel**.
2. Only mentors who have a mentee, or had one who left the program, get a certificate and the thank-you mail. All of them are ticked. For single mentors, choose *Single ones* and tick them; the search finds a name.
   - The newest result Excel counts. Under each name you see the mentees; *left the program* means that this mentee stopped. Untick the mentor if the two never met.
   - Not in the list: mentors who never had a mentee, and mentors who left the program themselves.
3. Type the signer's name, check the function and place, and choose the **signature as a PNG** (transparent or white background). Optional: the **logo** of your school (PNG or JPG) – it appears top right.
4. The certificate is shown at the right and follows your changes. Click a name to see that person's certificate. *Mail* shows the mail: a short thank-you, one mail for each mentor.
5. If the app asks *Is this the right semester?*, correct it. Then download the **Outlook package** – each draft has the mentor's PDF attached. Check, then type SEND.
   - Mac or new Outlook: choose **One by one**. *Open* starts the finished mail and saves the PDF in your downloads folder. Drag the PDF into the mail, then send it.

The PDFs are **locked** (can be printed, not changed); untick *Lock the PDF* if you need open files.

**Digital signature (better than the lock):** at *Digital signature* choose your personal certificate file (.p12 or .pfx, e.g. from the TUM certificate service) and type its password → *Use*. Every PDF is then digitally signed: PDF readers show who signed, and every change breaks the signature. The file and the password are never stored – after a reload, choose them again.

**Set up once:** signer, function, texts, signature image and logo are kept in the browser. To use them on another computer or give them to a colleague: *Save settings to a file* in the menu at the top right, and there *Load settings from a file…*. The texts of the certificate and of the mail can be changed with *Edit text…*; the footer can hold your full contact details. *Draft files* gives the same mails as .eml files, *Only the PDFs* gives the certificates (e.g. to print them). The signature is stored in the browser only if *Remember the signature* is on.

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

No classic Outlook? Choose **One by one** and use *Open* for each mail (fine up to ~50), **Draft files** (`.eml`), or **Word** (broadcast only).

---

## If something looks wrong

| You see | Do this |
|---|---|
| *Column not found* | Open *Columns* below and choose the right column. The app remembers it. |
| *Subject area unknown* | Choose the field for each value once. |
| *Same name, different email* | If it is the same person, delete one registration in BayernCollab. |
| *New email address?* | If it is the same person, click *Same person, use the new address*. |
| *Is this the newest result Excel?* | Load the file with the latest date and time. |
| *This Excel is older than 5 months* | Wrong semester? For a new semester, choose *Main round*. |
| *Hobbies cannot be compared* | Only with the old mentor page: it exports hobby IDs. The new registration page does not have this problem. |
| A mail bounces | Correct the address in BayernCollab. In the next late round, click *Same person, use the new address*. |
| *Is this the right semester?* | The mail text names another semester than the data. Click *Change to …*, or type it under *Edit texts…* › *Sender*. |
| *Please check the fields* | A field in the text has a typing error, so the mail would have a gap. Delete it and choose the field again with *Insert a field…*. |
| *All fitting mentors are full* | Nobody has a free place. You can still choose a mentor, but ask this person first. |
| *Is this really a new semester?* | A round was already saved in this browser. For new registrations, choose *Late round* and drop the newest result Excel. |
| *… does not look like a registration export* | You dropped another file. Use the BayernCollab export. |

## Test with real data first (test mode)

Turn on **Test mode** (in *Mails*, *Broadcast* and *Certificates*) and type your own address. Now **every** mail goes to you; the subject starts with `[TEST]`, and the first line names the real recipients. Participants get nothing.

- Keep the exports unchanged. (Do not replace all addresses with one test address: the app knows people by their address, so it would see only one person.)
- To get only a few test mails: turn off mail types under *Check the mails*, or delete most drafts in Outlook before you type SEND.
- A result Excel saved in test mode ends with `_TEST`. Do not use it for a real round.
- Test mode is off again after a reload. For the real sending, turn it off.

## Practice a late round

1. *Practice with demo data* → check the matching → save the result Excel.
2. Reload the page, choose **Late round**, click **Use demo registrations from September**, and drop the Excel from step 1.
3. Five mentees and two mentors registered late. Try *… left the program* on a pair and look at the mails.

---

## Questions

**Does the app send mails by itself?** No. Outlook sends them, and only after you type SEND. Until then, all mails are drafts you can check.

**Is any data uploaded?** No. The app reads the files only in your browser. The result Excel contains personal data – keep it in an approved team folder.

**I use a Mac / no classic Outlook.** The Outlook package needs classic Outlook on Windows. On a Mac, choose *One by one* and use *Open* for each mail (fine up to about 50 mails), or *Draft files*.

**A new version of MentorMatch came out.** Download the new `MentorMatch.html` from the [releases](https://github.com/simonzieger/mentormatch/releases) and use it instead of the old one. Your result Excels keep working. Your settings (templates, signature, logo) are kept by the browser; to be safe, click *Save settings to a file* in the menu at the top right before you change, and *Load settings from a file…* afterwards.

**I lost the newest result Excel.** Look in the team folder and ask your colleagues first. If it is really gone, load the newest file you still have. The app does not know the rounds after it: people matched then can be matched again and get mails again. So use **Test mode** first and compare with the sent mails in Outlook.

**Somebody asks for another partner after the mails went out.** Talk to both people first. The app keeps pairs from earlier rounds on purpose: a pair ends only when somebody leaves the program. If one of them leaves, mark this with *… left the program* in the next late round; the partner then gets a new partner if possible.

**Something is wrong in the app.** Write down what you did and what you saw (a screenshot helps), and send it to the person who looks after MentorMatch. Do not change the result Excel by hand.
