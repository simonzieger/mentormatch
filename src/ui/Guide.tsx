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
          <li>Export the registrations from BayernCollab (one file with the new form, or the two old exports) and drop them into the app.</li>
          <li>Check the <i>Semester</i> (new form) or the date under <i>Use only current registrations</i> (old forms). Follow any yellow hint.</li>
          <li>
            <b>Check matching:</b> click <i>Needs a look</i>. It lists only pairs with a problem (other field, a wish not met,
            a late mentor). Click a row to change the mentor or the mentee. 📌 pins a pair. Every change can be undone.
          </li>
          <li><b>Mails & result:</b> ① download the Outlook package and send the mails, ② save the result Excel.</li>
        </ol>

        <h3>Late round – new registrations or withdrawals</h3>
        <ol>
          <li>Drop the <b>new</b> export (or both old exports) <b>and</b> the newest result Excel. The app switches to <i>Late round</i> by itself.</li>
          <li>Existing pairs stay. Only new people and free places are matched. On-time registrations come first.</li>
          <li>Somebody left? Click the pair → <i>… left the program</i>. Only the partner gets a new partner (if possible) and an info mail.</li>
          <li>Send the mails (only changes get a mail), then save the result Excel – a new version.</li>
        </ol>
        <p class="muted small">
          People who are only missing in the export are not withdrawn. Nothing changes for them. Someone who registered
          twice counts with the last registration; after the matching, a new registration does not change a pair.
        </p>

        <h3>Broadcast mail – e.g. a get-together</h3>
        <ol>
          <li>Choose <b>Broadcast mail</b>, drop the newest result Excel.</li>
          <li>Choose recipients, write the text, replace [DATE], [TIME], [PLACE].</li>
          <li>Send with the Outlook package.</li>
        </ol>

        <h3>Certificates for mentors</h3>
        <ol>
          <li>Choose <b>Certificates</b>, drop the newest result Excel.</li>
          <li>Check the ticked mentors, type the signer's name, choose the signature (PNG), look at the preview.</li>
          <li>Optional: <i>Digital signature</i> with your certificate file (.p12) – PDF readers then show who signed.</li>
          <li>Send with the Outlook package – every mail has its PDF attached.</li>
        </ol>
        <p class="muted small">Set up once, then everything is kept in the browser. For another computer: <i>Settings: save to a file</i> at the bottom.</p>

        <h3>Many mails at once – Outlook package</h3>
        <ol>
          <li>Download the <b>Outlook package</b>, unzip it (right-click → Extract all).</li>
          <li>Open classic Outlook. Double-click <b>START - Put mails into Outlook.cmd</b>.<br />
            <span class="muted small">“Windows protected your PC” → More info → Run anyway. Outlook asks for access → Allow.</span></li>
          <li>Check the drafts in <i>Drafts › MentorMatch …</i>. Edit or delete single ones.</li>
          <li>In the black window type <b>SEND</b> + Enter.</li>
        </ol>

        <h3>Test with real data</h3>
        <p class="small">
          In <i>Mails & result</i> click <b>Test mode</b> and type your own address: every mail goes to you, the real recipients
          are named in it. Keep the exports unchanged – the app knows people by their email address.
        </p>

        <h3>Practice first</h3>
        <p class="small">
          <i>Try it with demo data</i> runs a main round with invented people. Save its result Excel, then choose <i>Late round</i>,
          click <i>Practice: demo exports with late registrations</i> and drop that Excel – a full late round to try withdrawals.
        </p>

        <p class="muted small">
          Privacy: files are read only in this browser; nothing is uploaded. The result Excel contains personal data – keep it
          on an approved drive. The full guide with pictures and a semester plan:{" "}
          <a href="https://github.com/simonzieger/mentormatch/blob/main/docs/USER-GUIDE.md" target="_blank" rel="noopener">User guide (online)</a>.
        </p>
      </div>
    </div>
  );
}
