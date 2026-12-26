/** Step "Files": a checklist of the files this task needs, and what was found in them. */
import { useState } from "preact/hooks";
import type { Field, Mentee, Mentor } from "../engine/types";
import { columnsFor, type Role } from "../io/columns";
import { FIELD_NAME, fieldName, fmtDate, fmtDateTime } from "../io/format";
import { hasLanguageIds, hobbyIdShare, monthHistogram, type ImportResult, type Sheet } from "../io/importer";
import { roundLabel, type EmailChange, type MatchState, type RoundContext } from "../io/rounds";
import type { RoundMode } from "./App";
import { Icon } from "./icons";
import { Group, Note, PageHead, Row } from "./kit";
import { taskOf } from "./tasks";
import { cls, isMemoryOnly, isoDate, loadJson } from "./util";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const ROLE_NAME: Record<Role, string> = { mentor: "Mentors", mentee: "Mentees" };
const FIVE_MONTHS = 150 * 86400000;

interface Props {
  sheets: Partial<Record<Role, Sheet>>;
  imports: { mentor?: ImportResult<Mentor>; mentee?: ImportResult<Mentee> };
  since: Date | null;
  autoSince: Date | null;
  /** true in a late round: the date comes from the main round. */
  sinceFromMain?: boolean;
  onPickFiles: () => void;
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
  roundMode: RoundMode;
  /** The app chose the main round, because no result Excel was dropped. */
  autoMain?: boolean;
  onRoundMode: (m: RoundMode) => void;
  memory: { state: MatchState; fileName: string } | null;
  onClearMemory: () => void;
  ctx: RoundContext;
  emailChanges: EmailChange[];
  onMergeEmail: (c: EmailChange) => void;
  /** People who registered as mentor and as mentee. */
  bothRoles: string[];
  error: string;
}

export function ImportStep(p: Props) {
  const task = taskOf(p.roundMode);
  const needsExport = !isMemoryOnly(p.roundMode);
  const needsMemory = p.roundMode !== "main";
  const loaded = (["mentor", "mentee"] as Role[]).filter((r) => p.sheets[r]);
  const exportOk = loaded.length === 2;
  const missingFile = (needsExport && !exportOk) || (needsMemory && !p.memory);
  // The one-page form is split into two sheets named "file · mentors" and "file · mentees".
  const oneFile = exportOk && p.sheets.mentor!.fileName.includes(" · ");
  const fileNames = oneFile ? p.sheets.mentor!.fileName.split(" · ")[0] : loaded.map((r) => p.sheets[r]!.fileName).join(", ");

  return (
    <div class="page">
      <PageHead title={task.name}>{task.long}</PageHead>

      <Group title={needsExport && needsMemory ? "Load two files" : "Load the file"}>
        {needsExport && (
          <Row
            icon={exportOk ? "checkCircle" : "doc"}
            tone={exportOk ? "good" : "off"}
            title="Registrations from BayernCollab"
            sub={
              exportOk
                ? fileNames
                : loaded.length === 1
                  ? `${ROLE_NAME[loaded[0]]} loaded. The ${ROLE_NAME[loaded[0] === "mentor" ? "mentee" : "mentor"].toLowerCase()} are still missing.`
                  : "The export of the registration page, Excel or CSV"
            }
          >
            {loaded.length > 0 && (
              <button onClick={() => loaded.forEach((r) => p.onRemove(r))}>Remove</button>
            )}
          </Row>
        )}
        {needsMemory && (
          <Row
            class="round-card"
            icon={p.memory ? "checkCircle" : "sheet"}
            tone={p.memory ? "good" : "off"}
            title="Newest result Excel"
            sub={p.memory ? <MemoryLine {...p} /> : "MentorMatch_date_time_….xlsx from the last round. The latest date and time is the newest."}
          >
            {p.memory && <button onClick={p.onClearMemory}>Remove</button>}
          </Row>
        )}
        {missingFile && (
          <button class="drop" onClick={p.onPickFiles}>
            <Icon name="download" size={26} />
            <strong>{needsExport && needsMemory ? "Drop both files here" : "Drop the file here"}</strong>
            <span>or click to choose. Several files at once are fine.</span>
          </button>
        )}
      </Group>
      {missingFile && needsExport && !loaded.length && (
        <p class="group-foot">
          Only practicing?{" "}
          <button class="link" onClick={p.onDemo} title={needsMemory ? "Use it with the result Excel of a demo main round" : undefined}>
            {needsMemory ? "Use demo registrations from September" : "Use demo data"}
          </button>
        </p>
      )}
      {p.error && <Note tone="warn">{p.error}</Note>}
      <RoundNotes {...p} />

      {loaded.length > 0 && needsExport && (
        <Group title="Found in the export">
          <div class="found">
            {(["mentor", "mentee"] as Role[]).map((role) => (
              <Found key={role} role={role} sheet={p.sheets[role]} result={p.imports[role]} {...p} />
            ))}
          </div>
          {p.semesters.length ? <SemesterRow {...p} /> : <DateFilter {...p} />}
        </Group>
      )}
      {needsExport && (["mentor", "mentee"] as Role[]).map((role) => (
        <Problems key={role} role={role} sheet={p.sheets[role]} result={p.imports[role]} {...p} />
      ))}
      <HobbyIdWarning {...p} />
      {p.bothRoles.length > 0 && (
        <Note tone="warn">
          <b>Registered as mentor and as mentee:</b> {p.bothRoles.join(", ")}. The app never pairs a person with themselves. Please
          ask which role is meant. Then delete the other registration in BayernCollab, or mark it as left in the next step.
        </Note>
      )}
      {needsExport && loaded.length > 0 && <Columns {...p} />}
    </div>
  );
}

function MemoryLine(p: Props) {
  const st = p.memory!.state;
  const last = st.rounds[st.rounds.length - 1];
  const count = (role: Role, status: string) => [...st.people.values()].filter((x) => x.role === role && x.status === status).length;
  const gone = count("mentee", "withdrawn") + count("mentor", "withdrawn");
  return (
    <span class="memory">
      {p.memory!.fileName}
      <br />
      {roundLabel(last.index)} of {fmtDateTime(last.date)}: {plural(st.pairs.length, "pair")}, {plural(count("mentee", "unmatched"), "mentee")} and{" "}
      {plural(count("mentor", "unmatched"), "mentor")} without a match{gone > 0 && `, ${gone} left the program`}
    </span>
  );
}

/** Everything that could mean "wrong file" or "wrong task", in plain words. */
function RoundNotes(p: Props) {
  const st = p.memory?.state;
  const last = st?.rounds[st.rounds.length - 1];
  const saved = loadJson<{ round: number; date: string } | null>("lastSaved", null);
  const savedAt = saved ? new Date(saved.date) : null;
  const recent = !!savedAt && Date.now() - savedAt.getTime() < FIVE_MONTHS;
  // A newer state was saved in this browser than the loaded file: probably an older Excel version.
  const newerSaved = last && saved && savedAt!.getTime() > last.date.getTime() + 2_000 ? saved : null;
  const late = p.roundMode === "late";

  if (p.roundMode === "main") {
    return (
      <>
        {p.autoMain && !recent && (
          <Note>
            <b>Main round</b> was chosen because no result Excel was dropped. Is this a late round? Then drop the newest result
            Excel (<code>MentorMatch_date_time_….xlsx</code>) too.
          </Note>
        )}
        {recent && (
          <Note tone="warn">
            <b>Is this really a new semester?</b> In this browser, the {roundLabel(saved!.round)} was already saved on {fmtDateTime(savedAt!)}. A
            main round starts from scratch and sends a mail to <b>everybody</b> again.
            <div class="note-btns"><button onClick={() => p.onRoundMode("late")}>Change to late round</button></div>
          </Note>
        )}
      </>
    );
  }
  if (!st || !last) return null;
  return (
    <>
      {/_TEST\.xlsx$/i.test(p.memory!.fileName) && (
        <Note tone="warn">
          <b>This is the Excel of a test run.</b> Its mails went to a test address. For a real round, load the newest Excel without
          “_TEST” in the name.
        </Note>
      )}
      {Date.now() - last.date.getTime() > FIVE_MONTHS && (
        <Note tone="warn">
          <b>This Excel is older than 5 months.</b> Is it from an earlier semester? For a new semester, choose “Main round”.
        </Note>
      )}
      {newerSaved && (
        <Note tone="warn">
          <b>Is this the newest result Excel?</b> A newer state was already saved in this browser: {roundLabel(newerSaved.round)} of{" "}
          {fmtDateTime(new Date(newerSaved.date))}. With an older file, people who were already informed would get mails again.
        </Note>
      )}
      {p.emailChanges.map((c) => (
        <Note tone="warn">
          <b>New email address?</b> {c.role === "mentor" ? "Mentor" : "Mentee"} {c.name} is missing with {c.oldEmail}, but is new with{" "}
          {c.newEmail} in the export. Without a change, the person counts as new and gets a second match.
          <div class="note-btns"><button onClick={() => p.onMergeEmail(c)}>Same person, use the new address</button></div>
        </Note>
      ))}
      {late && (p.imports.mentor || p.imports.mentee) && (
        <Note tone={p.ctx.newMentees + p.ctx.newMentors > 0 ? "good" : "info"}>
          <b>{roundLabel(p.ctx.roundIndex)}:</b> {p.ctx.newMentees + p.ctx.newMentors === 0 ? "no new registrations" : `${plural(p.ctx.newMentees, "new mentee")} and ${plural(p.ctx.newMentors, "new mentor")}`}.
          {p.ctx.missing.length > 0 && ` ${plural(p.ctx.missing.length, "person").replace("persons", "people")} from the Excel ${p.ctx.missing.length === 1 ? "is" : "are"} missing in the export. Nothing changes for them.`}
        </Note>
      )}
    </>
  );
}

/** How many mentors or mentees count for this round. */
function Found({ role, sheet, result, ...p }: Props & { role: Role; sheet?: Sheet; result?: ImportResult<Mentor | Mentee> }) {
  if (!sheet) return <div class="found-col missing"><span class="big">–</span><span class="found-name">{ROLE_NAME[role]}</span><span class="row-sub">No file yet</span></div>;
  const byField = new Map<string, number>();
  for (const person of result?.people ?? []) byField.set(fieldName(person.field), (byField.get(fieldName(person.field)) ?? 0) + 1);
  const hidden = result?.filteredByDate ?? 0;
  const dup = result?.duplicates ?? 0;
  return (
    <div class="found-col">
      <span class="big">{result?.people.length ?? 0}</span>
      <span class="found-name">{ROLE_NAME[role]}</span>
      <span class="row-sub">{[...byField].sort((a, b) => b[1] - a[1]).map(([f, n]) => `${n} ${f}`).join(", ")}</span>
      {(hidden > 0 || dup > 0) && (
        <span class="row-sub">
          Not counted: {[hidden > 0 && `${hidden} ${p.semesters.length ? "from other semesters" : "older ones"}`, dup > 0 && `${dup} registered twice (the last one counts)`].filter(Boolean).join(", ")}
        </span>
      )}
    </div>
  );
}

const missingColumns = (role: Role, sheet: Sheet) => {
  const cols = columnsFor(role);
  const missing = cols.filter((c) => c.required && !(c.key in sheet.mapping));
  // The field comes from the subject area or from the study program: one of them is needed.
  if (!("subjectArea" in sheet.mapping) && !("studyProgram" in sheet.mapping)) missing.push(cols.find((c) => c.key === "studyProgram")!);
  return missing;
};

function Problems({ role, sheet, result, ...p }: Props & { role: Role; sheet?: Sheet; result?: ImportResult<Mentor | Mentee> }) {
  if (!sheet) return null;
  const missing = missingColumns(role, sheet);
  const who = ROLE_NAME[role];
  return (
    <>
      {missing.length > 0 && (
        <Note tone="warn">
          <b>{who}: column not found.</b> {missing.map((c) => c.label).join(", ")}. Please choose it below under “Columns”.
        </Note>
      )}
      {result && result.sameName.length > 0 && (
        <Note>
          <b>{who}: same name, different email ({result.sameName.length}).</b> Registered twice? If it is the same person, delete one
          registration in BayernCollab. Otherwise do nothing.
          <SameNameList groups={result.sameName} />
        </Note>
      )}
      {result && result.unknownFields.length > 0 && (
        <Note tone="warn">
          <b>{who}: subject area unknown for {plural(result.unknownFields.reduce((s, u) => s + u.count, 0), "person").replace("persons", "people")}.</b> Choose
          it once for each value. The app remembers it.
          <div class="mapping">
            {result.unknownFields.map((u) => (
              <label>
                <span>“{u.label}” ({u.count})</span>
                <select value={p.fieldValues[u.key] ?? ""} onChange={(e) => p.onFieldValue(u.key, (e.target as HTMLSelectElement).value as Field | "")}>
                  <option value="">Do not match</option>
                  {(Object.keys(FIELD_NAME) as Field[]).map((f) => (
                    <option value={f}>{FIELD_NAME[f]}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </Note>
      )}
      {result && hasLanguageIds(result.people) && (
        <Note>
          <b>{who}: languages only as internal IDs.</b> Equal IDs still count as a shared language, but the names are missing in the
          Excel and in the mails.
        </Note>
      )}
      {result && result.issues.length > 0 && (
        <details class="disclosure">
          <summary>{who}: {plural(result.issues.length, "note")} about single rows</summary>
          <ul>
            {result.issues.slice(0, 50).map((i) => (
              <li>Row {i.row} ({i.name}): {i.message}</li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

function SameNameList({ groups }: { groups: { name: string; emails: string[] }[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? groups : groups.slice(0, 3);
  return (
    <>
      <ul>
        {shown.map((g) => (
          <li>{g.name}: {g.emails.join(", ")}</li>
        ))}
      </ul>
      {groups.length > 3 && (
        <button class="link" onClick={() => setAll(!all)}>{all ? "Show less" : `Show all ${groups.length}`}</button>
      )}
    </>
  );
}

/** Which column of the export is what. Found automatically; only needed if something is wrong. */
function Columns(p: Props) {
  const roles = (["mentor", "mentee"] as Role[]).filter((r) => p.sheets[r]);
  const wrong = roles.some((r) => missingColumns(r, p.sheets[r]!).length > 0);
  // One export for both roles: the role column decides, swapping makes no sense.
  const canSwap = roles.some((r) => !p.sheets[r]!.fileName.includes(" · "));
  return (
    <details class="disclosure" open={wrong}>
      <summary>Columns</summary>
      <p class="muted">Found automatically. Change something only if it is wrong. The app remembers it.</p>
      {canSwap && <p><button onClick={p.onSwapRoles}>Swap mentors and mentees</button></p>}
      <div class="grid2">
        {roles.map((role) => {
          const sheet = p.sheets[role]!;
          return (
            <div class="mapping">
              <h3>{ROLE_NAME[role]}</h3>
              {columnsFor(role).map((c) => (
                <label class={cls(c.required && !(c.key in sheet.mapping) && "bad")}>
                  <span>{c.label}{c.required && " (needed)"}</span>
                  <select
                    value={c.key in sheet.mapping ? String(sheet.mapping[c.key]) : ""}
                    onChange={(e) => {
                      const v = (e.target as HTMLSelectElement).value;
                      p.onMapping(role, c.key, v === "" ? null : Number(v));
                    }}
                  >
                    <option value="">Not in the file</option>
                    {sheet.headers.map((h, i) => (
                      <option value={i}>{h || `Column ${i + 1}`}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          );
        })}
      </div>
    </details>
  );
}

/** Hobbies as ids on one side and as names on the other cannot be compared. */
function HobbyIdWarning(p: Props) {
  const a = p.imports.mentor ? hobbyIdShare(p.imports.mentor.people) : 0;
  const b = p.imports.mentee ? hobbyIdShare(p.imports.mentee.people) : 0;
  if (!p.imports.mentor || !p.imports.mentee || Math.abs(a - b) < 0.5) return null;
  const idSide = a > b ? "mentors" : "mentees";
  return (
    <Note tone="warn">
      <b>Hobbies cannot be compared.</b> For the {idSide}, the export has the hobbies only as internal IDs; for the others, as names.
      The matching still works, but without hobbies. The new registration page does not have this problem.
    </Note>
  );
}

/** New form with a semester field: choose the semester instead of a date. */
function SemesterRow(p: Props) {
  return (
    <Row
      label
      title="Semester"
      sub={p.semesterFromMain ? "The same as in the main round. People from earlier rounds always count." : "Only registrations for this semester are used."}
    >
      <select value={p.semester ?? ""} onChange={(e) => p.onSemester((e.target as HTMLSelectElement).value || null)}>
        {p.semesters.map((s) => (
          <option value={s.value}>{s.value} ({s.count})</option>
        ))}
        <option value="">All semesters</option>
      </select>
    </Row>
  );
}

/** Old forms have no semester: use registrations from a date on. */
function DateFilter(p: Props) {
  const dates = [...(p.imports.mentor?.allDates ?? []), ...(p.imports.mentee?.allDates ?? [])];
  if (!dates.length) {
    return (
      <Row title="All registrations are used" sub="No column with the registration date was found. To hide old registrations, choose “Registered on” under “Columns”." />
    );
  }
  const hist = monthHistogram(dates);
  const max = Math.max(...hist.map((h) => h.count));
  const label = (m: string) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "2-digit" });
  return (
    <div class="row column">
      <Row
        label
        title="Use registrations from"
        sub={
          p.autoSince && p.sinceFromMain
            ? `The same as in the main round (${fmtDate(p.autoSince)}). People from earlier rounds always count.`
            : "The export has every registration ever made. Click a month, or choose a date."
        }
      >
        <input
          type="date"
          value={isoDate(p.since)}
          onChange={(e) => {
            const v = (e.target as HTMLInputElement).value;
            p.onSince(v ? new Date(`${v}T00:00:00`) : null);
          }}
        />
      </Row>
      <div class="hist">
        {hist.map((h) => {
          const off = p.since && h.date < new Date(p.since.getFullYear(), p.since.getMonth(), 1);
          return (
            <button class={cls("bar", off && "off")} title={`${plural(h.count, "registration")}. Click to start here.`} onClick={() => p.onSince(h.date)}>
              <span>{h.count}</span>
              <span class="fill" style={{ height: `${Math.max(4, (h.count / max) * 56)}px` }} />
              <span>{label(h.month)}</span>
            </button>
          );
        })}
      </div>
      <div class="hist-btns">
        {p.autoSince && <button class="link" onClick={() => p.onSince(p.autoSince)}>Automatic ({fmtDate(p.autoSince)})</button>}
        <button class="link" onClick={() => p.onSince(null)}>Use all</button>
      </div>
    </div>
  );
}
