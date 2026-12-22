/**
 * Certificates of participation for mentors: one PDF each, sent as a mail attachment.
 * Recipients come from the newest result Excel (or the current session), like the broadcast.
 */
import { useEffect, useMemo, useState } from "preact/hooks";
import { zipSync } from "fflate";
import type { Field } from "../engine/types";
import type { Recipient } from "../io/broadcast";
import {
  DEFAULT_CERTIFICATE_SETTINGS,
  certificateDraft,
  certificateFileName,
  certificateInput,
  certificatePdf,
  hasMentee,
  type CertificateSettings,
} from "../io/certificate";
import { DEFAULT_MAIL_SETTINGS, emlZip, toTestAddress, type Draft, type MailSettings } from "../io/email";
import { FIELD_NAME } from "../io/format";
import { outlookPackage } from "../io/outlook";
import { readSignKey, type SignKey, type SignKeyInfo } from "../io/sign";
import { fmtDate } from "../io/format";
import { SemesterCheck, TestModeBar } from "./ExportStep";
import { cls, download, nowTime, today } from "./util";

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

export type StoredImage = { dataUrl: string; remember: boolean };

/** Optional digital signature with a personal certificate file (.p12 / .pfx). */
function DigitalSignature(p: Props) {
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [pass, setPass] = useState("");
  const [err, setErr] = useState("");
  if (p.signKey) {
    const i = p.signKey.info;
    return (
      <div class="signkey ok">
        <b>✓ Digitally signed as {i.name || "(no name)"}</b>
        <span class="muted small">
          {i.issuer && `Issued by ${i.issuer} · `}valid until {fmtDate(i.validTo)}
          {i.validTo.getTime() < Date.now() && " – EXPIRED"}
        </span>
        <button class="link small" onClick={() => p.onSignKey(null)}>Remove</button>
      </div>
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
    <div class="signkey">
      <h3 class="sub-h">Digital signature (optional)</h3>
      <p class="muted small">
        With your personal certificate (a .p12 or .pfx file). PDF readers then show who signed, and every change to the PDF
        breaks the signature. The file and the password stay in this browser tab only and are never stored.
      </p>
      <div class="inline wrap">
        <label class="btn-like">
          {file ? file.name : "Choose certificate file"}
          <input
            type="file"
            accept=".p12,.pfx,application/x-pkcs12"
            onChange={async (e) => {
              const f = (e.target as HTMLInputElement).files?.[0];
              if (f) setFile({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
            }}
          />
        </label>
        <input type="password" placeholder="Password of the file" value={pass} onInput={(e) => setPass((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === "Enter" && use()} />
        <button disabled={!file} onClick={use}>Use</button>
      </div>
      {err && <p class="small warn-text">{err}</p>}
    </div>
  );
}
const dataUrlBytes = (url: string) => Uint8Array.from(atob(url.split(",")[1] ?? ""), (c) => c.charCodeAt(0));

export function CertificateStep(p: Props) {
  const mentors = useMemo(() => p.recipients.filter((r) => r.role === "mentor" && r.status !== "withdrawn"), [p.recipients]);
  // Default: every mentor who has a mentee now. Others can be ticked by hand.
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(mentors.filter(hasMentee).map((r) => r.email)));
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [error, setError] = useState("");
  useEffect(() => () => previewUrl && URL.revokeObjectURL(previewUrl), [previewUrl]);

  const shown = showAll ? mentors : mentors.filter((r) => hasMentee(r) || chosen.has(r.email));
  const selected = mentors.filter((r) => chosen.has(r.email));
  const s = p.settings;
  const set = (patch: Partial<CertificateSettings>) => p.onSettings({ ...s, ...patch });
  const t = p.mail.templates.certificate;
  const setTemplate = (k: "subject" | "body", v: string) =>
    p.onMail({ ...p.mail, templates: { ...p.mail.templates, certificate: { ...t, [k]: v } } });
  const toggle = (email: string) => {
    const n = new Set(chosen);
    if (n.has(email)) n.delete(email);
    else n.add(email);
    setChosen(n);
  };
  const images = () => ({
    signature: p.signature ? dataUrlBytes(p.signature.dataUrl) : null,
    logo: p.logo ? dataUrlBytes(p.logo.dataUrl) : null,
  });
  const stamp = () => `${today()}_${nowTime()}`;
  // A certificate needs a signer; the signature image may be left out only with a digital signature.
  const missing = [!s.signerName.trim() && "the signer's name", !p.signature && !p.signKey && "the signature"].filter(Boolean);
  const blocked = !selected.length || !!busy || missing.length > 0;

  async function pdfFor(r: Recipient) {
    return certificatePdf(certificateInput(r, p.mail, new Date()), s, images(), p.signKey?.key ?? null);
  }

  /** Builds all PDFs (with progress) and hands them to `use`. */
  async function build(use: (drafts: Draft[]) => void) {
    setError("");
    try {
      const drafts: Draft[] = [];
      for (const [i, r] of selected.entries()) {
        setBusy(`Creating certificate ${i + 1} of ${selected.length} …`);
        drafts.push(certificateDraft(r, p.mail, await pdfFor(r)));
      }
      use(toTestAddress(drafts, p.testTo).map((d, i) => ({ ...d, attachments: drafts[i].attachments })));
    } catch (e) {
      setError(`The certificates could not be created: ${(e as Error).message}`);
    } finally {
      setBusy("");
    }
  }

  async function preview() {
    const r = selected[0] ?? mentors[0];
    if (!r) return;
    setError("");
    try {
      const pdf = await pdfFor(r);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(URL.createObjectURL(new Blob([pdf as BlobPart], { type: "application/pdf" })));
    } catch (e) {
      setError(`The preview could not be created: ${(e as Error).message}`);
    }
  }

  /** Reads a PNG (or for the logo also a JPG) into a data URL. */
  function readImage(f: File | undefined, jpgToo: boolean, use: (dataUrl: string) => void) {
    if (!f) return;
    const ok = /png$/i.test(f.type) || /\.png$/i.test(f.name) || (jpgToo && (/jpe?g$/i.test(f.type) || /\.jpe?g$/i.test(f.name)));
    if (!ok) return setError(jpgToo ? "Please choose a PNG or JPG file." : "Please choose a PNG file for the signature.");
    setError("");
    const reader = new FileReader();
    reader.onload = () => use(String(reader.result));
    reader.readAsDataURL(f);
  }

  const test = p.testTo ? "TEST_" : "";
  return (
    <section class="step">
      <TestModeBar testTo={p.testTo} onTestTo={p.onTestTo} />

      <div class="card">
        <div class="card-head">
          <h3>Certificates for mentors</h3>
          <span class="muted small">Mentors from: {p.source}</span>
        </div>
        <p class="muted small">
          A formal PDF certificate of participation for each mentor, attached to a short mail. Ticked: every mentor who has a
          mentee now. Tick others by hand, e.g. a mentor whose mentee left during the semester.
        </p>
        <div class="inline wrap mail-tools">
          <label class="check small">
            <input type="checkbox" checked={showAll} onChange={(e) => setShowAll((e.target as HTMLInputElement).checked)} />
            show also mentors without a mentee ({mentors.filter((r) => !hasMentee(r)).length})
          </label>
          <button class="link small" onClick={() => setChosen(new Set(shown.map((r) => r.email)))}>Tick all shown</button>
          <button class="link small" onClick={() => setChosen(new Set())}>Untick all</button>
          <span class="big-inline"><b>{selected.length}</b> certificates</span>
        </div>
        <ul class="mails cert-list">
          {!shown.length && <li class="muted">No mentors in this file.</li>}
          {shown.map((r) => (
            <li class={cls(!chosen.has(r.email) && "off")}>
              <input type="checkbox" checked={chosen.has(r.email)} onChange={() => toggle(r.email)} />
              <div class="mail-main" onClick={() => toggle(r.email)}>
                <div class="name">{r.firstName} {r.lastName}</div>
                <div class="sub">
                  {r.field ? FIELD_NAME[r.field as Field] : "–"} · {r.partnerCount ? `mentee${r.partnerCount > 1 ? "s" : ""}: ${r.partnerNames}` : "no mentee now"} · {r.email}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div class="grid2">
        <div class="card">
          <h3>Signature</h3>
          <label>Signer's name<input value={s.signerName} placeholder="e.g. Dr. Jane Doe" onInput={(e) => set({ signerName: (e.target as HTMLInputElement).value })} /></label>
          <label>Function (one line each)<textarea rows={2} value={s.signerTitle} onInput={(e) => set({ signerTitle: (e.target as HTMLTextAreaElement).value })} /></label>
          <label>Place (before the date)<input value={s.place} onInput={(e) => set({ place: (e.target as HTMLInputElement).value })} /></label>
          <div class="sig">
            {p.signature ? <img src={p.signature.dataUrl} alt="Signature" /> : <span class="muted small">No signature yet.</span>}
            <label class="btn-like">
              {p.signature ? "Change signature (PNG)" : "Choose signature (PNG)"}
              <input type="file" accept="image/png" onChange={(e) => readImage((e.target as HTMLInputElement).files?.[0], false, (dataUrl) => p.onSignature({ dataUrl, remember: p.signature?.remember ?? true }))} />
            </label>
            {p.signature && <button class="link small" onClick={() => p.onSignature(null)}>Remove</button>}
          </div>
          {p.signature && (
            <label class="check small">
              <input type="checkbox" checked={p.signature.remember} onChange={(e) => p.onSignature({ ...p.signature!, remember: (e.target as HTMLInputElement).checked })} />
              Remember the signature in this browser (only on your own computer)
            </label>
          )}
          <p class="muted small">Tip: a scan with a transparent or white background, about 600 × 200 pixels.</p>
          <h3 class="sub-h">Logo (top right)</h3>
          <div class="sig">
            {p.logo ? <img src={p.logo.dataUrl} alt="Logo" /> : <span class="muted small">No logo.</span>}
            <label class="btn-like">
              {p.logo ? "Change logo" : "Choose logo (PNG or JPG)"}
              <input type="file" accept="image/png,image/jpeg" onChange={(e) => readImage((e.target as HTMLInputElement).files?.[0], true, (dataUrl) => p.onLogo({ dataUrl, remember: p.logo?.remember ?? true }))} />
            </label>
            {p.logo && <button class="link small" onClick={() => p.onLogo(null)}>Remove</button>}
          </div>
          {p.logo && (
            <label class="check small">
              <input type="checkbox" checked={p.logo.remember} onChange={(e) => p.onLogo({ ...p.logo!, remember: (e.target as HTMLInputElement).checked })} />
              Remember the logo in this browser
            </label>
          )}
          <p class="muted small">Use the official logo file of your school (corporate design), e.g. as PNG.</p>
          <DigitalSignature {...p} />
          <label class={cls("check small lock", p.signKey && "off")}>
            <input type="checkbox" checked={s.lock && !p.signKey} disabled={!!p.signKey} onChange={(e) => set({ lock: (e.target as HTMLInputElement).checked })} />
            <span>
              <b>Lock the PDF</b> – opens without a password and can be printed, but cannot be changed or copied.
              {p.signKey && " Not used with a digital signature: the signature already shows every change."}
            </span>
          </label>
        </div>

        <div class="card">
          <h3>Check and send</h3>
          <SemesterCheck mail={p.mail} onMail={p.onMail} hint={p.semesterHint} />
          {missing.length > 0 && <div class="alert soft">Still missing: {missing.join(" and ")} (left, under <i>Signature</i>). The preview works already.</div>}
          <div class="cert-actions">
            <button onClick={preview} disabled={!mentors.length}>Preview the first certificate</button>
            <button
              class="primary"
              disabled={blocked}
              onClick={() => build((d) => download(`MentorMatch-Outlook_${test}Certificates_${stamp()}.zip`, outlookPackage(d, `${p.testTo ? "TEST " : ""}MentorMatch Certificates ${today()} ${nowTime()}`), "application/zip"))}
            >
              ⤓ Outlook package ({selected.length} mails with PDF)
            </button>
            <p class="muted small">Like the other Outlook packages: unzip, double-click <i>START</i>, check the drafts, type SEND. Each draft has its certificate attached.</p>
            <details class="other-ways">
              <summary>Other ways</summary>
              <p class="muted small">
                <button class="link small" disabled={blocked} onClick={() => build((d) => download(`MentorMatch-Certificates_${test}${stamp()}.zip`, emlZip(d), "application/zip"))}>
                  ⤓ .eml drafts with PDF
                </button>{" "}
                – for classic Outlook without the script.
              </p>
              <p class="muted small">
                <button
                  class="link small"
                  disabled={blocked}
                  onClick={() =>
                    build((d) => {
                      const files: Record<string, Uint8Array> = {};
                      for (const x of d) for (const a of x.attachments ?? []) files[a.name] = a.data;
                      download(`MentorMatch-Certificate-PDFs_${stamp()}.zip`, zipSync(files), "application/zip");
                    })
                  }
                >
                  ⤓ only the PDFs (ZIP)
                </button>{" "}
                – to print them, or to attach them by hand.
              </p>
            </details>
          </div>
          {busy && <p class="small">{busy}</p>}
          {error && <div class="alert">{error}</div>}
        </div>
      </div>

      {previewUrl && (
        <div class="card">
          <div class="card-head">
            <h3>Preview</h3>
            <button class="icon" title="Close" onClick={() => setPreviewUrl("")}>✕</button>
          </div>
          <iframe class="pdf-preview" src={previewUrl} title="Certificate preview" />
        </div>
      )}

      <details class="card">
        <summary><strong>Edit the certificate and the mail</strong> <span class="muted small note">saved in this browser</span></summary>
        <div class="settings-grid one">
          <label>Title<input value={s.title} onInput={(e) => set({ title: (e.target as HTMLInputElement).value })} /></label>
          <label>
            Text (empty line = new paragraph)
            <textarea rows={10} value={s.body} onInput={(e) => set({ body: (e.target as HTMLTextAreaElement).value })} />
          </label>
          {(["informatics", "mathematics", "ece"] as Field[]).map((f) => (
            <label>
              {`{{programDescription}}`} for {FIELD_NAME[f]}
              <textarea rows={3} value={s.programText[f]} onInput={(e) => set({ programText: { ...s.programText, [f]: (e.target as HTMLTextAreaElement).value } })} />
            </label>
          ))}
          <label>Letterhead (small, at the top)<textarea rows={2} value={s.letterhead} onInput={(e) => set({ letterhead: (e.target as HTMLTextAreaElement).value })} /></label>
          <label>Footer (small, at the bottom)<textarea rows={2} value={s.footer} onInput={(e) => set({ footer: (e.target as HTMLTextAreaElement).value })} /></label>
          <p class="muted small">
            Placeholders: <code>{"{{fullName}}"}</code> <code>{"{{firstName}}"}</code> <code>{"{{program}}"}</code> <code>{"{{field}}"}</code>{" "}
            <code>{"{{semester}}"}</code> <code>{"{{mentees}}"}</code> (“an international student”, “two international students”){" "}
            <code>{"{{programDescription}}"}</code> <code>{"{{programEmail}}"}</code>
          </p>
          <button class="link" onClick={() => p.onSettings({ ...DEFAULT_CERTIFICATE_SETTINGS, signerName: s.signerName, signerTitle: s.signerTitle, place: s.place })}>
            Reset the certificate text
          </button>
          <hr />
          <label>Mail subject<input value={t.subject} onInput={(e) => setTemplate("subject", (e.target as HTMLInputElement).value)} /></label>
          <label>Mail text<textarea rows={8} value={t.body} onInput={(e) => setTemplate("body", (e.target as HTMLTextAreaElement).value)} /></label>
          <button class="link" onClick={() => p.onMail({ ...p.mail, templates: { ...p.mail.templates, certificate: DEFAULT_MAIL_SETTINGS.templates.certificate } })}>
            Reset the mail text
          </button>
        </div>
      </details>
    </section>
  );
}
