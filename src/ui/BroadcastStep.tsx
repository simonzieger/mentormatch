import { useMemo, useState } from "preact/hooks";
import * as XLSX from "xlsx-js-style";
import type { Field } from "../engine/types";
import {
  DEFAULT_FILTER,
  bccChunks,
  broadcastDrafts,
  filterRecipients,
  mergeRows,
  type BroadcastFilter,
  type Recipient,
} from "../io/broadcast";
import { DEFAULT_MAIL_SETTINGS, PLACEHOLDERS, defaultSeparator, emlZip, mailtoUrl, MAILTO_SAFE_LENGTH, toTestAddress, type MailSettings } from "../io/email";
import { FIELD_NAME } from "../io/format";
import { outlookPackage } from "../io/outlook";
import { STATUS_NAME, type Status } from "../io/rounds";
import { MailView, NoMailAppHint, SemesterCheck, TestModeBar } from "./ExportStep";
import { cls, copyText, download, nowTime, today, watchMailtoOpened } from "./util";

interface Props {
  recipients: Recipient[];
  /** Where the list comes from, e.g. the file name of the result Excel. */
  source: string;
  mail: MailSettings;
  onMail: (m: MailSettings) => void;
  semesterHint: string;
  testTo: string;
  onTestTo: (address: string) => void;
}

export function BroadcastStep(p: Props) {
  const [filter, setFilter] = useState<BroadcastFilter>(DEFAULT_FILTER);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [sep, setSep] = useState(defaultSeparator());
  const [noMailApp, setNoMailApp] = useState(false);

  const selected = useMemo(() => filterRecipients(p.recipients, filter), [p.recipients, filter]);
  const drafts = useMemo(() => toTestAddress(broadcastDrafts(p.mail, selected), p.testTo), [p.mail, selected, p.testTo]);
  // Test mode also for the Word list and the BCC addresses.
  const sendTo = useMemo(() => (p.testTo ? selected.map((r) => ({ ...r, email: p.testTo })) : selected), [selected, p.testTo]);
  const t = p.mail.templates.broadcast;
  const setTemplate = (k: "subject" | "body", v: string) =>
    p.onMail({ ...p.mail, templates: { ...p.mail.templates, broadcast: { ...t, [k]: v } } });
  const count = (pred: (r: Recipient) => boolean) => p.recipients.filter(pred).length;
  const toggle = <K extends keyof BroadcastFilter>(group: K, key: keyof BroadcastFilter[K]) =>
    setFilter({ ...filter, [group]: { ...filter[group], [key]: !filter[group][key] } });
  const flash = (id: string) => {
    setCopied(id);
    setTimeout(() => setCopied(""), 1500);
  };
  const placeholdersLeft = /\[(DATE|TIME|PLACE)\]/.test(t.subject + t.body);
  const stamp = () => `${today()}_${nowTime()}`;

  function downloadMergeList() {
    const { headers, rows } = mergeRows(p.mail, sendTo);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([headers, ...rows]), "Recipients");
    download(
      `MentorMatch-Recipients_${stamp()}.xlsx`,
      new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
  }

  return (
    <section class="step">
      <TestModeBar testTo={p.testTo} onTestTo={p.onTestTo} />
      <div class="card">
        <div class="card-head">
          <h3>Broadcast mail</h3>
          <span class="muted small">Recipients from: {p.source}</span>
        </div>
        <p class="muted small">
          For invitations and news to all participants – also to people without a match. Every mail is personal (name,
          program, partner).
        </p>
        <div class="filters">
          <div>
            <b>Role</b>
            {(["mentor", "mentee"] as const).map((r) => (
              <label class="check small">
                <input type="checkbox" checked={filter.roles[r]} onChange={() => toggle("roles", r)} />
                {r === "mentor" ? "Mentors" : "Mentees"} ({count((x) => x.role === r)})
              </label>
            ))}
          </div>
          <div>
            <b>Status</b>
            {(["matched", "unmatched", "withdrawn"] as Status[]).map((s) => (
              <label class="check small">
                <input type="checkbox" checked={filter.statuses[s]} onChange={() => toggle("statuses", s)} />
                {STATUS_NAME[s]} ({count((x) => x.status === s)})
              </label>
            ))}
          </div>
          <div>
            <b>Program</b>
            {(["informatics", "mathematics", "ece"] as Field[]).map((f) => (
              <label class="check small">
                <input type="checkbox" checked={filter.fields[f]} onChange={() => toggle("fields", f)} />
                {FIELD_NAME[f]} ({count((x) => x.field === f)})
              </label>
            ))}
          </div>
          <div class="big-count">
            <div class="big">{selected.length}</div>
            <div class="muted small">recipients</div>
          </div>
        </div>
      </div>

      <div class="card">
        <h3>Text</h3>
        {/\{\{semester\}\}/.test(t.subject + t.body) && <SemesterCheck mail={p.mail} onMail={p.onMail} hint={p.semesterHint} />}
        <div class="template">
          <div>
            <label>Subject<input value={t.subject} onInput={(e) => setTemplate("subject", (e.target as HTMLInputElement).value)} /></label>
            <label>Text<textarea rows={16} value={t.body} onInput={(e) => setTemplate("body", (e.target as HTMLTextAreaElement).value)} /></label>
            <div class="chips">
              {PLACEHOLDERS.broadcast.map((ph) => (
                <button class="chip btn" title="Add at the end" onClick={() => setTemplate("body", `${t.body}{{${ph}}}`)}>{`{{${ph}}}`}</button>
              ))}
            </div>
            <p class="muted small">
              <code>{"{{#matched}}…{{/matched}}"}</code> only for people with a partner, <code>{"{{^matched}}…{{/matched}}"}</code>{" "}
              only for people without. <code>{"{{partnerNames}}"}</code> = names of the partners.
            </p>
            <button class="link" onClick={() => p.onMail({ ...p.mail, templates: { ...p.mail.templates, broadcast: DEFAULT_MAIL_SETTINGS.templates.broadcast } })}>
              Reset template
            </button>
          </div>
          <div class="preview">
            <div class="muted small">Preview</div>
            {drafts[0] ? <MailView d={drafts[0]} /> : <p class="muted">No recipients selected.</p>}
          </div>
        </div>
        {placeholdersLeft && (
          <div class="alert">
            <b>The text still has placeholders</b> like [DATE], [TIME] or [PLACE]. Replace them before you send.
          </div>
        )}
      </div>

      <div class="grid3">
        <div class="card">
          <h3>A · Outlook package (recommended)</h3>
          <p class="muted small">
            Personal mails to everybody, with classic Outlook on Windows. Unzip, double-click <i>START</i>: all mails appear as
            drafts in Outlook. Check them, then type SEND once.
          </p>
          <button
            disabled={!drafts.length}
            onClick={() => download(`MentorMatch-Outlook_${p.testTo ? "TEST_" : ""}Broadcast_${stamp()}.zip`, outlookPackage(drafts, `${p.testTo ? "TEST " : ""}MentorMatch Broadcast ${today()} ${nowTime()}`), "application/zip")}
          >
            ⤓ Outlook package ({drafts.length} mails)
          </button>
        </div>
        <div class="card">
          <h3>B · Word mail merge</h3>
          <p class="muted small">
            If the Outlook package is blocked on your PC. Download the list, then in Word: <i>Mailings → Start Mail Merge → E-mail
            Messages → Select Recipients → Use an Existing List</i>. Write the text, insert fields like «FirstName», then{" "}
            <i>Finish & Merge → Send E-mail Messages</i> (To: Email).
          </p>
          <button disabled={!selected.length} onClick={downloadMergeList}>⤓ Recipient list for Word (.xlsx)</button>
        </div>
        <div class="card">
          <h3>C · One mail, everybody in BCC</h3>
          <p class="muted small">
            Fastest, but <b>not personal</b> (no names, no partners). Copy the addresses in groups of 50 and paste them into
            the BCC field.
          </p>
          <div class="inline wrap">
            {bccChunks(p.testTo ? sendTo.slice(0, 1) : selected, 50, sep).map((chunk, i) => (
              <button
                class="small-btn"
                onClick={async () => {
                  await copyText(chunk);
                  flash(`bcc${i}`);
                }}
              >
                {copied === `bcc${i}` ? "Copied ✓" : `Addresses ${i * 50 + 1}–${Math.min((i + 1) * 50, selected.length)}`}
              </button>
            ))}
          </div>
        </div>
      </div>

      <details class="card mail-list">
        <summary>
          <strong>Mails one by one ({drafts.length})</strong>
          <span class="muted small"> · check each mail, or open them one by one{done.size > 0 && ` · ${done.size} opened`}</span>
        </summary>
        <div class="card-head">
          <span />
          <div class="inline wrap">
            <button class="link small" disabled={!drafts.length} onClick={() => download(`MentorMatch-Broadcast_${stamp()}.zip`, emlZip(drafts), "application/zip")}>
              ⤓ as .eml drafts
            </button>
            <label class="small">
              Separator{" "}
              <select value={sep} onChange={(e) => setSep((e.target as HTMLSelectElement).value)}>
                <option value=";">; (Outlook on Windows)</option>
                <option value=",">, (Mac, others)</option>
              </select>
            </label>
          </div>
        </div>
        <div class="progress"><span style={{ width: `${drafts.length ? (done.size / drafts.length) * 100 : 0}%` }} /></div>
        {noMailApp && <NoMailAppHint onClose={() => setNoMailApp(false)} />}
        <ul class="mails">
          {drafts.map((d) => {
            const url = mailtoUrl(d, sep);
            return (
              <li class={cls(done.has(d.id) && "done")}>
                <input
                  type="checkbox"
                  checked={done.has(d.id)}
                  onChange={() => {
                    const n = new Set(done);
                    if (n.has(d.id)) n.delete(d.id);
                    else n.add(d.id);
                    setDone(n);
                  }}
                />
                <div class="mail-main" onClick={() => setPreview(preview === d.id ? null : d.id)}>
                  <div class="name">{d.title}</div>
                  <div class="sub">{d.to.join(", ")}</div>
                  {preview === d.id && <MailView d={d} />}
                </div>
                {url.length > MAILTO_SAFE_LENGTH && <span class="chip bad" title="Too long for some mail programs. Use Copy or a package.">long</span>}
                <a
                  class="btn"
                  href={url}
                  onClick={() => {
                    setDone(new Set(done).add(d.id));
                    watchMailtoOpened(() => setNoMailApp(true));
                  }}
                >
                  Open
                </a>
                <button
                  onClick={async () => {
                    await copyText(`To: ${d.to.join("; ")}\nSubject: ${d.subject}\n\n${d.body}`);
                    flash(d.id);
                  }}
                >
                  {copied === d.id ? "Copied ✓" : "Copy"}
                </button>
              </li>
            );
          })}
        </ul>
      </details>
    </section>
  );
}
