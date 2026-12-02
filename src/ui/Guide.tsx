/** Short user guide inside the app (same content as docs/USER-GUIDE.md, shortened). */
export function Guide({ onClose }: { onClose: () => void }) {
  return (
    <div class="overlay" onClick={onClose}>
      <div class="guide" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Guide">
        <div class="card-head">
          <h2>How to use MentorMatch</h2>
          <button class="icon" title="Close" onClick={onClose}>✕</button>
        </div>

        <div class="golden">
          <b>Three golden rules</b>
          <ol>
            <li><b>Save the result Excel after every round.</b> It is the memory of the app.</li>
            <li><b>Always load the newest result Excel</b> – latest date and time in the file name.</li>
            <li><b>Keep all versions</b> in one team folder. Never delete old ones.</li>
          </ol>
        </div>

        <h3>Main round – once, after the registration deadline</h3>
        <ol>
          <li>Choose <b>Main round</b>. Drop both BayernCollab exports (mentors, mentees).</li>
          <li>Check the date under <i>Use only current registrations</i>. Follow any yellow hint.</li>
          <li>Check the pairs. Click a pair to open it. <i>Change mentor</i> or <i>Change mentee</i> (also swaps two mentees between two mentors), release the pair, or mark that somebody left. 📌 pins a pair. Every change can be undone.</li>
          <li>Send the mails – everybody gets one, rejections too.</li>
          <li><b>Save result Excel</b> into the team folder.</li>
        </ol>

        <h3>Late round – new registrations or withdrawals</h3>
        <ol>
          <li>Choose <b>Late round</b>. Drop both new exports <b>and</b> the newest result Excel.</li>
          <li>Existing pairs stay. Only new people and free places are matched. On-time registrations come first.</li>
          <li>Somebody left? Open the pair → <i>… left the program</i>. Only the partner gets a new partner (if possible) and an info mail; all other pairs stay.</li>
          <li>Send the mails – only changes get a mail. Then save the result Excel (new version).</li>
        </ol>
        <p class="muted small">People who are only missing in the export are not withdrawn. Nothing changes for them.</p>

        <h3>Broadcast mail – e.g. a get-together</h3>
        <ol>
          <li>Choose <b>Broadcast mail</b>, drop the newest result Excel.</li>
          <li>Choose recipients, write the text, replace [DATE], [TIME], [PLACE].</li>
          <li>Send with the Outlook package.</li>
        </ol>

        <h3>Many mails at once – Outlook package</h3>
        <ol>
          <li>Download the <b>Outlook package</b>, unzip it (right-click → Extract all).</li>
          <li>Open classic Outlook. Double-click <b>START - Put mails into Outlook.cmd</b>.<br />
            <span class="muted small">“Windows protected your PC” → More info → Run anyway. Outlook asks for access → Allow.</span></li>
          <li>Check the drafts in <i>Drafts › MentorMatch …</i>. Edit or delete single ones.</li>
          <li>In the black window type <b>SEND</b> + Enter. Then in the app: <i>Mark all as done</i> → <i>Save result Excel</i>.</li>
        </ol>

        <p class="muted small">
          Privacy: files are read only in this browser; nothing is uploaded. The result Excel contains personal data – keep it
          on an approved drive. Full documentation: <code>docs/DOCUMENTATION.md</code>.
        </p>
      </div>
    </div>
  );
}
