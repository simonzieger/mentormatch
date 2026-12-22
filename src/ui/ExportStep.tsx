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
  semesterDiffers,
  looksLikeEmail,
  toTestAddress,
  type Draft,
  type MailSettings,
  type TemplateKind,
} from "../io/email";
import { FIELD_NAME } from "../io/format";
import { outlookPackage } from "../io/outlook";
import { roundLabel, roundSlug, type MailPlan } from "../io/rounds";
import { cls, copyText, download, nowTime, today, watchMailtoOpened } from "./util";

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
  /** File name of the last save in this session, and whether the result changed since then. */
  saved: { file: string; current: boolean } | null;
  /** true once mails of this round were downloaded or opened. */
  mailsOut: boolean;
  onMailsOut: () => void;
  /** Semester that fits the date of the main round. */
  semesterHint: string;
  /** Test mode: every mail goes to this address ("" = off). */
  testTo: string;
  onTestTo: (address: string) => void;
}

const KIND_NAME: Record<TemplateKind, string> = {
  match: "Match (to mentor + mentee)",
  menteeUnmatched: "Mentee without match",
  mentorUnmatched: "Mentor without match",
  partnerWithdrew: "Partner withdrew",
  broadcast: "Broadcast",
  certificate: "Certificate",
};
/** Short names for the summary of this round's mails. */
const KIND_COUNT: Record<TemplateKind, (n: number) => string> = {
  match: (n) => `${n} match mail${n > 1 ? "s" : ""}`,
  menteeUnmatched: (n) => `${n} to mentees without match`,
  mentorUnmatched: (n) => `${n} to mentors without match`,
  partnerWithdrew: (n) => `${n} “partner withdrew”`,
  broadcast: (n) => `${n} broadcast`,
  certificate: (n) => `${n} certificate${n > 1 ? "s" : ""}`,
};
/** The round's kinds (the broadcast template is edited in the broadcast step). */
const ROUND_KINDS: TemplateKind[] = ["match", "menteeUnmatched", "mentorUnmatched", "partnerWithdrew"];

export function ExportStep(p: Props) {
  const [kind, setKind] = useState<TemplateKind>("match");
  const [done, setDone] = useState<Set<string>>(new Set());
  const [sep, setSep] = useState(defaultSeparator());
  const [include, setInclude] = useState<Record<TemplateKind, boolean>>({
    match: true, menteeUnmatched: true, mentorUnmatched: true, partnerWithdrew: true, broadcast: false, certificate: false,
  });
  const [preview, setPreview] = useState<string | null>(null);
  const [copied, setCopied] = useState("");
  const [noMailApp, setNoMailApp] = useState(false);

  const drafts = useMemo(
    () =>
      toTestAddress(
        buildDrafts(
          p.mail, p.mentors, p.mentees, p.plan.newPairs,
          p.plan.unmatchedMenteeIds, p.plan.unmatchedMentorIds, p.plan.lostPartner,
        ).filter((d) => include[d.kind]),
        p.testTo,
      ),
    [p.mail, p.mentors, p.mentees, p.plan, include, p.testTo],
  );
  const round = roundLabel(p.roundIndex);
  const stamp = () => `${today()}_${nowTime()}`;

  const t = p.mail.templates[kind];
  const setTemplate = (field: "subject" | "body", value: string) =>
    p.onMail({ ...p.mail, templates: { ...p.mail.templates, [kind]: { ...t, [field]: value } } });
  const insert = (ph: string) => setTemplate("body", `${t.body}{{${ph}}}`);
  const markDone = (id: string) => {
    const n = new Set(done).add(id);
    setDone(n);
    // One by one: step 1 counts as done when every mail was opened.
    if (drafts.every((d) => n.has(d.id))) p.onMailsOut();
  };
  const toggleDone = (id: string) => {
    const n = new Set(done);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setDone(n);
  };
  const counts = (k: TemplateKind) => drafts.filter((d) => d.kind === k).length;
  const sample = drafts.find((d) => d.kind === kind);
  const summary = ROUND_KINDS.filter((k) => counts(k) > 0).map((k) => KIND_COUNT[k](counts(k)));
  const onPackage = () => {
    const test = p.testTo ? "TEST " : "";
    download(`MentorMatch-Outlook_${test ? "TEST_" : ""}${roundSlug(p.roundIndex)}_${stamp()}.zip`, outlookPackage(drafts, `${test}MentorMatch ${round} ${today()} ${nowTime()}`), "application/zip");
    p.onMailsOut();
  };
  const onEml = () => {
    download(`MentorMatch-Mails_${roundSlug(p.roundIndex)}_${stamp()}.zip`, emlZip(drafts), "application/zip");
    p.onMailsOut();
  };

  return (
    <section class="step">
      <TestModeBar testTo={p.testTo} onTestTo={p.onTestTo} />
      <div class="card finish">
        <h3>Finish the {round} in two steps</h3>
        <p class="muted small">
          {p.roundIndex === 0
            ? "Main round: every participant gets a mail, rejections too."
            : "Only changes get a mail: new pairs, first rejections, and info mails when a partner withdrew. Nobody gets the same news twice."}
        </p>
        <SemesterCheck mail={p.mail} onMail={p.onMail} hint={p.semesterHint} />
        <div class="grid2 finish-steps">
          <div class={cls("finish-step", p.mailsOut && "ok")}>
            <div class="fs-num">{p.mailsOut ? "✓" : "1"}</div>
            <div>
              <b>Send the mails</b>
              {drafts.length ? (
                <>
                  <div class="chips">{summary.map((x) => <span class="chip">{x}</span>)}</div>
                  <p class="muted small">
                    Recommended for classic Outlook on Windows: download the package, unzip it, double-click <i>START</i>.
                    All mails appear as drafts in Outlook. Check them, then type SEND once.
                  </p>
                  <button class="primary" onClick={onPackage}>⤓ Outlook package ({drafts.length} mails)</button>
                  <details class="other-ways">
                    <summary>Other ways</summary>
                    <p class="muted small">
                      <b>One by one:</b> open the list <i>Mails of this round</i> below and click <i>Open</i> for each mail –
                      it opens in your default mail program (also on a Mac or in the new Outlook).
                    </p>
                    <p class="muted small">
                      <b>.eml files:</b> each mail as a file that classic Outlook opens as an unsent draft.{" "}
                      <button class="link small" onClick={onEml}>⤓ {drafts.length} .eml drafts</button>
                    </p>
                  </details>
                </>
              ) : (
                <p class="muted small">No mails in this round – nothing has changed for anybody.</p>
              )}
            </div>
          </div>
          <div class={cls("finish-step", p.saved?.current && "ok")}>
            <div class="fs-num">{p.saved?.current ? "✓" : "2"}</div>
            <div>
              <b>Save the result Excel</b>
              <p class="muted small">
                The Excel is the <b>memory</b> of the app: who is matched with whom, who was told what, who withdrew. The next
                round needs the <b>newest</b> file. Every save is a new version with date and time in the name – keep all
                versions in one team folder.
              </p>
              {p.testTo && (
                <p class="small warn-text">
                  ⚠ Test mode: this Excel says the mails were sent. Do not use it as the memory of a real round. Its name ends with
                  “_TEST”.
                </p>
              )}
              {drafts.length > 0 && !p.mailsOut && (
                <p class="small warn-text">⚠ The mails of this round are not sent yet. The Excel records them as sent.</p>
              )}
              <button class="primary" onClick={p.onExcel}>⤓ Save result Excel</button>
              {p.saved && p.saved.current && (
                <p class="small ok-text">✓ Saved as <b>{p.saved.file}</b>. Load this file in the next round.</p>
              )}
              {p.saved && !p.saved.current && (
                <p class="small warn-text">⚠ Changed since the last save ({p.saved.file}). Save again, so the newest file is right.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      <details class="card mail-list" open={drafts.length > 0 && drafts.length <= 8}>
        <summary>
          <strong>Mails of this round ({drafts.length})</strong>
          <span class="muted small note">check each mail, or send them one by one{done.size > 0 && `; ${done.size} opened`}</span>
        </summary>
        <div class="inline wrap mail-tools">
          {ROUND_KINDS.map((k) => (
            <label class="check small">
              <input type="checkbox" checked={include[k]} onChange={(e) => setInclude({ ...include, [k]: (e.target as HTMLInputElement).checked })} />
              {KIND_NAME[k]} ({include[k] ? counts(k) : 0})
            </label>
          ))}
          <label class="small">
            Separator{" "}
            <select value={sep} onChange={(e) => setSep((e.target as HTMLSelectElement).value)}>
              <option value=";">; (Outlook on Windows)</option>
              <option value=",">, (Mac, new Outlook, others)</option>
            </select>
          </label>
        </div>
        {done.size > 0 && <div class="progress"><span style={{ width: `${drafts.length ? (done.size / drafts.length) * 100 : 0}%` }} /></div>}
        {noMailApp && <NoMailAppHint onClose={() => setNoMailApp(false)} />}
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
                <a
                  class="btn"
                  href={url}
                  onClick={() => {
                    markDone(d.id);
                    watchMailtoOpened(() => setNoMailApp(true));
                  }}
                >
                  Open
                </a>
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
      </details>
      <details class="card">
        <summary><strong>Edit templates & sender</strong> <span class="muted small note">saved in this browser</span></summary>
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

      <div class="card inline-card">
        <span>
          <b>Broadcast mail</b> <span class="muted small">– e.g. an invitation to a get-together, also to people without a match.</span>
        </span>
        <button onClick={p.onBroadcast}>Write a broadcast mail</button>
      </div>

    </section>
  );
}

/** The mails name the semester. A text from last semester is easy to miss, so it is checked here. */
export function SemesterCheck({ mail, onMail, hint }: { mail: MailSettings; onMail: (m: MailSettings) => void; hint: string }) {
  if (!semesterDiffers(mail.semester, hint)) {
    return <p class="small muted">The mails name the <b>{mail.semester}</b>. Signature: <i>{mail.signature}</i>.</p>;
  }
  return (
    <div class="alert soft">
      <b>Right semester?</b> The mails name the <b>{mail.semester || "(empty)"}</b>, but this round fits the <b>{hint}</b>.{" "}
      <button class="small-btn" onClick={() => onMail({ ...mail, semester: hint })}>Use “{hint}”</button>
      <span class="muted small"> · or change it under <i>Edit templates & sender</i>.</span>
    </div>
  );
}

/**
 * Test mode: send every mail to your own address first, with real data.
 * Only for this browser tab – after a reload it is off again, so it cannot be forgotten.
 */
export function TestModeBar({ testTo, onTestTo }: { testTo: string; onTestTo: (a: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(testTo);
  if (!testTo && !editing) {
    return (
      <p class="small muted test-off">
        Want to try it first with real data? <button class="link small" onClick={() => setEditing(true)}>Test mode</button> sends
        every mail to your own address instead of the participants.
      </p>
    );
  }
  if (!testTo) {
    const ok = looksLikeEmail(value);
    return (
      <div class="card test-mode">
        <b>Test mode</b> – every mail goes to this address. Participants get nothing.
        <div class="inline wrap">
          <input type="email" placeholder="your.name@tum.de" value={value} onInput={(e) => setValue((e.target as HTMLInputElement).value)} />
          <button class="primary" disabled={!ok} onClick={() => onTestTo(value.trim())}>Turn on</button>
          <button class="link" onClick={() => setEditing(false)}>Cancel</button>
        </div>
      </div>
    );
  }
  return (
    <div class="card test-mode on">
      <b>Test mode</b>: every mail goes to <b>{testTo}</b>. The real recipients are named in each mail. Participants get
      nothing.{" "}
      <button
        onClick={() => {
          onTestTo("");
          setEditing(false);
        }}
      >
        Turn off for the real sending
      </button>
    </div>
  );
}

/** Shown when "Open" did not bring up a mail program. */
export function NoMailAppHint({ onClose }: { onClose: () => void }) {
  return (
    <div class="alert soft">
      <b>Nothing opened?</b> Then your computer has no mail program set up for such links.
      <ul class="tight">
        <li><b>Mac:</b> open the <i>Mail</i> app → <i>Mail › Settings › General › Default email reader</i> → choose Outlook or Mail.</li>
        <li><b>Windows:</b> <i>Settings › Apps › Default apps</i> → search “MAILTO” → choose Outlook.</li>
        <li><b>Chrome:</b> it may send such links to a web mail. Check <code>chrome://settings/handlers</code>.</li>
        <li>Is the app open inside another app (a preview)? Open <code>MentorMatch.html</code> by double-click in Safari, Chrome or Edge.</li>
      </ul>
      Without changing anything: use <b>Copy</b> and paste into a new mail, or the <b>Outlook package</b> / <b>.eml drafts</b>.{" "}
      <button class="link small" onClick={onClose}>Hide</button>
    </div>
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
