/** Parts that every sending screen shares: Outlook steps, list of mails, test mode, semester check, text editor. */
import type { ComponentChildren, RefObject } from "preact";
import { useRef, useState } from "preact/hooks";
import {
  templateProblems,
  DEFAULT_MAIL_SETTINGS,
  MAILTO_SAFE_LENGTH,
  PLACEHOLDERS,
  defaultSeparator,
  looksLikeEmail,
  mailtoUrl,
  semesterDiffers,
  type Draft,
  type MailSettings,
  type TemplateKind,
} from "../io/email";
import { Icon } from "./icons";
import { Note, Row, Switch } from "./kit";
import { cls, copyText, watchMailtoOpened } from "./util";

/** The Outlook package needs classic Outlook on Windows, so other computers start with another way. */
export const isWindows = () => /win/i.test(navigator.platform || navigator.userAgent);

export function OutlookSteps({ attachments }: { attachments?: boolean }) {
  return (
    <ol class="how">
      <li>Download the package and unzip it (right-click, <i>Extract all</i>).</li>
      <li>Open classic Outlook on Windows. Then double-click <b>START</b> in the folder.</li>
      <li>Check the drafts in Outlook{attachments && ". Each one has its PDF attached"}. Nothing is sent yet.</li>
      <li>Type <b>SEND</b> in the black window. All mails go out at once.</li>
    </ol>
  );
}

/** Mails go to your own address first. Only for this window: after a reload it is off, so nobody forgets it. */
export function TestModeRow({ testTo, onTestTo }: { testTo: string; onTestTo: (address: string) => void }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(testTo);
  const on = !!testTo;
  const turnOn = () => looksLikeEmail(value) && onTestTo(value.trim());
  return (
    <>
      <Row label title="Test mode" sub={on ? <>Every mail goes to <b>{testTo}</b>. Participants get nothing.</> : "Send every mail to your own address first."}>
        <Switch
          on={on || open}
          onChange={(v) => {
            setOpen(v);
            if (!v) onTestTo("");
          }}
        />
      </Row>
      {open && !on && (
        <div class="row">
          <input
            class="grow" type="email" autoFocus placeholder="your.name@tum.de" aria-label="Address for the test" value={value}
            onInput={(e) => setValue((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => e.key === "Enter" && turnOn()}
          />
          <button class="tinted" disabled={!looksLikeEmail(value)} onClick={turnOn}>Use this address</button>
        </div>
      )}
    </>
  );
}

/** The mails name the semester. A text from last semester is easy to miss, so it is checked here. */
export function SemesterRow({ mail, onMail, hint }: { mail: MailSettings; onMail: (m: MailSettings) => void; hint: string }) {
  if (!semesterDiffers(mail.semester, hint)) return <Row title="Semester in the text" ><span class="value">{mail.semester}</span></Row>;
  return (
    <Row icon="warn" tone="warn" title="Is this the right semester?" sub={<>The mails say <b>{mail.semester || "nothing"}</b>, but this round fits the <b>{hint}</b>.</>}>
      <button class="tinted" onClick={() => onMail({ ...mail, semester: hint })}>Change to {hint}</button>
    </Row>
  );
}

export function MailView({ d }: { d: Draft }) {
  return (
    <div class="mailview">
      <div><span class="muted">To</span> {d.to.join(", ")}</div>
      {d.cc.length > 0 && <div><span class="muted">CC</span> {d.cc.join(", ")}</div>}
      <div class="subject">{d.subject}</div>
      <pre>{d.body}</pre>
    </div>
  );
}

/**
 * Every mail with its text; "Open" hands it to the mail program, "Copy" puts it on the clipboard.
 * `onOpen` also runs on "Open", for example to save a file that belongs to the mail.
 */
export function MailList({ drafts, onAllDone, onOpen }: { drafts: Draft[]; onAllDone?: () => void; onOpen?: (d: Draft) => void }) {
  const [done, setDone] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<string | null>(null);
  const [copied, setCopied] = useState("");
  const [sep, setSep] = useState(defaultSeparator());
  const [noMailApp, setNoMailApp] = useState(false);
  const mark = (id: string, v: boolean) => {
    const n = new Set(done);
    if (v) n.add(id);
    else n.delete(id);
    setDone(n);
    if (drafts.every((d) => n.has(d.id))) onAllDone?.();
  };
  const count = drafts.filter((d) => done.has(d.id)).length;
  return (
    <div class="mail-list">
      <div class="mail-tools">
        <span class="muted">{count > 0 ? `${count} of ${drafts.length} opened` : `${drafts.length} ${drafts.length === 1 ? "mail" : "mails"}. Click a mail to read it.`}</span>
        <span class="grow" />
        {drafts.some((d) => d.to.length > 1 || d.cc.length > 1) && <label title="Character between two addresses in one mail">
          For{" "}
          <select value={sep} onChange={(e) => setSep((e.target as HTMLSelectElement).value)}>
            <option value=";">Outlook on Windows</option>
            <option value=",">Mac, new Outlook, others</option>
          </select>
        </label>}
      </div>
      {count > 0 && <div class="progress"><span style={{ width: `${(count / drafts.length) * 100}%` }} /></div>}
      {noMailApp && <NoMailAppHint onClose={() => setNoMailApp(false)} />}
      <ul class="mails">
        {drafts.map((d) => {
          const url = mailtoUrl(d, sep);
          return (
            <li class={cls(done.has(d.id) && "done", open === d.id && "open")}>
              <label class="tick" title="Done"><input type="checkbox" checked={done.has(d.id)} onChange={(e) => mark(d.id, (e.target as HTMLInputElement).checked)} aria-label={`Done: ${d.title}`} /></label>
              <button class="mail-main" aria-expanded={open === d.id} onClick={() => setOpen(open === d.id ? null : d.id)}>
                <span class="name">{d.title.replace(" ↔ ", " and ")}</span>
                <span class="sub">{d.to.join(", ")}</span>
              </button>
              {url.length > MAILTO_SAFE_LENGTH && <span class="tag" title="Some mail programs cut long mails that are opened from a link. Use Copy or the Outlook package.">Long, better copy</span>}
              <a
                class="btn"
                href={url}
                onClick={() => {
                  mark(d.id, true);
                  onOpen?.(d);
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
                {copied === d.id ? "Copied" : "Copy"}
              </button>
              {open === d.id && <MailView d={d} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Shown when "Open" did not bring up a mail program. */
function NoMailAppHint({ onClose }: { onClose: () => void }) {
  return (
    <Note tone="warn">
      <b>Nothing opened?</b> Then your computer has no mail program for such links. Use <b>Copy</b> and paste into a new mail, or set one up:
      <ul>
        <li><b>Mac:</b> open the <i>Mail</i> app, then <i>Settings › General › Default email reader</i>.</li>
        <li><b>Windows:</b> <i>Settings › Apps › Default apps</i>, search “MAILTO”, choose Outlook.</li>
        <li><b>Chrome:</b> it may send such links to a web mail. Check <code>chrome://settings/handlers</code>.</li>
        <li>Is this page open inside another app? Open <code>MentorMatch.html</code> by double-click instead.</li>
      </ul>
      <button class="link" onClick={onClose}>Hide</button>
    </Note>
  );
}

/** "menteeFirstName" -> "Mentee first name". */
const fieldLabel = (key: string) => {
  const t = key.replace(/([A-Z])/g, " $1").toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** Text box that marks the fields in colour, so the sentences around them are easy to read. */
export function FieldText({ value, onInput, rows, area }: { value: string; onInput: (v: string) => void; rows: number; area?: RefObject<HTMLTextAreaElement | null> }) {
  const back = useRef<HTMLSpanElement>(null);
  // The coloured copy lies behind the text box and scrolls with it.
  return (
    <span class="field-text">
      <span class="field-marks" ref={back} aria-hidden="true">
        {value.split(/(\{\{[^{}]*\}\})/).map((x, i) => (i % 2 ? <mark class={/^\{\{[#^/]/.test(x) ? "part" : undefined}>{x}</mark> : x))}
        {"\n"}
      </span>
      <textarea
        ref={area} rows={rows} value={value}
        onInput={(e) => onInput((e.target as HTMLTextAreaElement).value)}
        onScroll={(e) => { back.current!.scrollTop = (e.target as HTMLTextAreaElement).scrollTop; }}
      />
    </span>
  );
}

/** Says at once if a field has a typing error. Otherwise the mail would have a gap there. */
export function TemplateWarning({ text, known }: { text: string; known: string[] }) {
  const wrong = templateProblems(text, known);
  if (!wrong.length) return null;
  return <Note tone="warn">Please check the fields: {wrong.join("; ")}. Choose fields with “Insert a field…”.</Note>;
}

/** Subject and text of one kind of mail, with fields that are filled in for each person. */
export function TemplateEditor(p: { kind: TemplateKind; mail: MailSettings; onMail: (m: MailSettings) => void; rows?: number; help?: ComponentChildren }) {
  const t = p.mail.templates[p.kind];
  const area = useRef<HTMLTextAreaElement>(null);
  const set = (patch: Partial<typeof t>) => p.onMail({ ...p.mail, templates: { ...p.mail.templates, [p.kind]: { ...t, ...patch } } });
  const insert = (key: string) => {
    const el = area.current!;
    const token = `{{${key}}}`;
    // At the cursor; without a cursor in the text, at the end.
    const at = document.activeElement === el || el.selectionStart > 0 ? el.selectionStart : t.body.length;
    const end = Math.max(at, el.selectionEnd);
    set({ body: t.body.slice(0, at) + token + t.body.slice(end) });
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(at + token.length, at + token.length);
    });
  };
  const def = DEFAULT_MAIL_SETTINGS.templates[p.kind];
  const changed = t.subject !== def.subject || t.body !== def.body;
  return (
    <div class="editor">
      <label class="field">Subject<input value={t.subject} onInput={(e) => set({ subject: (e.target as HTMLInputElement).value })} /></label>
      <label class="field">Text<FieldText area={area} rows={p.rows ?? 14} value={t.body} onInput={(body) => set({ body })} /></label>
      <TemplateWarning text={`${t.subject}\n${t.body}`} known={PLACEHOLDERS[p.kind]} />
      <div class="editor-tools">
        <select
          aria-label="Insert a field"
          value=""
          onChange={(e) => {
            const el = e.target as HTMLSelectElement;
            if (el.value) insert(el.value);
            el.value = "";
          }}
        >
          <option value="">Insert a field…</option>
          {PLACEHOLDERS[p.kind].map((k) => <option value={k}>{fieldLabel(k)}</option>)}
        </select>
        <span class="grow" />
        {changed && <button class="link" onClick={() => set(def)}>Restore the original text</button>}
      </div>
      <details class="disclosure">
        <summary>How fields work</summary>
        <p class="muted">
          <code>{"{{firstName}}"}</code> is replaced for each person. {p.help ?? (
            <>
              <code>{"{{#key}}…{{/key}}"}</code> shows a part only if there is a value, <code>{"{{^key}}…{{/key}}"}</code> only if there is none.
            </>
          )}
        </p>
      </details>
    </div>
  );
}

/** Download button with the symbol everybody knows. */
export function DownloadButton(p: { primary?: boolean; disabled?: boolean; onClick: () => void; children: ComponentChildren }) {
  return (
    <button class={cls(p.primary && "primary")} disabled={p.disabled} onClick={p.onClick}>
      <Icon name="download" size={17} /> {p.children}
    </button>
  );
}
