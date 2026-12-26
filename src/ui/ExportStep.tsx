/** Step "Mails": check the mails, send them, save the result Excel. In this order, one below the other. */
import { useMemo, useState } from "preact/hooks";
import type { Field, Mentee, Mentor } from "../engine/types";
import { buildDrafts, emlZip, toTestAddress, type MailSettings, type TemplateKind } from "../io/email";
import { FIELD_NAME } from "../io/format";
import { outlookPackage } from "../io/outlook";
import { roundLabel, roundSlug, type MailPlan } from "../io/rounds";
import { Group, Note, PageHead, Row, Segmented, Sheet, Switch } from "./kit";
import { DownloadButton, MailList, MailView, OutlookSteps, SemesterRow, TemplateEditor, TestModeRow, isWindows } from "./send";
import { download, nowTime, today } from "./util";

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
  match: "New pair, to both",
  menteeUnmatched: "Mentee without a match",
  mentorUnmatched: "Mentor without a match",
  partnerWithdrew: "Partner left",
  broadcast: "Broadcast",
  certificate: "Certificate",
};
/** The round's kinds (the broadcast text is edited in the broadcast screen). */
const ROUND_KINDS: TemplateKind[] = ["match", "menteeUnmatched", "mentorUnmatched", "partnerWithdrew"];
type Way = "outlook" | "single" | "eml";

export function ExportStep(p: Props) {
  const [way, setWay] = useState<Way>(isWindows() ? "outlook" : "single");
  const [include, setInclude] = useState<Record<TemplateKind, boolean>>({
    match: true, menteeUnmatched: true, mentorUnmatched: true, partnerWithdrew: true, broadcast: false, certificate: false,
  });
  const [editing, setEditing] = useState(false);

  const all = useMemo(
    () => buildDrafts(p.mail, p.mentors, p.mentees, p.plan.newPairs, p.plan.unmatchedMenteeIds, p.plan.unmatchedMentorIds, p.plan.lostPartner),
    [p.mail, p.mentors, p.mentees, p.plan],
  );
  const drafts = useMemo(() => toTestAddress(all.filter((d) => include[d.kind]), p.testTo), [all, include, p.testTo]);
  const total = (k: TemplateKind) => all.filter((d) => d.kind === k).length;
  const kinds = ROUND_KINDS.filter((k) => total(k) > 0);
  const round = roundLabel(p.roundIndex);
  const stamp = () => `${today()}_${nowTime()}`;
  const sent = p.mailsOut || !drafts.length;
  const saved = !!p.saved?.current;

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
    <div class="page finish">
      <PageHead title={drafts.length ? `${drafts.length} ${drafts.length === 1 ? "mail is" : "mails are"} ready` : "No mails in this round"}>
        {p.roundIndex === 0
          ? "In the main round, everybody gets a mail, also people without a match."
          : all.length
            ? "Only people with news get a mail. Nobody gets the same news twice."
            : "Nothing has changed for anybody. Save the result Excel to finish the round."}
      </PageHead>

      {all.length > 0 && (
        <Group title="Check the mails" step={1}>
          {kinds.map((k) => (
            <Row label title={KIND_NAME[k]} sub={k === "match" ? "One mail to mentor and mentee together" : undefined}>
              <span class="value">{total(k)}</span>
              <Switch on={include[k]} onChange={(v) => setInclude({ ...include, [k]: v })} />
            </Row>
          ))}
          <SemesterRow mail={p.mail} onMail={p.onMail} hint={p.semesterHint} />
          <Row title="Texts and sender" sub={`Signed by ${p.mail.signature}`}><button onClick={() => setEditing(true)}>Edit texts…</button></Row>
          <TestModeRow testTo={p.testTo} onTestTo={p.onTestTo} />
          {way !== "single" && drafts.length > 0 && (
            <details class="in-group">
              <summary>Read the mails</summary>
              <MailList drafts={drafts} />
            </details>
          )}
        </Group>
      )}

      {drafts.length > 0 && (
        <Group title="Send the mails" step={2} done={p.mailsOut} class="send">
          <div class="row column">
            <Segmented<Way>
              label="How to send"
              value={way}
              onChange={setWay}
              options={[
                { value: "outlook", label: "Outlook on Windows" },
                { value: "single", label: "One by one" },
                { value: "eml", label: "Draft files" },
              ]}
            />
            {way === "outlook" && (
              <>
                <OutlookSteps />
                <DownloadButton primary={!sent} onClick={onPackage}>Outlook package ({drafts.length} mails)</DownloadButton>
              </>
            )}
            {way === "single" && (
              <>
                <p class="muted">Works on every computer. <b>Open</b> starts your mail program with the finished mail, then you send it.{drafts.length > 40 && " For so many mails, a Windows computer with classic Outlook is faster."}</p>
                <MailList drafts={drafts} onAllDone={p.onMailsOut} />
              </>
            )}
            {way === "eml" && (
              <>
                <p class="muted">Each mail as a file (.eml). Classic Outlook opens it as a draft that is not sent yet.</p>
                <DownloadButton primary={!sent} onClick={onEml}>Draft files ({drafts.length})</DownloadButton>
              </>
            )}
          </div>
        </Group>
      )}

      <Group title="Save the result" step={all.length ? 3 : undefined} done={saved} class="save">
        <div class="row column">
          <p>
            The result Excel is the <b>memory</b> of the app: who is matched, who got which mail, who left. You need the newest one for
            the next round. Keep all versions in one team folder.
          </p>
          {p.testTo && <Note tone="warn">Test mode is on. This Excel says that the mails were sent, so do not use it for a real round. Its name ends with “_TEST”.</Note>}
          {!sent && !saved && <Note>The mails are not sent yet. The Excel records them as sent.</Note>}
          {p.saved && !saved && <Note tone="warn">Something changed since the last save. Save again, so that the newest file is right.</Note>}
          <DownloadButton primary={sent && !saved} onClick={p.onExcel}>{saved ? "Save again" : "Save result Excel"}</DownloadButton>
          {saved && (
            <Note tone="good">
              <b>Saved as {p.saved!.file}</b>. It is in your downloads folder. Move it to the team folder.
              {sent && " This round is finished."}
            </Note>
          )}
        </div>
      </Group>

      <p class="group-foot">
        Do you want to invite everybody to a get-together? <button class="link" onClick={p.onBroadcast}>Write a broadcast mail</button>
      </p>

      {editing && <TextsSheet {...p} kinds={kinds} sample={(k) => drafts.find((d) => d.kind === k)} onClose={() => setEditing(false)} />}
    </div>
  );
}

function TextsSheet(p: Props & { kinds: TemplateKind[]; sample: (k: TemplateKind) => Parameters<typeof MailView>[0]["d"] | undefined; onClose: () => void }) {
  const [tab, setTab] = useState<TemplateKind | "sender">("match");
  const kind = tab === "sender" ? "match" : tab;
  const sample = p.sample(kind);
  const [before] = useState(p.mail);
  return (
    <Sheet
      title="Texts and sender" wide onClose={p.onClose}
      onDiscard={JSON.stringify(before) !== JSON.stringify(p.mail) ? () => p.onMail(before) : undefined}
      foot={<span class="muted">Saved in this browser.</span>}>
      <Segmented<TemplateKind | "sender">
        label="Mail"
        value={tab}
        onChange={setTab}
        options={[...ROUND_KINDS.map((k) => ({ value: k, label: KIND_NAME[k] })), { value: "sender", label: "Sender" }]}
      />
      {tab === "sender" ? (
        <SenderFields mail={p.mail} onMail={p.onMail} />
      ) : (
        <div class="grid2 editor-grid">
          <TemplateEditor key={kind} kind={kind} mail={p.mail} onMail={p.onMail} />
          <div class="preview">
            <h3>Preview</h3>
            {sample ? <MailView d={sample} /> : <p class="muted">There is no mail of this kind in this round.</p>}
          </div>
        </div>
      )}
    </Sheet>
  );
}

function SenderFields({ mail, onMail }: { mail: MailSettings; onMail: (m: MailSettings) => void }) {
  const val = (e: Event) => (e.target as HTMLInputElement).value;
  return (
    <>
      <Group>
        <Row label title="Semester in the text"><input value={mail.semester} onInput={(e) => onMail({ ...mail, semester: val(e) })} /></Row>
        <Row label title="Signature"><input value={mail.signature} onInput={(e) => onMail({ ...mail, signature: val(e) })} /></Row>
      </Group>
      <Group title="Names and addresses of the programs">
        {(["informatics", "mathematics", "ece"] as Field[]).map((f) => (
          <Row title={FIELD_NAME[f]}>
            <input aria-label={`${FIELD_NAME[f]}: name`} value={mail.programs[f].name} onInput={(e) => onMail({ ...mail, programs: { ...mail.programs, [f]: { ...mail.programs[f], name: val(e) } } })} />
            <input aria-label={`${FIELD_NAME[f]}: address`} value={mail.programs[f].email} onInput={(e) => onMail({ ...mail, programs: { ...mail.programs, [f]: { ...mail.programs[f], email: val(e) } } })} />
          </Row>
        ))}
      </Group>
      <Group>
        <Row label title="Program address in CC"><Switch on={mail.ccProgram} onChange={(v) => onMail({ ...mail, ccProgram: v })} /></Row>
        <Row label title="Send on behalf of the program address" sub="Only if you are allowed to. For the Outlook package and the draft files.">
          <Switch on={mail.setFrom} onChange={(v) => onMail({ ...mail, setFrom: v })} />
        </Row>
      </Group>
    </>
  );
}
