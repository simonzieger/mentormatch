import { useState } from "preact/hooks";
import type { Field, Mentee, Mentor } from "../engine/types";
import { columnsFor, type Role } from "../io/columns";
import { FIELD_NAME, fieldName, fmtDate, fmtDateTime } from "../io/format";
import { hasLanguageIds, hobbyIdShare, monthHistogram, type ImportResult, type Sheet } from "../io/importer";
import { roundLabel, type EmailChange, type MatchState, type RoundContext } from "../io/rounds";
import type { RoundMode } from "./App";
import { cls, isMemoryOnly, isoDate, loadJson } from "./util";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const ROLE_NAME: Record<Role, string> = { mentor: "Mentors", mentee: "Mentees" };

interface Props {
  sheets: Partial<Record<Role, Sheet>>;
  imports: { mentor?: ImportResult<Mentor>; mentee?: ImportResult<Mentee> };
  since: Date | null;
  autoSince: Date | null;
  /** true in a late round: the date comes from the main round. */
  sinceFromMain?: boolean;
  onFiles: (files: File[]) => void;
  onDemo: () => void;
  onRemove: (role: Role) => void;
  onSwapRoles: () => void;
  onMapping: (role: Role, key: string, idx: number | null) => void;
  onSince: (d: Date | null) => void;
  /** Semesters in a semester column (new form), newest first. Empty for forms without it. */
  semesters: { value: string; count: number }[];
  semester: string | null;
  /** true in a late round: the semester comes from the main round. */
  semesterFromMain?: boolean;
  onSemester: (s: string | null) => void;
  fieldValues: Record<string, Field | "">;
  onFieldValue: (key: string, field: Field | "") => void;
  roundMode: RoundMode | null;
  /** The app chose the main round, because no result Excel was dropped. */
  autoMain?: boolean;
  onRoundMode: (m: RoundMode) => void;
  memory: { state: MatchState; fileName: string } | null;
  onClearMemory: () => void;
  ctx: RoundContext;
  ready: boolean;
  emailChanges: EmailChange[];
  onMergeEmail: (c: EmailChange) => void;
  /** People who registered as mentor and as mentee. */
  bothRoles: string[];
  onNext: () => void;
  error: string;
}

export function ImportStep(p: Props) {
  const [drag, setDrag] = useState(false);
  const missingText = !p.roundMode
    ? "Drop the files above – or first choose what you want to do."
    : isMemoryOnly(p.roundMode)
      ? "The newest result Excel is missing."
      : p.roundMode === "late" && !p.memory
        ? "The newest result Excel is missing."
        : !p.imports.mentor?.people.length
          ? "The mentor export is missing."
          : "The mentee export is missing.";

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDrag(false);
    p.onFiles([...(e.dataTransfer?.files ?? [])]);
  };

  return (
    <section class="step">
      <RoundCard {...p} />
      <label
        class={cls("drop", drag && "drag")}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
      >
        <input
          type="file"
          multiple
          accept=".xlsx,.xls,.csv,.html,.htm"
          onChange={(e) => p.onFiles([...((e.target as HTMLInputElement).files ?? [])])}
        />
        <div class="drop-icon">⤓</div>
        <strong>
          {isMemoryOnly(p.roundMode)
            ? "Drop the newest result Excel here"
            : p.roundMode === "late"
              ? "Drop the export and the newest result Excel here"
              : "Drop the BayernCollab export here"}
        </strong>
        <span>
          {isMemoryOnly(p.roundMode)
            ? "MentorMatch_date_time_….xlsx"
            : `The registration form (or the two old mentor and mentee exports)${p.roundMode === "late" ? " + MentorMatch_….xlsx" : ""}`}{" "}
          · or click to choose files
        </span>
      </label>
      <div class="drop-foot">
        {p.roundMode === "late" ? (
          <button class="link" onClick={p.onDemo} title="Use it with the result Excel of a demo main round">
            Practice: demo exports with late registrations
          </button>
        ) : !isMemoryOnly(p.roundMode) ? (
          <button class="link" onClick={p.onDemo}>Try it with demo data</button>
        ) : (
          <span />
        )}
        <span class="muted">🔒 Files are read only in this browser. Nothing is uploaded.</span>
      </div>
      {p.error && <div class="alert">{p.error}</div>}

      {(p.sheets.mentor || p.sheets.mentee) && (
        <div class="grid2">
          {(["mentor", "mentee"] as Role[]).map((role) => (
            <FileCard key={role} role={role} sheet={p.sheets[role]} result={p.imports[role]} {...p} />
          ))}
        </div>
      )}

      <HobbyIdWarning {...p} />
      {p.bothRoles.length > 0 && (
        <div class="alert soft">
          <b>Registered as mentor and as mentee:</b> {p.bothRoles.join(", ")}. The app never pairs a person with themselves.
          Please find out which role is meant and delete the other registration in BayernCollab – or mark it as withdrawn in
          step 2.
        </div>
      )}

      {(p.imports.mentor || p.imports.mentee) && (p.semesters.length ? <SemesterFilter {...p} /> : <DateFilter {...p} />)}

      <div class="actions">
        <button class="primary" disabled={!p.ready} onClick={p.onNext}>
          {p.roundMode === "broadcast" ? "Continue to broadcast mail →" : p.roundMode === "certificates" ? "Continue to certificates →" : "Continue to matching →"}
        </button>
        {!p.ready && <span class="muted">{missingText}</span>}
      </div>
    </section>
  );
}

function FileCard({ role, sheet, result, ...p }: Props & { role: Role; sheet?: Sheet; result?: ImportResult<Mentor | Mentee> }) {
  const [open, setOpen] = useState(false);
  if (!sheet) {
    return (
      <div class="card empty">
        <h3>{ROLE_NAME[role]}</h3>
        <p class="muted">No file yet.</p>
      </div>
    );
  }
  const cols = columnsFor(role);
  const missing = cols.filter((c) => c.required && !(c.key in sheet.mapping));
  // The field comes from the subject area or, in the new form, from the study program: one of them is needed.
  if (!("subjectArea" in sheet.mapping) && !("studyProgram" in sheet.mapping)) missing.push(cols.find((c) => c.key === "studyProgram")!);
  const byField = new Map<string, number>();
  for (const person of result?.people ?? []) byField.set(fieldName(person.field), (byField.get(fieldName(person.field)) ?? 0) + 1);

  return (
    <div class="card">
      <div class="card-head">
        <h3>{ROLE_NAME[role]}</h3>
        <span class="file" title={sheet.fileName}>{sheet.fileName}</span>
        <button class="icon" title="Remove file" onClick={() => p.onRemove(role)}>✕</button>
      </div>
      <div class="big">{result?.people.length ?? 0}</div>
      <div class="muted small">
        current {ROLE_NAME[role].toLowerCase()} of {sheet.rows.length} rows
        {result && result.filteredByDate > 0 && <> · {result.filteredByDate} {p.semesters.length ? "from other semesters" : "older ones"} hidden</>}
        {result && result.duplicates > 0 && <> · {result.duplicates} {result.duplicates > 1 ? "duplicates" : "duplicate"} (newest counts)</>}
      </div>
      <div class="chips">
        {[...byField].map(([f, n]) => (
          <span class="chip">{f}: {n}</span>
        ))}
      </div>
      {missing.length > 0 && (
        <div class="alert">Column not found: {missing.map((c) => c.label).join(", ")}. Please choose it below.</div>
      )}
      {result && result.sameName.length > 0 && (
        <div class="alert soft">
          <b>Same name, different email</b> ({result.sameName.length}) – registered twice? If it is the same person, delete
          one registration in BayernCollab. Otherwise do nothing.
          <SameNameList groups={result.sameName} />
        </div>
      )}
      {result && result.unknownFields.length > 0 && (
        <div class="alert soft">
          <b>Subject area unknown</b> for {result.unknownFields.reduce((s, u) => s + u.count, 0)} people. Choose the field for
          each value once – the app remembers it:
          <table class="mapping">
            <tbody>
              {result.unknownFields.map((u) => (
                <tr>
                  <td>“{u.label}” ({u.count})</td>
                  <td>
                    <select value={p.fieldValues[u.key] ?? ""} onChange={(e) => p.onFieldValue(u.key, (e.target as HTMLSelectElement).value as Field | "")}>
                      <option value="">– do not match –</option>
                      {(Object.keys(FIELD_NAME) as Field[]).map((f) => (
                        <option value={f}>{FIELD_NAME[f]}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {result && hasLanguageIds(result.people) && (
        <p class="muted small">
          ℹ︎ The export has the languages only as internal IDs. Equal IDs still count as a shared language, but the language
          names are missing in Excel and in the mails.
        </p>
      )}
      {result && result.issues.length > 0 && (
        <details class="issues">
          <summary>{result.issues.length} notes about single rows</summary>
          <ul>
            {result.issues.slice(0, 50).map((i) => (
              <li>Row {i.row} ({i.name}): {i.message}</li>
            ))}
          </ul>
        </details>
      )}
      <div class="row-btns">
        <button class="link" onClick={() => setOpen(!open || missing.length > 0)}>
          {open || missing.length ? "Hide columns" : "Check columns"}
        </button>
        {/* One export for both roles: the role column decides, swapping makes no sense. */}
        {!sheet.fileName.includes(" · ") && (
          <button class="link" onClick={p.onSwapRoles} title="If the files were recognized the wrong way round">
            Swap mentors ↔ mentees
          </button>
        )}
      </div>
      {(open || missing.length > 0) && (
        <table class="mapping">
          <tbody>
            {cols.map((c) => (
              <tr class={cls(c.required && !(c.key in sheet.mapping) && "bad")}>
                <td>{c.label}{c.required && " *"}</td>
                <td>
                  <select
                    value={c.key in sheet.mapping ? String(sheet.mapping[c.key]) : ""}
                    onChange={(e) => {
                      const v = (e.target as HTMLSelectElement).value;
                      p.onMapping(role, c.key, v === "" ? null : Number(v));
                    }}
                  >
                    <option value="">– not in the file –</option>
                    {sheet.headers.map((h, i) => (
                      <option value={i}>{h || `Column ${i + 1}`}</option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function SameNameList({ groups }: { groups: { name: string; emails: string[] }[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? groups : groups.slice(0, 3);
  return (
    <>
      <ul class="tight">
        {shown.map((g) => (
          <li>{g.name}: {g.emails.join(", ")}</li>
        ))}
      </ul>
      {groups.length > 3 && (
        <button class="link small" onClick={() => setAll(!all)}>{all ? "Show less" : `Show all ${groups.length}`}</button>
      )}
    </>
  );
}

function RoundCard(p: Props) {
  const st = p.memory?.state;
  const last = st?.rounds[st.rounds.length - 1];
  // A newer state was saved in this browser than the loaded file: probably an older Excel version.
  const saved = loadJson<{ round: number; date: string } | null>("lastSaved", null);
  const newerSaved = last && saved && new Date(saved.date).getTime() > last.date.getTime() + 2_000 ? saved : null;
  const count = (role: "mentor" | "mentee", status?: string) =>
    st ? [...st.people.values()].filter((x) => x.role === role && (!status || x.status === status)).length : 0;
  return (
    <div class="card round-card">
      <h3>What do you want to do?</h3>
      <div class="round-options">
        <label class={cls("option", p.roundMode === "main" && "on")}>
          <input type="radio" name="round" checked={p.roundMode === "main"} onChange={() => p.onRoundMode("main")} />
          <span>
            <b>Main round</b>
            <span class="muted small">First matching after the registration deadline. Everybody gets a mail, rejections too.</span>
          </span>
        </label>
        <label class={cls("option", p.roundMode === "late" && "on")}>
          <input type="radio" name="round" checked={p.roundMode === "late"} onChange={() => p.onRoundMode("late")} />
          <span>
            <b>Late round</b>
            <span class="muted small">
              New registrations or withdrawals after the main round. Existing pairs stay. On-time registrations come first.
              Needs the <b>newest</b> result Excel.
            </span>
          </span>
        </label>
        <label class={cls("option", p.roundMode === "broadcast" && "on")}>
          <input type="radio" name="round" checked={p.roundMode === "broadcast"} onChange={() => p.onRoundMode("broadcast")} />
          <span>
            <b>Broadcast mail</b>
            <span class="muted small">E.g. an invitation to a get-together, also to people without a match. Needs only the newest result Excel.</span>
          </span>
        </label>
        <label class={cls("option", p.roundMode === "certificates" && "on")}>
          <input type="radio" name="round" checked={p.roundMode === "certificates"} onChange={() => p.onRoundMode("certificates")} />
          <span>
            <b>Certificates</b>
            <span class="muted small">A PDF certificate of participation for each mentor, sent by mail. Needs only the newest result Excel.</span>
          </span>
        </label>
      </div>
      {p.autoMain && !(saved && Date.now() - new Date(saved.date).getTime() < 150 * 86400000) && (
        <div class="alert soft">
          <b>Main round</b> was chosen because no result Excel was dropped. Is this a late round? Then also drop the newest
          result Excel (<code>MentorMatch_date_time_….xlsx</code>).
        </div>
      )}
      {p.roundMode === "main" && saved && Date.now() - new Date(saved.date).getTime() < 150 * 86400000 && (
        <div class="alert">
          <b>Is this really a new semester?</b> In this browser, the {roundLabel(saved.round)} was already saved on{" "}
          {fmtDateTime(new Date(saved.date))}. A main round starts from scratch and sends a mail to <b>everybody</b> again.
          For new registrations or withdrawals, choose <b>Late round</b>.
        </div>
      )}
      {(p.roundMode === "late" || isMemoryOnly(p.roundMode)) && !st && (
        <div class="alert soft">
          Drop the newest result Excel (<code>MentorMatch_date_time_….xlsx</code>) below{p.roundMode === "late" && ", together with the export"}.
          The newest file has the latest date and time in its name.
        </div>
      )}
      {(p.roundMode === "late" || isMemoryOnly(p.roundMode)) && st && last && (
        <div class="memory">
          <div>
            <b>Memory loaded:</b> {p.memory!.fileName}{" "}
            <button class="icon" title="Load another file" onClick={p.onClearMemory}>✕</button>
          </div>
          <div class="muted small">
            State: {roundLabel(last.index)} of {fmtDateTime(last.date)} · {st.pairs.length} pairs ·{" "}
            {plural(count("mentee", "unmatched"), "mentee")} and {plural(count("mentor", "unmatched"), "mentor")} without match ·{" "}
            {count("mentee", "withdrawn") + count("mentor", "withdrawn")} withdrawn
          </div>
          {/_TEST\.xlsx$/i.test(p.memory!.fileName) && (
            <div class="alert">
              <b>This is the Excel of a test run.</b> Its mails went to a test address. For a real round, load the newest Excel
              without “_TEST” in the name.
            </div>
          )}
          {Date.now() - last.date.getTime() > 150 * 86400000 && (
            <div class="alert">
              <b>This Excel is older than 5 months.</b> Is it from an earlier semester? For a new semester, choose “Main round”.
            </div>
          )}
          {p.emailChanges.map((c) => (
            <div class="alert soft">
              <b>New email address?</b> {c.role === "mentor" ? "Mentor" : "Mentee"} {c.name} is missing with {c.oldEmail}, but is
              new with {c.newEmail} in the export.{" "}
              <button class="small-btn" onClick={() => p.onMergeEmail(c)}>Same person – use the new address</button>
              <div class="muted small">Otherwise the person counts as new and gets a second match.</div>
            </div>
          ))}
          {newerSaved && (
            <div class="alert">
              <b>Is this the newest result Excel?</b> A newer state was already saved in this browser:{" "}
              {roundLabel(newerSaved.round)} of {fmtDateTime(new Date(newerSaved.date))}. With an older file, people who were
              already informed would get mails again.
            </div>
          )}
          {p.roundMode === "late" && (p.imports.mentor || p.imports.mentee) && (
            <div class="chips">
              <span class="chip good">This round: {roundLabel(p.ctx.roundIndex)}</span>
              <span class={cls("chip", p.ctx.newMentees > 0 && "good")}>{plural(p.ctx.newMentees, "new mentee")}</span>
              <span class={cls("chip", p.ctx.newMentors > 0 && "good")}>{plural(p.ctx.newMentors, "new mentor")}</span>
              {p.ctx.missing.length > 0 && (
                <span class="chip bad" title={p.ctx.missing.map((m) => `${m.firstName} ${m.lastName} (${m.email})`).join("\n")}>
                  {p.ctx.missing.length} missing in the export → no change for them
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Hobbies as ids on one side and as names on the other cannot be compared. */
function HobbyIdWarning(p: Props) {
  const a = p.imports.mentor ? hobbyIdShare(p.imports.mentor.people) : 0;
  const b = p.imports.mentee ? hobbyIdShare(p.imports.mentee.people) : 0;
  if (!p.imports.mentor || !p.imports.mentee || Math.abs(a - b) < 0.5) return null;
  const idSide = a > b ? "mentors" : "mentees";
  return (
    <div class="alert">
      <b>Hobbies cannot be compared:</b> for the {idSide}, the export has the hobbies only as internal IDs; for the others,
      as names. The matching still works, but without hobbies. Fix: use the same option list with fixed texts in both forms.
    </div>
  );
}

/** New form with a semester field: choose the semester instead of a date. */
function SemesterFilter(p: Props) {
  return (
    <div class="card">
      <h3>Semester</h3>
      <p class="muted small">
        The export has every registration ever made. Only registrations for this semester are used.
        {p.semesterFromMain && <> Same as in the main round. People from earlier rounds always count.</>}
      </p>
      <div class="inline wrap">
        <select value={p.semester ?? ""} onChange={(e) => p.onSemester((e.target as HTMLSelectElement).value || null)}>
          {p.semesters.map((s) => (
            <option value={s.value}>{s.value} ({s.count} registrations)</option>
          ))}
          <option value="">All semesters</option>
        </select>
      </div>
    </div>
  );
}

function DateFilter(p: Props) {
  const dates = [...(p.imports.mentor?.allDates ?? []), ...(p.imports.mentee?.allDates ?? [])];
  if (!dates.length) {
    return (
      <div class="card">
        <h3>Current registrations</h3>
        <p class="muted">
          No column with the registration date was found, so all rows are used. Choose the column “Registered on” under
          “Check columns” to hide old registrations.
        </p>
      </div>
    );
  }
  const hist = monthHistogram(dates);
  const max = Math.max(...hist.map((h) => h.count));
  const label = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "2-digit" });
  return (
    <div class="card">
      <h3>Use only current registrations</h3>
      <p class="muted small">
        The export has every registration ever made. Click a month or choose a date.
        {p.autoSince && !p.sinceFromMain && <> Found automatically: current round from {fmtDate(p.autoSince)}.</>}
        {p.autoSince && p.sinceFromMain && <> Same as in the main round: registrations from {fmtDate(p.autoSince)}. People from earlier rounds always count.</>}
      </p>
      <div class="hist">
        {hist.map((h) => {
          const off = p.since && h.date < new Date(p.since.getFullYear(), p.since.getMonth(), 1);
          return (
            <button class={cls("bar", off && "off")} title={`${h.count} registrations`} onClick={() => p.onSince(h.date)}>
              <span class="n">{h.count}</span>
              <span class="fill" style={{ height: `${Math.max(6, (h.count / max) * 70)}px` }} />
              <span class="m">{label(h.month)}</span>
            </button>
          );
        })}
      </div>
      <div class="inline">
        <label>
          Registrations from{" "}
          <input
            type="date"
            value={isoDate(p.since)}
            onChange={(e) => {
              const v = (e.target as HTMLInputElement).value;
              p.onSince(v ? new Date(`${v}T00:00:00`) : null);
            }}
          />
        </label>
        {p.autoSince && <button class="link" onClick={() => p.onSince(p.autoSince)}>Automatic</button>}
        <button class="link" onClick={() => p.onSince(null)}>Use all</button>
      </div>
    </div>
  );
}
