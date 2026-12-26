/**
 * Certificates of participation for mentors: one PDF each, sent as a mail attachment.
 * The settings are on the left, the finished certificate is always visible on the right.
 * Recipients come from the newest result Excel (or the current session), like the broadcast.
 */
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { zipSync } from "fflate";
import type { Field } from "../engine/types";
import type { Recipient } from "../io/broadcast";
import {
  DEFAULT_CERTIFICATE_SETTINGS,
  certificateDraft,
  certificateInput,
  certificatePdf,
  hasMentee,
  type CertificateSettings,
} from "../io/certificate";
import { emlZip, toTestAddress, type Draft, type MailSettings } from "../io/email";
import { FIELD_NAME, fmtDate } from "../io/format";
import { outlookPackage } from "../io/outlook";
import { readSignKey, type SignKey, type SignKeyInfo } from "../io/sign";
import { FileButton, Group, Note, PageHead, Row, Segmented, Sheet, Switch } from "./kit";
import { DownloadButton, FieldText, OutlookSteps, SemesterRow, TemplateEditor, TestModeRow, isWindows } from "./send";
import { cls, download, nowTime, today } from "./util";

export type StoredImage = { dataUrl: string; remember: boolean };

interface Props {
  recipients: Recipient[];
  source: string;
  mail: MailSettings;
  onMail: (m: MailSettings) => void;
  settings: CertificateSettings;
  onSettings: (s: CertificateSettings) => void;
  signature: StoredImage | null;
  onSignature: (s: StoredImage | null) => void;
  logo: StoredImage | null;
  onLogo: (s: StoredImage | null) => void;
  /** Personal certificate for a digital signature: only for this browser tab, never stored. */
  signKey: { key: SignKey; info: SignKeyInfo } | null;
  onSignKey: (k: { key: SignKey; info: SignKeyInfo } | null) => void;
  semesterHint: string;
  testTo: string;
  onTestTo: (a: string) => void;
}
type Way = "outlook" | "eml" | "pdf";

const dataUrlBytes = (url: string) => Uint8Array.from(atob(url.split(",")[1] ?? ""), (c) => c.charCodeAt(0));
const val = (e: Event) => (e.target as HTMLInputElement).value;

export function CertificateStep(p: Props) {
  const mentors = useMemo(() => p.recipients.filter((r) => r.role === "mentor" && r.status !== "withdrawn"), [p.recipients]);
  // Default: every mentor who has a mentee now. Others can be ticked by hand.
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(mentors.filter(hasMentee).map((r) => r.email)));
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [way, setWay] = useState<Way>(isWindows() ? "outlook" : "pdf");
  const [previewOf, setPreviewOf] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");

  const without = mentors.filter((r) => !hasMentee(r)).length;
  const shown = showAll ? mentors : mentors.filter((r) => hasMentee(r) || chosen.has(r.email));
  const selected = mentors.filter((r) => chosen.has(r.email));
  const s = p.settings;
  const set = (patch: Partial<CertificateSettings>) => p.onSettings({ ...s, ...patch });
  const toggle = (email: string) => {
    const n = new Set(chosen);
    if (n.has(email)) n.delete(email);
    else n.add(email);
    setChosen(n);
  };
  const stamp = () => `${today()}_${nowTime()}`;
  // A certificate needs a signer; the signature image may be left out only with a digital signature.
  const missing = [!s.signerName.trim() && "the name of the signer", !p.signature && !p.signKey && "the signature"].filter(Boolean);
  const blocked = !selected.length || !!busy || missing.length > 0;

  async function pdfFor(r: Recipient) {
    const images = {
      signature: p.signature ? dataUrlBytes(p.signature.dataUrl) : null,
      logo: p.logo ? dataUrlBytes(p.logo.dataUrl) : null,
    };
    return certificatePdf(certificateInput(r, p.mail, new Date()), s, images, p.signKey?.key ?? null);
  }

  // ---------------------------------------------------------------- live preview
  const sample = mentors.find((r) => r.email === previewOf) ?? selected[0] ?? mentors[0];
  const last = useRef(0);
  useEffect(() => {
    if (!sample) return;
    const id = ++last.current;
    // A short pause while typing, so the PDF is not built for every letter.
    const t = setTimeout(async () => {
      try {
        const pdf = await pdfFor(sample);
        if (id !== last.current) return;
        setPreviewUrl(URL.createObjectURL(new Blob([pdf as BlobPart], { type: "application/pdf" })));
        setError("");
      } catch (e) {
        if (id === last.current) setError(`The preview could not be created: ${(e as Error).message}`);
      }
    }, 500);
    return () => clearTimeout(t);
  }, [sample?.email, s, p.signature, p.logo, p.signKey, p.mail]);
  useEffect(() => () => previewUrl && URL.revokeObjectURL(previewUrl), [previewUrl]);

  /** Builds all PDFs (with progress) and hands them to `use`. */
  async function build(use: (drafts: Draft[]) => void) {
    setError("");
    try {
      const drafts: Draft[] = [];
      for (const [i, r] of selected.entries()) {
        setBusy(`Creating certificate ${i + 1} of ${selected.length}…`);
        drafts.push(certificateDraft(r, p.mail, await pdfFor(r)));
      }
      use(toTestAddress(drafts, p.testTo).map((d, i) => ({ ...d, attachments: drafts[i].attachments })));
    } catch (e) {
      setError(`The certificates could not be created: ${(e as Error).message}`);
    } finally {
      setBusy("");
    }
  }

  /** Reads a PNG (or for the logo also a JPG) into a data URL. */
  function readImage(f: File, jpgToo: boolean, use: (dataUrl: string) => void) {
    const ok = /png$/i.test(f.type) || /\.png$/i.test(f.name) || (jpgToo && (/jpe?g$/i.test(f.type) || /\.jpe?g$/i.test(f.name)));
    if (!ok) return setError(jpgToo ? "Please choose a PNG or JPG file." : "Please choose a PNG file for the signature.");
    setError("");
    const reader = new FileReader();
    reader.onload = () => use(String(reader.result));
    reader.readAsDataURL(f);
  }

  const test = p.testTo ? "TEST_" : "";
  return (
    <div class="page wide">
      <PageHead title="Certificates">Mentors from {p.source}</PageHead>
      <div class="split cert">
        <div>
          <Group
            title="Who gets one?" step={1} done={selected.length > 0}
            end={<span class="recipients"><b>{selected.length}</b> {selected.length === 1 ? "mentor" : "mentors"}</span>}
            foot="Ticked: every mentor who has a mentee now. Tick others by hand, for example a mentor whose mentee left."
          >
            <div class="row tools">
              <label class="check"><input type="checkbox" checked={showAll} onChange={(e) => setShowAll((e.target as HTMLInputElement).checked)} /> Show {without} without a mentee</label>
              <span class="grow" />
              <button class="link" onClick={() => setChosen(new Set(shown.map((r) => r.email)))}>Tick all</button>
              <button class="link" onClick={() => setChosen(new Set())}>Untick all</button>
            </div>
            <ul class="mails cert-list">
              {!shown.length && <li class="muted">No mentors in this file.</li>}
              {shown.map((r) => (
                <li class={cls(!chosen.has(r.email) && "off", sample?.email === r.email && "selected")}>
                  <label class="tick"><input type="checkbox" aria-label={`${r.firstName} ${r.lastName}`} checked={chosen.has(r.email)} onChange={() => toggle(r.email)} /></label>
                  <button class="mail-main" title="Show this certificate" onClick={() => setPreviewOf(r.email)}>
                    <span class="name">{r.firstName} {r.lastName}</span>
                    <span class="sub">{r.field ? FIELD_NAME[r.field as Field] : "–"}, {r.partnerCount ? `${r.partnerCount > 1 ? "mentees" : "mentee"} ${r.partnerNames}` : "no mentee now"}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Group>

          <Group title="Who signs?" step={2} done={!missing.length} foot="Everything here stays in this browser for the next semester.">
            <Row label title="Name"><input class="long" value={s.signerName} placeholder="Dr. Jane Doe" onInput={(e) => set({ signerName: val(e) })} /></Row>
            <Row label title="Function" sub="One line each"><textarea class="long" rows={3} value={s.signerTitle} onInput={(e) => set({ signerTitle: val(e) })} /></Row>
            <Row label title="Place"><input class="long" value={s.place} onInput={(e) => set({ place: val(e) })} /></Row>
            <Row title="Signature" sub={p.signature ? undefined : "A PNG, best with a transparent background, about 600 × 200 pixels"}>
              {p.signature && <img class="thumb" src={p.signature.dataUrl} alt="Signature" />}
              {p.signature && <button class="link" onClick={() => p.onSignature(null)}>Remove</button>}
              <FileButton accept="image/png" onFile={(f) => readImage(f, false, (dataUrl) => p.onSignature({ dataUrl, remember: p.signature?.remember ?? true }))}>{p.signature ? "Change…" : "Choose PNG…"}</FileButton>
            </Row>
            {p.signature && (
              <Row label title="Remember the signature" sub="Only on your own computer">
                <Switch on={p.signature.remember} onChange={(remember) => p.onSignature({ ...p.signature!, remember })} />
              </Row>
            )}
            <Row title="Logo" sub={p.logo ? undefined : "The official logo of your school, PNG or JPG. It stands at the top right."}>
              {p.logo && <img class="thumb" src={p.logo.dataUrl} alt="Logo" />}
              {p.logo && <button class="link" onClick={() => p.onLogo(null)}>Remove</button>}
              <FileButton accept="image/png,image/jpeg" onFile={(f) => readImage(f, true, (dataUrl) => p.onLogo({ dataUrl, remember: p.logo?.remember ?? true }))}>{p.logo ? "Change…" : "Choose file…"}</FileButton>
            </Row>
            {p.logo && <Row label title="Remember the logo"><Switch on={p.logo.remember} onChange={(remember) => p.onLogo({ ...p.logo!, remember })} /></Row>}
            <DigitalSignature signKey={p.signKey} onSignKey={p.onSignKey} />
            <Row
              label title="Lock the PDF"
              sub={p.signKey ? "Not needed with a digital signature: every change is visible." : "Opens without a password and can be printed, but not changed or copied."}
            >
              <Switch on={s.lock && !p.signKey} disabled={!!p.signKey} onChange={(lock) => set({ lock })} />
            </Row>
          </Group>

          <Group title="Send" step={3} class="send">
            <SemesterRow mail={p.mail} onMail={p.onMail} hint={p.semesterHint} />
            <TestModeRow testTo={p.testTo} onTestTo={p.onTestTo} />
            <div class="row column">
              <Segmented<Way>
                label="How to send"
                value={way}
                onChange={setWay}
                options={[
                  { value: "outlook", label: "Outlook on Windows" },
                  { value: "eml", label: "Draft files" },
                  { value: "pdf", label: "Only the PDFs" },
                ]}
              />
              {way === "outlook" && <OutlookSteps attachments />}
              {way === "eml" && <p class="muted">Each mail with its PDF as a file (.eml). Classic Outlook opens it as a draft that is not sent yet.</p>}
              {way === "pdf" && <p class="muted">All certificates in one ZIP file, to print them or to attach them by hand. Works on every computer.</p>}
              {missing.length > 0 && <Note>Still missing: {missing.join(" and ")}, in step 2.</Note>}
              {way === "outlook" && (
                <DownloadButton primary disabled={blocked} onClick={() => build((d) => download(`MentorMatch-Outlook_${test}Certificates_${stamp()}.zip`, outlookPackage(d, `${p.testTo ? "TEST " : ""}MentorMatch Certificates ${today()} ${nowTime()}`), "application/zip"))}>
                  {busy || `Outlook package (${selected.length} mails with PDF)`}
                </DownloadButton>
              )}
              {way === "eml" && (
                <DownloadButton primary disabled={blocked} onClick={() => build((d) => download(`MentorMatch-Certificates_${test}${stamp()}.zip`, emlZip(d), "application/zip"))}>
                  {busy || `Draft files with PDF (${selected.length})`}
                </DownloadButton>
              )}
              {way === "pdf" && (
                <DownloadButton
                  primary disabled={blocked}
                  onClick={() =>
                    build((d) => {
                      const files: Record<string, Uint8Array> = {};
                      for (const x of d) for (const a of x.attachments ?? []) files[a.name] = a.data;
                      download(`MentorMatch-Certificate-PDFs_${stamp()}.zip`, zipSync(files), "application/zip");
                    })
                  }
                >
                  {busy || `PDFs (${selected.length})`}
                </DownloadButton>
              )}
            </div>
          </Group>
          {error && <Note tone="warn">{error}</Note>}
        </div>

        <aside class="cert-preview">
          <div class="preview-head">
            <h2>{sample ? `Certificate for ${sample.firstName} ${sample.lastName}` : "Preview"}</h2>
            <span class="grow" />
            <button onClick={() => setEditing(true)}>Edit text…</button>
          </div>
          {previewUrl ? <iframe class="pdf-preview" src={`${previewUrl}#toolbar=0&navpanes=0&view=FitH`} title="Preview of the certificate" /> : <div class="pdf-preview" />}
        </aside>
      </div>
      {editing && <TextSheet {...p} onClose={() => setEditing(false)} />}
    </div>
  );
}

/** Optional digital signature with a personal certificate file (.p12 / .pfx). */
function DigitalSignature(p: Pick<Props, "signKey" | "onSignKey">) {
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [pass, setPass] = useState("");
  const [err, setErr] = useState("");
  if (p.signKey) {
    const i = p.signKey.info;
    const expired = i.validTo.getTime() < Date.now();
    return (
      <Row
        icon={expired ? "warn" : "checkCircle"} tone={expired ? "warn" : "good"}
        title={`Digitally signed as ${i.name || "(no name)"}`}
        sub={`${i.issuer ? `Issued by ${i.issuer}, ` : ""}${expired ? "expired on" : "valid until"} ${fmtDate(i.validTo)}`}
      >
        <button onClick={() => p.onSignKey(null)}>Remove</button>
      </Row>
    );
  }
  const use = () => {
    if (!file) return;
    try {
      const key = { p12: file.bytes, passphrase: pass };
      p.onSignKey({ key, info: readSignKey(key) });
      setErr("");
      setPass("");
    } catch (e) {
      setErr(/password|mac|invalid/i.test((e as Error).message) ? "Wrong password, or not a certificate file." : (e as Error).message);
    }
  };
  return (
    <>
      <Row
        title="Digital signature (optional)"
        sub={file ? file.name : "With your personal certificate file (.p12 or .pfx). PDF readers then show who signed. File and password are never stored."}
      >
        <FileButton accept=".p12,.pfx,application/x-pkcs12" onFile={async (f) => setFile({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })}>{file ? "Change…" : "Choose file…"}</FileButton>
      </Row>
      {file && (
        <div class="row">
          <input class="grow" type="password" autoFocus placeholder="Password of the file" aria-label="Password of the certificate file" value={pass} onInput={(e) => setPass(val(e))} onKeyDown={(e) => e.key === "Enter" && use()} />
          <button class="tinted" onClick={use}>Use</button>
        </div>
      )}
      {err && <div class="row"><span class="warn-text">{err}</span></div>}
    </>
  );
}

function TextSheet(p: Props & { onClose: () => void }) {
  const [tab, setTab] = useState<"cert" | "mail">("cert");
  const s = p.settings;
  const set = (patch: Partial<CertificateSettings>) => p.onSettings({ ...s, ...patch });
  const [before] = useState({ settings: p.settings, mail: p.mail });
  const changed = JSON.stringify(before) !== JSON.stringify({ settings: p.settings, mail: p.mail });
  return (
    <Sheet
      title="Text of the certificate and the mail" onClose={p.onClose}
      onDiscard={changed ? () => { p.onSettings(before.settings); p.onMail(before.mail); } : undefined}
      foot={
        tab === "cert" ? (
          <button class="link" onClick={() => p.onSettings({ ...DEFAULT_CERTIFICATE_SETTINGS, signerName: s.signerName, signerTitle: s.signerTitle, place: s.place, lock: s.lock })}>Restore the original text</button>
        ) : undefined
      }
    >
      <Segmented<"cert" | "mail"> label="Text" value={tab} onChange={setTab} options={[{ value: "cert", label: "Certificate" }, { value: "mail", label: "Mail" }]} />
      {tab === "mail" ? (
        <TemplateEditor kind="certificate" mail={p.mail} onMail={p.onMail} />
      ) : (
        <div class="editor">
          <label class="field">Title<input value={s.title} onInput={(e) => set({ title: val(e) })} /></label>
          <label class="field">Text (an empty line starts a new paragraph)<FieldText rows={10} value={s.body} onInput={(body) => set({ body })} /></label>
          {(["informatics", "mathematics", "ece"] as Field[]).map((f) => (
            <label class="field">Description of the program for {FIELD_NAME[f]}<textarea rows={3} value={s.programText[f]} onInput={(e) => set({ programText: { ...s.programText, [f]: val(e) } })} /></label>
          ))}
          <label class="field">Letterhead (small, at the top)<textarea rows={2} value={s.letterhead} onInput={(e) => set({ letterhead: val(e) })} /></label>
          <label class="field">Footer (small, at the bottom)<textarea rows={2} value={s.footer} onInput={(e) => set({ footer: val(e) })} /></label>
          <p class="muted">
            Fields: <code>{"{{fullName}}"}</code> <code>{"{{firstName}}"}</code> <code>{"{{program}}"}</code> <code>{"{{field}}"}</code> <code>{"{{semester}}"}</code>{" "}
            <code>{"{{mentees}}"}</code> (“two international students”) <code>{"{{programDescription}}"}</code> <code>{"{{programEmail}}"}</code>
          </p>
        </div>
      )}
    </Sheet>
  );
}
