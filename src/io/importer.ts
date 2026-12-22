/**
 * Reads the Confluence/ConfiForms Excel export (xlsx, xls, csv, html table)
 * and turns rows into Mentor / Mentee objects.
 */
import { FORM_HOBBIES, FORM_HOBBY_LABELS, FORM_LANGUAGES, FORM_PROGRAM_FIELD, FORM_STUDY_PROGRAMS, ROLE_BY_LABEL, optionId } from "./formSpec";
import * as XLSX from "xlsx-js-style";
import {
  clean,
  fixMojibake,
  fold,
  isOpaqueId,
  normalizeCapacity,
  normalizeComment,
  normalizeCountry,
  normalizeDate,
  normalizeField,
  normalizeGender,
  normalizeHobbies,
  normalizeLanguages,
  normalizeLevel,
  normalizeYesNo,
} from "../engine/normalize";
import type { Field, Mentee, Mentor, Person } from "../engine/types";
import { autoMap, detectRole, normHeader, type Role } from "./columns";
export { autoMap };

export interface Sheet {
  fileName: string;
  headers: string[];
  rows: unknown[][];
  role: Role | null;
  mapping: Record<string, number>;
  /** Earlier registrations of the same person, already left out (one-form export: the last one counts). */
  replaced?: number;
}

/** Reads the first sheet of a file. Finds the header row even below title rows. */
export function readSheet(fileName: string, data: ArrayBuffer): Sheet {
  const all = isText(fileName, data) ? readCsv(data) : readWorkbook(data);
  const headerIdx = findHeaderRow(all);
  const headers = (all[headerIdx] ?? []).map((h) => clean(h).replace(/^"+|"+$/g, ""));
  const rows = all.slice(headerIdx + 1).filter((r) => r.some((c) => clean(c) !== ""));
  const role = detectRole(headers, fileName);
  const sheet: Sheet = { fileName, headers, rows, role, mapping: {} };
  if (role) sheet.mapping = refineByContent(sheet, autoMap(headers, role));
  return sheet;
}

function readWorkbook(data: ArrayBuffer): unknown[][] {
  const wb = XLSX.read(data, { type: "array", cellDates: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: "" });
}

/** CSV or text: true if the file name says so, or if the bytes are not a ZIP/OLE file. */
function isText(fileName: string, data: ArrayBuffer): boolean {
  if (/\.(csv|txt|tsv)$/i.test(fileName)) return true;
  const b = new Uint8Array(data.slice(0, 4));
  const zip = b[0] === 0x50 && b[1] === 0x4b;
  const ole = b[0] === 0xd0 && b[1] === 0xcf;
  const html = /^\s*</.test(new TextDecoder().decode(b));
  return !zip && !ole && !html && /\.(xls|xlsx)$/i.test(fileName) === false;
}

/** Decodes UTF-8 (with or without BOM); falls back to Windows-1252 (Excel "CSV" on Windows). */
function decode(data: ArrayBuffer): string {
  try {
    return fixMojibake(new TextDecoder("utf-8", { fatal: true }).decode(data).replace(/^\uFEFF/, ""));
  } catch {
    return new TextDecoder("windows-1252").decode(data);
  }
}

/**
 * Small CSV parser: quotes, "" escapes, line breaks inside quotes, delimiter , ; or tab.
 * Also repairs files in which every line is wrapped in one extra pair of quotes.
 */
export function readCsv(data: ArrayBuffer | string): unknown[][] {
  const text = typeof data === "string" ? data : decode(data);
  const firstLine = text.split(/\r?\n/)[0] ?? "";
  const delim = [",", ";", "\t"].sort((a, b) => count(firstLine, b) - count(firstLine, a))[0];
  // Lines that were quoted as a whole (seen in BayernCollab exports) come out as one cell: parse them again.
  const rows = parseCsv(text, delim).map((r) =>
    r.length === 1 && count(r[0], delim) > 2 ? (parseCsv(r[0], delim)[0] ?? r) : r,
  );
  return rows.map((r) => r.map((c) => c.replace(/^"+|"+$/g, "").trim()));
}

const count = (s: string, ch: string) => s.split(ch).length - 1;

function parseCsv(text: string, delim: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cellText = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cellText += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cellText += ch;
    } else if (ch === '"' && cellText === "") quoted = true;
    else if (ch === delim) {
      row.push(cellText);
      cellText = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cellText);
      rows.push(row);
      row = [];
      cellText = "";
    } else cellText += ch;
  }
  if (cellText !== "" || row.length) {
    row.push(cellText);
    rows.push(row);
  }
  return rows;
}

/**
 * The export can contain two columns with the same name ("Student status at TUM"):
 * one holds the study program, the other the subject area. The values decide.
 */
export function refineByContent(sheet: Pick<Sheet, "headers" | "rows">, mapping: Record<string, number>): Record<string, number> {
  const out = { ...mapping };
  const values = (idx: number) => sheet.rows.map((r) => clean(r[idx])).filter(Boolean).slice(0, 200);
  const share = (idx: number, re: RegExp) => {
    const v = values(idx);
    return v.length ? v.filter((x) => re.test(x)).length / v.length : 0;
  };
  const candidates = sheet.headers
    .map((h, idx) => ({ h: normHeader(h), idx }))
    .filter((c) => /student status|study program|studiengang|subject area|affiliation|field of study/.test(c.h))
    .map((c) => c.idx);
  const pick = (key: string, re: RegExp, exclude?: number) => {
    let best = -1;
    let bestShare = 0.5;
    for (const idx of candidates) {
      const sh = share(idx, re);
      if (idx !== exclude && sh > bestShare) {
        best = idx;
        bestShare = sh;
      }
    }
    if (best < 0) return undefined;
    for (const k of Object.keys(out)) if (out[k] === best) delete out[k];
    out[key] = best;
    return best;
  };
  const program = pick("studyProgram", /^(bsc|msc|b\.sc|m\.sc|bachelor|master|exchange)/i);
  pick("subjectArea", /^(informatics|mathematics|electrical|computer science|math)/i, program);
  return out;
}

function findHeaderRow(all: unknown[][]): number {
  let best = 0;
  let bestHits = -1;
  for (let i = 0; i < Math.min(all.length, 15); i++) {
    const norm = all[i].map(normHeader);
    const hits = norm.filter((h) => /name|mail|gender|hobby|language|nationality|program|subject/.test(h)).length;
    if (hits > bestHits) {
      best = i;
      bestHits = hits;
    }
  }
  return best;
}

export interface ImportIssue {
  row: number; // 1-based row in the sheet (after the header)
  name: string;
  message: string;
}

export interface ImportResult<T extends Person> {
  people: T[];
  /** Groups of people with the same name but different emails (registered twice?). */
  sameName: { name: string; emails: string[] }[];
  /** Raw values of the program/subject columns that gave no field, with the number of people. */
  unknownFields: { key: string; label: string; count: number }[];
  /** All registration dates (for the date filter preview). */
  allDates: Date[];
  filteredByDate: number;
  duplicates: number;
  issues: ImportIssue[];
}

const cell = (row: unknown[], mapping: Record<string, number>, key: string): unknown =>
  key in mapping ? row[mapping[key]] : undefined;

/** Key of the raw program/subject values, for the user's manual field choice. */
export const fieldKey = (subject: unknown, program: unknown) => `${clean(subject)}|${clean(program)}`;

export function toPeople<R extends Role>(
  sheet: Sheet,
  role: R,
  since: Date | null,
  /** The user's choice for values that give no field (e.g. a code like "1"). */
  fieldValues: Record<string, Field | ""> = {},
  /** Emails that are always kept, also if older than `since` (people from earlier rounds). */
  keep: Set<string> = new Set(),
  /** Only rows of this semester (if the form has a semester field). Replaces the date filter. */
  semester: string | null = null,
): ImportResult<R extends "mentor" ? Mentor : Mentee> {
  type P = R extends "mentor" ? Mentor : Mentee;
  const m = sheet.mapping;
  const issues: ImportIssue[] = [];
  const allDates: Date[] = [];
  let filteredByDate = 0;
  const byEmail = new Map<string, P>();
  let duplicates = sheet.replaced ?? 0;
  const unknown = new Map<string, { key: string; label: string; count: number }>();

  sheet.rows.forEach((row, i) => {
    const get = (k: string) => cell(row, m, k);
    const email = clean(get("email")).toLowerCase();
    const firstName = clean(get("firstName"));
    const lastName = clean(get("lastName"));
    const name = `${firstName} ${lastName}`.trim() || email || `Row ${i + 1}`;
    const registeredAt = normalizeDate(get("registeredAt"));
    if (registeredAt) allDates.push(registeredAt);
    const kept = keep.has(clean(get("email")).toLowerCase());
    if (semester && "semester" in m) {
      if (semesterName(get("semester")) !== semesterName(semester) && !kept) {
        filteredByDate++;
        return;
      }
    } else if (since && registeredAt && registeredAt < since && !kept) {
      filteredByDate++;
      return;
    }
    if (!email || !email.includes("@")) {
      issues.push({ row: i + 1, name, message: "No valid email – row skipped" });
      return;
    }
    // "Other program" (new form) says nothing about the program: treat it as empty (no "Other program" in mails).
    const rawProgram = clean(fromFormId(get("studyProgram")));
    const studyProgram = /^other( program)?$/i.test(rawProgram) ? "" : rawProgram;
    const key = fieldKey(get("subjectArea"), studyProgram);
    // New form: no subject area question – the study program says it (FORM_PROGRAM_FIELD).
    const subject = get("subjectArea");
    const known =
      (fold(subject)
        ? normalizeField(subject, studyProgram)
        : FORM_PROGRAM_FIELD.get(fold(studyProgram)) ?? normalizeField(subject, studyProgram)) ?? null;
    const field = known ?? (fieldValues[key] || null);
    if (!known) {
      const label = [clean(get("subjectArea")), studyProgram].filter(Boolean).join(" / ") || "(empty)";
      const u = unknown.get(key) ?? { key, label, count: 0 };
      u.count++;
      unknown.set(key, u);
    }

    const base = {
      id: email,
      email,
      firstName,
      lastName,
      gender: normalizeGender(get("gender")),
      birthDate: normalizeDate(get("birthDate")),
      nationality: normalizeCountry(get("nationality")),
      field,
      studyProgram,
      level: normalizeLevel(get("level")) !== "unknown" ? normalizeLevel(get("level")) : normalizeLevel(studyProgram),
      languages: normalizeLanguages([get("language1"), get("language2"), get("language3")].map(fromFormId)),
      hobbies: normalizeHobbies([get("hobby1"), get("hobby2"), get("hobby3")].map(fromFormId)),
      comments: normalizeComment(get("comments")),
      registeredAt,
    };

    const person = (
      role === "mentor"
        ? {
            ...base,
            role: "mentor",
            germanSkills: normalizeYesNo(get("germanSkills")),
            capacity: normalizeCapacity(get("capacity")),
            preferredCountry: normalizeCountry(get("preferredCountry")),
            availableFrom: normalizeDate(get("availableFrom")),
            wantsSameGender: normalizeYesNo(get("wantsSameGender")),
          }
        : {
            ...base,
            role: "mentee",
            homeCountry: normalizeCountry(get("homeCountry")),
            wantsSameGender: normalizeYesNo(get("wantsSameGender")),
            homeUniversity: clean(get("homeUniversity")),
            wantsGermanSpeaker: normalizeYesNo(get("wantsGermanSpeaker")),
            arrivalDate: normalizeDate(get("arrivalDate")),
          }
    ) as P;

    // The same person registered twice: keep the newest registration.
    const prev = byEmail.get(email);
    if (prev) {
      duplicates++;
      const newer = !prev.registeredAt || !registeredAt || registeredAt >= prev.registeredAt;
      if (!newer) return;
    }
    byEmail.set(email, person);
  });

  const people = [...byEmail.values()];
  const byName = new Map<string, P[]>();
  for (const p of people) {
    const key = fold(`${p.firstName} ${p.lastName}`).replace(/\s+/g, " ");
    if (key.trim()) byName.set(key, [...(byName.get(key) ?? []), p]);
  }
  const sameName = [...byName.values()]
    .filter((g) => g.length > 1)
    .map((g) => ({ name: `${g[0].firstName} ${g[0].lastName}`, emails: g.map((x) => x.email) }));
  return { people, sameName, unknownFields: [...unknown.values()], allDates, filteredByDate, duplicates, issues };
}

/**
 * Language ids that most people give (very likely English). They say nothing about a good match.
 * Only for opaque ids: readable names are handled by the engine (English is ignored there).
 */
export function frequentLanguageIds(people: Person[], share = 0.6): string[] {
  if (!people.length) return [];
  const count = new Map<string, number>();
  for (const p of people) for (const l of p.languages) if (isOpaqueId(l)) count.set(l, (count.get(l) ?? 0) + 1);
  return [...count].filter(([, n]) => n / people.length > share).map(([l]) => l);
}

export const hasLanguageIds = (people: Person[]) => people.some((p) => p.languages.some(isOpaqueId));

/** Share of hobby entries that are ids instead of names. */
export const hobbyIdShare = (people: Person[]) => {
  const all = people.flatMap((p) => p.hobbies);
  return all.length ? all.filter(isOpaqueId).length / all.length : 0;
};

/**
 * Guesses the start of the current registration round:
 * the newest block of registrations without a gap of more than `gapDays`.
 */
export function guessRoundStart(dates: Date[], gapDays = 45): Date | null {
  if (!dates.length) return null;
  const sorted = [...dates].sort((a, b) => b.getTime() - a.getTime());
  let start = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (start.getTime() - sorted[i].getTime() > gapDays * 86400000) break;
    start = sorted[i];
  }
  return new Date(start.getFullYear(), start.getMonth(), start.getDate());
}

/** Registrations per month, for the preview chart. */
export function monthHistogram(dates: Date[]): { month: string; count: number; date: Date }[] {
  const map = new Map<string, number>();
  for (const d of dates) {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, count]) => ({ month, count, date: new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1) }));
}

// ---------------------------------------------------------------- option ids of the new form

/** Hobbies, languages and study programs of the new form by their option id ("board-games-chess-card-games"). */
const FORM_LABEL_BY_ID = new Map(
  [
    ...[...FORM_HOBBIES, ...FORM_LANGUAGES, ...FORM_STUDY_PROGRAMS].map((label) => [optionId(label), label] as const),
    // The form shows hobbies as "Sports – football / soccer"; the matching and the mails use the hobby alone.
    ...[...FORM_HOBBY_LABELS].map(([hobby, label]) => [label.toLowerCase(), hobby] as const),
  ],
);
/** If ConfiForms exports option ids instead of labels: back to the label. Other values stay. */
export const fromFormId = (v: unknown): unknown => (typeof v === "string" && FORM_LABEL_BY_ID.get(v.trim().toLowerCase())) || v;

// ---------------------------------------------------------------- one form for both roles

/** Header of the column that says "mentor" or "mentee" (one form for both roles). */
const ROLE_ALIASES = ["i register as", "register as", "registration as", "participate as", "role"];

/** Index of the role column, or -1. */
export function roleColumn(headers: string[]): number {
  const norm = headers.map(normHeader);
  for (const alias of ROLE_ALIASES) {
    const i = norm.findIndex((h) => h === alias || h.startsWith(alias + " "));
    if (i >= 0) return i;
  }
  return -1;
}

const roleOf = (v: unknown): Role | null => {
  const s = fold(v);
  const byLabel = ROLE_BY_LABEL.get(s); // new form: the options describe the situation
  if (byLabel) return byLabel;
  if (s.startsWith("mentee")) return "mentee";
  if (s.startsWith("mentor")) return "mentor";
  return s.includes("mentee") ? "mentee" : s.includes("mentor") ? "mentor" : null;
};

/**
 * Rule of the form: to correct something, people register again – the last registration counts.
 * So per semester and email address only the newest row stays, even if the role changed in between.
 * (Within one role, toPeople does the same; this also covers a change from mentor to mentee and back.)
 */
function latestPerPerson(sheet: Sheet): unknown[][] {
  const m = autoMap(sheet.headers, "mentor");
  const col = (k: string) => (k in m ? (m as Record<string, number>)[k] : -1);
  const [email, created, semester] = [col("email"), col("registeredAt"), col("semester")];
  if (email < 0) return sheet.rows;
  const newest = new Map<string, { row: unknown[]; at: number }>();
  sheet.rows.forEach((r, i) => {
    const address = clean(r[email]).toLowerCase();
    if (!address) return;
    const key = `${semester >= 0 ? semesterName(clean(r[semester])) : ""}|${address}`;
    // Without a time, the later row counts (exports are in the order of registration).
    const at = normalizeDate(created >= 0 ? r[created] : null)?.getTime() ?? i;
    const prev = newest.get(key);
    if (!prev || at >= prev.at) newest.set(key, { row: r, at });
  });
  const keep = new Set([...newest.values()].map((x) => x.row));
  return sheet.rows.filter((r) => !clean(r[email]) || keep.has(r));
}

/**
 * One export with mentors and mentees (new form with a role field) -> two sheets.
 * Returns null if the file has no role column with mentor/mentee values.
 */
export function splitByRole(sheet: Sheet): Partial<Record<Role, Sheet>> | null {
  const idx = roleColumn(sheet.headers);
  if (idx < 0) return null;
  const rows: Record<Role, unknown[][]> = { mentor: [], mentee: [] };
  const replaced: Record<Role, number> = { mentor: 0, mentee: 0 };
  const latest = new Set(latestPerPerson(sheet));
  for (const r of sheet.rows) {
    const role = roleOf(r[idx]);
    if (role && latest.has(r)) rows[role].push(r);
    else if (role) replaced[role]++;
  }
  if (!rows.mentor.length && !rows.mentee.length) return null;
  const part = (role: Role): Sheet => {
    const s: Sheet = { ...sheet, fileName: `${sheet.fileName} · ${role}s`, rows: rows[role], role, mapping: {}, replaced: replaced[role] };
    s.mapping = refineByContent(s, autoMap(sheet.headers, role));
    return s;
  };
  return { mentor: part("mentor"), mentee: part("mentee") };
}

// ---------------------------------------------------------------- semesters

/** Sort key of a semester text: "Winter semester 2026/27" > "Summer semester 2026". null if no year. */
export function semesterKey(text: string): number | null {
  const s = fold(text);
  const y = s.match(/(19|20)\d\d/);
  if (!y) return null;
  const winter = /winter|\bws\b|wise/.test(s);
  return Number(y[0]) * 2 + (winter ? 1 : 0);
}

/**
 * One name for a semester, whatever the form wrote: "winter-2026-27", "WS 2026/27" and
 * "Winter semester 2026/27" all become "Winter semester 2026/27". Text without a year stays as it is.
 */
export function semesterName(v: unknown): string {
  const s = clean(v);
  const key = semesterKey(s);
  if (key == null) return s;
  const y = Math.floor(key / 2);
  return key % 2 ? `Winter semester ${y}/${String((y + 1) % 100).padStart(2, "0")}` : `Summer semester ${y}`;
}

/** Semesters in the semester column, newest first, with the number of rows. */
export function semestersIn(sheets: (Sheet | undefined)[]): { value: string; count: number }[] {
  const counts = new Map<string, { value: string; count: number }>();
  for (const sh of sheets) {
    if (!sh || !("semester" in sh.mapping)) continue;
    for (const r of sh.rows) {
      const v = semesterName(r[sh.mapping.semester]);
      if (!v) continue;
      const k = fold(v);
      const c = counts.get(k) ?? { value: v, count: 0 };
      c.count++;
      counts.set(k, c);
    }
  }
  return [...counts.values()]
    .filter((c) => semesterKey(c.value) != null)
    .sort((a, b) => semesterKey(b.value)! - semesterKey(a.value)!);
}
