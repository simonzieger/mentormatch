/** Short guide inside the app (same content as docs/USER-GUIDE.md, shortened). Opens at the current task. */
import { useState } from "preact/hooks";
import { Segmented, Sheet } from "./kit";
import type { RoundMode } from "./util";

type Topic = RoundMode | "send" | "try";
const TOPICS: { value: Topic; label: string }[] = [
  { value: "main", label: "Main round" },
  { value: "late", label: "Late round" },
  { value: "broadcast", label: "Broadcast" },
  { value: "certificates", label: "Certificates" },
  { value: "send", label: "Sending" },
  { value: "try", label: "Try it" },
];

export function Guide({ topic, onClose }: { topic: Topic; onClose: () => void }) {
  const [at, setAt] = useState<Topic>(topic);
  return (
    <Sheet
      title="Guide" wide onClose={onClose}
      foot={<a href="https://github.com/simonzieger/mentormatch/blob/main/docs/USER-GUIDE.md" target="_blank" rel="noopener">Full guide with pictures (online)</a>}
    >
      <div class="guide">
        <div class="golden">
          <h3>Three rules</h3>
          <ol>
            <li><b>Save the result Excel after every round.</b> It is the memory of the app.</li>
            <li><b>Always load the newest result Excel.</b> Look at the date and time in the name.</li>
            <li><b>Keep all versions</b> in one team folder. Never delete old ones.</li>
          </ol>
        </div>
        <Segmented<Topic> label="Topic" value={at} onChange={setAt} options={TOPICS} />

        {at === "main" && (
          <ol>
            <li>Export the registrations from BayernCollab. With the new page it is one file, with the old pages two.</li>
            <li>Choose <b>Main round</b> and drop the export. Check the number of mentors and mentees, and the semester.</li>
            <li>
              <b>Matching:</b> click <b>Review</b>. The app shows the pairs with a problem, one after the other: another subject, a
              wish that is not met, a mentor who comes much later. Keep the pair, or choose somebody else. Every change can be undone.
            </li>
            <li><b>Mails:</b> check them, send them, save the result Excel.</li>
          </ol>
        )}
        {at === "late" && (
          <>
            <ol>
              <li>Choose <b>Late round</b>. Drop the new export <b>and</b> the newest result Excel.</li>
              <li>Existing pairs stay. Only new people and free places are matched. On-time registrations come first.</li>
              <li>Did somebody leave? Select the pair, open the menu with the three dots, and choose <b>… left the program</b>. The partner gets a new partner if possible, and an info mail.</li>
              <li>Send the mails and save the result Excel. It is a new version. Only people with news get a mail.</li>
            </ol>
            <p class="muted">
              People who are only missing in the export did not leave. Nothing changes for them. If somebody registered twice, the last
              registration counts. After the matching, a new registration does not change a pair.
            </p>
          </>
        )}
        {at === "broadcast" && (
          <ol>
            <li>Choose <b>Broadcast mail</b> and drop the newest result Excel.</li>
            <li>Choose who gets the mail. Write the text and replace [DATE], [TIME] and [PLACE].</li>
            <li>Read the preview, then send.</li>
          </ol>
        )}
        {at === "certificates" && (
          <>
            <ol>
              <li>Choose <b>Certificates</b> and drop the newest result Excel.</li>
              <li>All mentors who have or had a mentee are ticked. Untick a name, or choose <b>Single ones</b>. Click a name to see the certificate and the mail.</li>
              <li>Enter the name of the signer and choose the signature (PNG).</li>
              <li>Optional: a digital signature with your certificate file (.p12). PDF readers then show who signed.</li>
              <li>Send. Every mentor gets a separate mail with a short thank-you and the PDF. On a Mac, choose <b>One by one</b> and drag the PDF into each mail.</li>
            </ol>
            <p class="muted">You do this only once: the browser keeps the settings. For another computer, use “Save settings to a file” in the menu at the top right.</p>
          </>
        )}
        {at === "send" && (
          <>
            <h3>Outlook on Windows, all mails at once</h3>
            <ol>
              <li>Download the Outlook package. Unzip it: right-click, <i>Extract all</i>.</li>
              <li>
                Open classic Outlook. Double-click <b>START - Put mails into Outlook.cmd</b>. If Windows warns you: <i>More info › Run anyway</i>. If
                Outlook asks for access: <i>Allow</i>.
              </li>
              <li>Check the drafts in the folder <i>Drafts › MentorMatch</i>. You can edit or delete single ones.</li>
              <li>In the black window, type <b>SEND</b> and press Enter.</li>
            </ol>
            <h3>Mac, or the new Outlook</h3>
            <p>Choose <b>One by one</b>. <b>Open</b> starts your mail program with the finished mail.</p>
          </>
        )}
        {at === "try" && (
          <>
            <h3>With invented people</h3>
            <p>
              Choose <b>Practice with demo data</b> on the start screen. Save the result Excel at the end. Then choose <b>Late round</b>, click{" "}
              <b>Use demo registrations from September</b>, and drop that Excel.
            </p>
            <h3>With real data</h3>
            <p>
              Turn on <b>Test mode</b> before you send. Every mail goes to your own address, and the real recipients are named in it. Do not
              change the addresses in the export: the app knows people by their email address.
            </p>
          </>
        )}
        <p class="muted">Files are read only in this browser. Nothing is uploaded. The result Excel has personal data, so keep it in an approved folder.</p>
      </div>
    </Sheet>
  );
}
