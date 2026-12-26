/** Broadcast: one text, a personal mail for everybody who is chosen. */
import { useMemo, useState } from "preact/hooks";
import * as XLSX from "xlsx-js-style";
import type { Field } from "../engine/types";
import { DEFAULT_FILTER, bccChunks, broadcastDrafts, filterRecipients, mergeRows, type BroadcastFilter, type Recipient } from "../io/broadcast";
import { defaultSeparator, emlZip, toTestAddress, type MailSettings } from "../io/email";
import { FIELD_NAME } from "../io/format";
import { outlookPackage } from "../io/outlook";
import type { Status } from "../io/rounds";
import { Group, Note, PageHead, Segmented } from "./kit";
import { DownloadButton, MailList, MailView, OutlookSteps, SemesterRow, TemplateEditor, TestModeRow, isWindows } from "./send";
import { copyText, download, nowTime, today } from "./util";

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
type Way = "outlook" | "single" | "word" | "bcc";
const STATUS: Record<Status, string> = { matched: "With a match", unmatched: "Without a match", withdrawn: "Left the program" };

function Tick({ on, onChange, children, n }: { on: boolean; onChange: () => void; children: string; n: number }) {
  return (
    <label class="check"><input type="checkbox" checked={on} onChange={onChange} /> {children} <span class="muted">{n}</span></label>
  );
}

export function BroadcastStep(p: Props) {
  const [filter, setFilter] = useState<BroadcastFilter>(DEFAULT_FILTER);
  const [way, setWay] = useState<Way>(isWindows() ? "outlook" : "single");
  const [copied, setCopied] = useState(-1);
  const [shown, setShown] = useState(0);

  const selected = useMemo(() => filterRecipients(p.recipients, filter), [p.recipients, filter]);
  const drafts = useMemo(() => toTestAddress(broadcastDrafts(p.mail, selected), p.testTo), [p.mail, selected, p.testTo]);
  // Test mode also for the Word list and the BCC addresses.
  const sendTo = useMemo(() => (p.testTo ? selected.map((r) => ({ ...r, email: p.testTo })) : selected), [selected, p.testTo]);
  const t = p.mail.templates.broadcast;
  const count = (pred: (r: Recipient) => boolean) => p.recipients.filter(pred).length;
  const toggle = <K extends keyof BroadcastFilter>(group: K, key: keyof BroadcastFilter[K]) =>
    setFilter({ ...filter, [group]: { ...filter[group], [key]: !filter[group][key] } });
  const left = [...new Set((t.subject + t.body).match(/\[(DATE|TIME|PLACE)\]/g) ?? [])];
  const stamp = () => `${today()}_${nowTime()}`;
  const at = Math.min(shown, Math.max(0, drafts.length - 1));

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
    <div class="page">
      <PageHead title="Broadcast mail">People from {p.source}</PageHead>

      <Group title="Who gets it?" step={1} end={<span class="recipients"><b>{selected.length}</b> {selected.length === 1 ? "person" : "people"}</span>}>
        <div class="who">
          <div>
            {(["mentor", "mentee"] as const).map((r) => (
              <Tick on={filter.roles[r]} onChange={() => toggle("roles", r)} n={count((x) => x.role === r)}>{r === "mentor" ? "Mentors" : "Mentees"}</Tick>
            ))}
          </div>
          <div>
            {(["matched", "unmatched", "withdrawn"] as Status[]).map((s) => (
              <Tick on={filter.statuses[s]} onChange={() => toggle("statuses", s)} n={count((x) => x.status === s)}>{STATUS[s]}</Tick>
            ))}
          </div>
          <div>
            {(["informatics", "mathematics", "ece"] as Field[]).map((f) => (
              <Tick on={filter.fields[f]} onChange={() => toggle("fields", f)} n={count((x) => x.field === f)}>{FIELD_NAME[f]}</Tick>
            ))}
          </div>
        </div>
      </Group>

      <Group title="Write the text" step={2} done={!left.length && !!t.body.trim()}>
        <div class="row column">
          <TemplateEditor
            kind="broadcast" mail={p.mail} onMail={p.onMail} rows={12}
            help={<><code>{"{{#matched}}…{{/matched}}"}</code> is only for people with a match, <code>{"{{^matched}}…{{/matched}}"}</code> only for people without.</>}
          />
          {left.length > 0 && <Note tone="warn">Replace {left.join(", ")} in the text before you send.</Note>}
        </div>
        {/\{\{semester\}\}/.test(t.subject + t.body) && <SemesterRow mail={p.mail} onMail={p.onMail} hint={p.semesterHint} />}
        {drafts.length > 0 && (
          <div class="row column">
            <div class="preview-head">
              <h3>Preview for {selected[at]?.firstName} {selected[at]?.lastName}</h3>
              <span class="grow" />
              <button disabled={at === 0} onClick={() => setShown(at - 1)}>Previous</button>
              <button disabled={at >= drafts.length - 1} onClick={() => setShown(at + 1)}>Next</button>
            </div>
            <MailView d={drafts[at]} />
          </div>
        )}
      </Group>

      <Group title="Send" step={3} class="send">
        <TestModeRow testTo={p.testTo} onTestTo={p.onTestTo} />
        {!drafts.length ? (
          <div class="row"><span class="row-sub">Nobody is chosen yet.</span></div>
        ) : (
          <div class="row column">
            <Segmented<Way>
              label="How to send"
              value={way}
              onChange={setWay}
              options={[
                { value: "outlook", label: "Outlook on Windows" },
                { value: "single", label: "One by one" },
                { value: "word", label: "Word" },
                { value: "bcc", label: "One mail for all" },
              ]}
            />
            {way === "outlook" && (
              <>
                <OutlookSteps />
                <DownloadButton
                  primary={!left.length}
                  onClick={() => download(`MentorMatch-Outlook_${p.testTo ? "TEST_" : ""}Broadcast_${stamp()}.zip`, outlookPackage(drafts, `${p.testTo ? "TEST " : ""}MentorMatch Broadcast ${today()} ${nowTime()}`), "application/zip")}
                >
                  Outlook package ({drafts.length} mails)
                </DownloadButton>
              </>
            )}
            {way === "single" && (
              <>
                <p class="muted">
                  Works on every computer. <b>Open</b> starts your mail program with the finished mail. Or download all as{" "}
                  <button class="link" onClick={() => download(`MentorMatch-Broadcast_${stamp()}.zip`, emlZip(drafts), "application/zip")}>draft files</button> for classic Outlook.
                </p>
                <MailList drafts={drafts} />
              </>
            )}
            {way === "word" && (
              <>
                <p class="muted">Use this if the Outlook package is blocked on your computer.</p>
                <ol class="how">
                  <li>Download the list.</li>
                  <li>In Word: <i>Mailings › Start Mail Merge › E-mail Messages</i>, then <i>Select Recipients › Use an Existing List</i>.</li>
                  <li>Write the text and insert fields like «FirstName».</li>
                  <li><i>Finish & Merge › Send E-mail Messages</i>, with <i>Email</i> in the field “To”.</li>
                </ol>
                <DownloadButton onClick={downloadMergeList}>List for Word ({selected.length} people)</DownloadButton>
              </>
            )}
            {way === "bcc" && (
              <>
                <p class="muted">The fastest way, but <b>without names and partners</b>. Copy the addresses into the BCC field of a new mail, one mail for each group of 50.</p>
                <div class="btn-row">
                  {bccChunks(p.testTo ? sendTo.slice(0, 1) : selected, 50, defaultSeparator()).map((chunk, i) => (
                    <button
                      onClick={async () => {
                        await copyText(chunk);
                        setCopied(i);
                        setTimeout(() => setCopied(-1), 1500);
                      }}
                    >
                      {copied === i ? "Copied" : p.testTo ? "Copy the test address" : `Copy addresses ${i * 50 + 1} to ${Math.min((i + 1) * 50, selected.length)}`}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </Group>
    </div>
  );
}
