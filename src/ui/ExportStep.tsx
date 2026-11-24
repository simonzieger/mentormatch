import { useMemo, useState } from "preact/hooks";
import type { Field, Mentee, Mentor } from "../engine/types";
import {
  DEFAULT_MAIL_SETTINGS,
  MAILTO_SAFE_LENGTH,
  PLACEHOLDERS,
  buildDrafts,
  defaultSeparator,
  emlZip,
  mailtoUrl,
  type Draft,
  type MailSettings,
  type TemplateKind,
} from "../io/email";
import { FIELD_NAME } from "../io/format";
import { outlookPackage } from "../io/outlook";
import { roundLabel, roundSlug, type MailPlan } from "../io/rounds";
import { cls, copyText, download, nowTime, today } from "./util";

interface Props {
  /** All people of the export (also withdrawn ones, for names in mails). */
  mentors: Mentor[];
  mentees: Mentee[];
  /** Mails of this round: only changes. */
  plan: MailPlan;
  roundIndex: number;
  mail: MailSettings;
  onMail: (m: MailSettings) => void;
  onExcel: () => void;
  onBroadcast: () => void;
}

const KIND_NAME: Record<TemplateKind, string> = {
  match: "Match (to mentor + mentee)",
  menteeUnmatched: "Mentee without match",
  mentorUnmatched: "Mentor without match",
  partnerWithdrew: "Partner withdrew",
  broadcast: "Broadcast",
};
/** The round's kinds (the broadcast template is edited in the broadcast step). */
const ROUND_KINDS: TemplateKind[] = ["match", "menteeUnmatched", "mentorUnmatched", "partnerWithdrew"];

export function ExportStep(p: Props) {
  const [kind, setKind] = useState<TemplateKind>("match");
  const [done, setDone] = useState<Set<string>>(new Set());
  const [sep, setSep] = useState(defaultSeparator());
  const [include, setInclude] = useState<Record<TemplateKind, boolean>>({
    match: true, menteeUnmatched: true, mentorUnmatched: true, partnerWithdrew: true, broadcast: false,
  });
  const [preview, setPreview] = useState<string | null>(null);
  const [copied, setCopied] = useState("");

  const drafts = useMemo(
    () =>
      buildDrafts(
        p.mail, p.mentors, p.mentees, p.plan.newPairs,
        p.plan.unmatchedMenteeIds, p.plan.unmatchedMentorIds, p.plan.lostPartner,
      ).filter((d) => include[d.kind]),
    [p.mail, p.mentors, p.mentees, p.plan, include],
  );
  const round = roundLabel(p.roundIndex);
  const stamp = () => `${today()}_${nowTime()}`;

  const t = p.mail.templates[kind];
  const setTemplate = (field: "subject" | "body", value: string) =>
    p.onMail({ ...p.mail, templates: { ...p.mail.templates, [kind]: { ...t, [field]: value } } });
  const insert = (ph: string) => setTemplate("body", `${t.body}{{${ph}}}`);
  const markDone = (id: string) => setDone(new Set(done).add(id));
  const toggleDone = (id: string) => {
    const n = new Set(done);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setDone(n);
  };
  const counts = (k: TemplateKind) => drafts.filter((d) => d.kind === k).length;
  const sample = drafts.find((d) => d.kind === kind);

  return (
    <section class="step">
      <div class="grid2">
        <div class="card">
          <h3>1 · Send the mails of this round ({round})</h3>
          <p class="muted small">
            {p.roundIndex === 0
              ? "Main round: every participant gets a mail, rejections too."
              : "Only changes: new pairs, first rejections, and info mails when a partner withdrew. Nobody gets the same news twice."}
          </p>
          <div class="send-ways">
            <div>
              <b>Many mails, classic Outlook (Windows)</b>
              <p class="muted small">
                Download, unzip, double-click <i>START</i>. All mails appear as drafts in Outlook (folder <i>Drafts › MentorMatch …</i>).
                Check them, then type SEND once – all are sent.
              </p>
              <button
                disabled={!drafts.length}
                onClick={() => download(`MentorMatch-Outlook_${roundSlug(p.roundIndex)}_${stamp()}.zip`, outlookPackage(drafts, `MentorMatch ${round} ${today()} ${nowTime()}`), "application/zip")}
              >
                ⤓ Outlook package ({drafts.length} mails)
              </button>
            </div>
            <div>
              <b>One by one</b>
              <p class="muted small">
                <i>Open</i> in the list below creates the mail in your default mail program. Read it, click Send. Or download
                all as <code>.eml</code> drafts.
              </p>
              <button disabled={!drafts.length} onClick={() => download(`MentorMatch-Mails_${roundSlug(p.roundIndex)}_${stamp()}.zip`, emlZip(drafts), "application/zip")}>
                ⤓ {drafts.length} .eml drafts
              </button>
            </div>
          </div>
        </div>
        <div class="card save-card">
          <h3>2 · Close the round: save the result Excel</h3>
          <p class="small">
            This Excel is the <b>memory</b> of the app: who is matched with whom, since when, who was told what, who withdrew.
            The next late round needs the <b>newest</b> file. Date and time are in the file name, so every save is a new
            version. Keep all versions in one fixed folder (e.g. the team drive) and do not delete old ones – then you can
            always undo a mistake.
          </p>
          <p class="muted small">Save it when the mails of this round are sent.</p>
          {drafts.length > done.size && (
            <p class="small warn-text">
              ⚠ {drafts.length - done.size} of {drafts.length} mails are not marked as done. The Excel records all mails of
              this round as sent.
            </p>
          )}
          <button class="primary" onClick={p.onExcel}>⤓ Save result Excel ({round})</button>
        </div>
      </div>

      <div class="card inline-card">
        <span>
          <b>Broadcast mail</b> <span class="muted small">– e.g. an invitation to a get-together, also to people without a match.</span>
        </span>
        <button onClick={p.onBroadcast}>Write a broadcast mail →</button>
      </div>

      <details class="card">
        <summary><strong>Edit templates & sender</strong> <span class="muted small">· saved in this browser</span></summary>
        <div class="settings-grid">
          <label>Semester (used in the text)<input value={p.mail.semester} onInput={(e) => p.onMail({ ...p.mail, semester: (e.target as HTMLInputElement).value })} /></label>
          <label>Signature<input value={p.mail.signature} onInput={(e) => p.onMail({ ...p.mail, signature: (e.target as HTMLInputElement).value })} /></label>
          {(["informatics", "mathematics", "ece"] as Field[]).map((f) => (
            <label>
              {FIELD_NAME[f]}: program name and address
              <span class="pair-inputs">
                <input value={p.mail.programs[f].name} onInput={(e) => p.onMail({ ...p.mail, programs: { ...p.mail.programs, [f]: { ...p.mail.programs[f], name: (e.target as HTMLInputElement).value } } })} />
                <input value={p.mail.programs[f].email} onInput={(e) => p.onMail({ ...p.mail, programs: { ...p.mail.programs, [f]: { ...p.mail.programs[f], email: (e.target as HTMLInputElement).value } } })} />
              </span>
            </label>
          ))}
          <label class="check"><input type="checkbox" checked={p.mail.ccProgram} onChange={(e) => p.onMail({ ...p.mail, ccProgram: (e.target as HTMLInputElement).checked })} /> Program address in CC</label>
          <label class="check" title="Only if you may send on behalf of this address">
            <input type="checkbox" checked={p.mail.setFrom} onChange={(e) => p.onMail({ ...p.mail, setFrom: (e.target as HTMLInputElement).checked })} /> Send on behalf of the program address (Outlook package and .eml)
          </label>
          <label>
            Separator between recipients
            <select value={sep} onChange={(e) => setSep((e.target as HTMLSelectElement).value)}>
              <option value=";">; (Outlook on Windows)</option>
              <option value=",">, (Mac, new Outlook, others)</option>
            </select>
          </label>
        </div>

        <div class="tabs">
          {ROUND_KINDS.map((k) => (
            <button class={cls(kind === k && "active")} onClick={() => setKind(k)}>{KIND_NAME[k]}</button>
          ))}
        </div>
        <div class="template">
          <div>
            <label>Subject<input value={t.subject} onInput={(e) => setTemplate("subject", (e.target as HTMLInputElement).value)} /></label>
            <label>Text<textarea rows={16} value={t.body} onInput={(e) => setTemplate("body", (e.target as HTMLTextAreaElement).value)} /></label>
            <div class="chips">
              {PLACEHOLDERS[kind].map((ph) => (
                <button class="chip btn" title="Add at the end" onClick={() => insert(ph)}>{`{{${ph}}}`}</button>
              ))}
            </div>
            <p class="muted small">
              Tip: <code>{"{{#sharedHobbies}}…{{/sharedHobbies}}"}</code> shows the part only if there is a value;{" "}
              <code>{"{{^key}}…{{/key}}"}</code> only if there is none.
            </p>
            <button class="link" onClick={() => p.onMail({ ...p.mail, templates: { ...p.mail.templates, [kind]: DEFAULT_MAIL_SETTINGS.templates[kind] } })}>
              Reset template
            </button>
          </div>
          <div class="preview">
            <div class="muted small">Preview with the first recipient</div>
            {sample ? <MailView d={sample} /> : <p class="muted">No mail of this kind in this round.</p>}
          </div>
        </div>
      </details>

      <div class="card">
        <div class="card-head">
          <h3>Mails {round} ({done.size}/{drafts.length} done)</h3>
          <div class="inline wrap">
            {ROUND_KINDS.map((k) => (
              <label class="check small">
                <input type="checkbox" checked={include[k]} onChange={(e) => setInclude({ ...include, [k]: (e.target as HTMLInputElement).checked })} />
                {KIND_NAME[k]} ({include[k] ? counts(k) : 0})
              </label>
            ))}
            {drafts.length > 0 && (
              <button class="link small" onClick={() => setDone(new Set(drafts.map((d) => d.id)))} title="E.g. after sending everything with the Outlook package">
                Mark all as done
              </button>
            )}
          </div>
        </div>
        <div class="progress"><span style={{ width: `${drafts.length ? (done.size / drafts.length) * 100 : 0}%` }} /></div>
        <ul class="mails">
          {!drafts.length && <li class="muted">No mails in this round – nothing has changed.</li>}
          {drafts.map((d) => {
            const url = mailtoUrl(d, sep);
            const long = url.length > MAILTO_SAFE_LENGTH;
            return (
              <li class={cls(done.has(d.id) && "done")}>
                <input type="checkbox" checked={done.has(d.id)} onChange={() => toggleDone(d.id)} title="Done" />
                <div class="mail-main" onClick={() => setPreview(preview === d.id ? null : d.id)}>
                  <div class="name">{d.title}</div>
                  <div class="sub">{d.to.join(", ")}{d.cc.length > 0 && ` · CC ${d.cc.join(", ")}`}</div>
                  {preview === d.id && <MailView d={d} />}
                </div>
                {long && <span class="chip bad" title="Some mail programs cut such long links. Use Copy, the Outlook package or the .eml drafts.">long</span>}
                <a class="btn" href={url} onClick={() => markDone(d.id)}>Open</a>
                <button
                  onClick={async () => {
                    await copyText(`To: ${d.to.join("; ")}\n${d.cc.length ? `CC: ${d.cc.join("; ")}\n` : ""}Subject: ${d.subject}\n\n${d.body}`);
                    setCopied(d.id);
                    setTimeout(() => setCopied(""), 1500);
                  }}
                >
                  {copied === d.id ? "Copied ✓" : "Copy"}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

export function MailView({ d }: { d: Draft }) {
  return (
    <div class="mailview">
      <div><b>To:</b> {d.to.join(", ")}</div>
      {d.cc.length > 0 && <div><b>CC:</b> {d.cc.join(", ")}</div>}
      <div><b>Subject:</b> {d.subject}</div>
      <pre>{d.body}</pre>
    </div>
  );
}
